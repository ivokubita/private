import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScoreService, MAX_SCORE } from '../api/src/scores.js';
import { TableRecordStore } from '../api/src/table-store.js';

function fakeTable(initial) {
  let record = initial;
  let version = 0;
  return {
    async getEntity() {
      if (!record) throw { statusCode: 404 };
      return { ...record, etag: String(version) };
    },
    async createEntity(entity) {
      if (record) throw { statusCode: 409 };
      record = { ...entity };
      version++;
    },
    async updateEntity(entity, _mode, options) {
      if (options.etag !== String(version)) throw { statusCode: 412 };
      record = { ...entity };
      version++;
    },
  };
}

const id = (number) => number.toString(16).padStart(32, '0');
const named = (score, name, number) => ({ score, name, submissionId: id(number) });

test('legacy server record is preserved when the leaderboard is added', async () => {
  const table = fakeTable({ score: 850 });
  const service = createScoreService(new TableRecordStore(table));
  assert.deepEqual((await service('GET')).body, { best: 850, leaderboard: [] });
  assert.equal((await service('POST', named(100, 'Eva', 1))).body.best, 850);
  const restartedService = createScoreService(new TableRecordStore(table));
  assert.deepEqual((await restartedService('GET')).body, {
    best: 850, leaderboard: [{ name: 'Eva', score: 100 }],
  });
  assert.equal((await restartedService('POST', { score: 950 })).body.best, 950);
});

test('top ten are ordered, ties at the cutoff keep their existing place, and retries are idempotent', async () => {
  const service = createScoreService(new TableRecordStore(fakeTable()));
  for (let number = 1; number <= 10; number++) {
    assert.equal((await service('POST', named(number * 100, `Player ${number}`, number))).body.qualified, true);
  }
  assert.equal((await service('POST', named(100, 'Too late', 11))).body.qualified, false);
  assert.equal((await service('POST', named(50, 'Too low', 12))).body.qualified, false);
  assert.equal((await service('POST', named(0, 'No hits', 13))).body.qualified, false);
  const first = await service('POST', named(150, '  Áňa  ', 14));
  assert.equal(first.body.qualified, true);
  assert.deepEqual(first.body.leaderboard.map((entry) => entry.score), [1000, 900, 800, 700, 600, 500, 400, 300, 200, 150]);
  assert.equal(first.body.leaderboard.at(-1).name, 'Áňa');
  assert.deepEqual((await service('POST', named(150, 'Áňa', 14))).body, first.body);
  assert.equal((await service('POST', named(150, 'Someone else', 14))).status, 409);
  assert.equal((await service('GET')).body.leaderboard.length, 10);
  assert.equal('id' in first.body.leaderboard[0], false);
});

test('concurrent named submissions preserve every qualifying score and the highest record', async () => {
  const service = createScoreService(new TableRecordStore(fakeTable()));
  const submissions = Array.from({ length: 10 }, (_, index) =>
    service('POST', named((index + 1) * 100, `Player ${index + 1}`, index + 1)));
  const results = await Promise.all(submissions);
  assert.ok(results.every((result) => result.status === 200 && result.body.qualified));
  const board = (await service('GET')).body;
  assert.equal(board.best, 1000);
  assert.deepEqual(board.leaderboard.map((entry) => entry.score), [1000, 900, 800, 700, 600, 500, 400, 300, 200, 100]);
});

test('server rejects malformed scores, names and identifiers without writing', async () => {
  let writes = 0;
  const service = createScoreService({ get: async () => ({ best: 0, leaderboard: [] }), record: async () => { writes++; } });
  for (const payload of [
    null, [], {}, { score: -50 }, { score: 1.5 }, { score: '100' }, { score: 51 },
    { score: MAX_SCORE + 50 }, { score: Infinity }, { score: 100, name: 'Eva' },
    { score: 100, submissionId: id(1) }, named(100, ' ', 1), named(100, 'x'.repeat(21), 1),
    named(100, 'Eva\nOther', 1), { score: 100, name: 'Eva', submissionId: 'invalid' },
  ]) {
    assert.equal((await service('POST', payload)).status, 400);
  }
  assert.equal(writes, 0);
  assert.equal((await service('DELETE')).status, 405);
});

test('storage failures and corrupt leaderboards are surfaced instead of losing records', async () => {
  const unavailable = new TableRecordStore({
    async getEntity() { throw { statusCode: 503 }; },
  });
  await assert.rejects(() => unavailable.get());
  await assert.rejects(() => unavailable.record(100));
  const corrupt = new TableRecordStore(fakeTable({ score: 100, leaderboard: 'not JSON' }));
  await assert.rejects(() => corrupt.get());
  await assert.rejects(() => corrupt.record(150));
});

test('repeated concurrency conflicts are bounded and surfaced', async () => {
  let attempts = 0;
  const busy = new TableRecordStore({
    async getEntity() { return { score: 0, etag: 'a' }; },
    async updateEntity() { attempts++; throw { statusCode: 412 }; },
  });
  await assert.rejects(() => busy.record(100), /busy/);
  assert.equal(attempts, 16);
});
