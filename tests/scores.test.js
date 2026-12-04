import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScoreService, MAX_SCORE } from '../api/src/scores.js';
import { TableRecordStore } from '../api/src/table-store.js';

function fakeTable() {
  let record;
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

test('server record persists independently of the service instance and never decreases', async () => {
  const table = fakeTable();
  const service = createScoreService(new TableRecordStore(table));
  assert.deepEqual(await service('GET'), { status: 200, body: { best: 0 } });
  assert.equal((await service('POST', { score: 850 })).body.best, 850);
  const restartedService = createScoreService(new TableRecordStore(table));
  assert.equal((await restartedService('GET')).body.best, 850);
  assert.equal((await restartedService('POST', { score: 100 })).body.best, 850);
  assert.equal((await restartedService('POST', { score: 950 })).body.best, 950);
});

test('concurrent submissions cannot overwrite the highest score', async () => {
  const store = new TableRecordStore(fakeTable());
  const results = await Promise.all([store.max(100), store.max(900), store.max(400), store.max(1500)]);
  assert.equal(await store.get(), 1500);
  assert.ok(results.every((score) => Number.isInteger(score)));
});

test('server rejects malformed, impossible, and fractional scores without writing', async () => {
  let writes = 0;
  const service = createScoreService({ get: async () => 0, max: async () => { writes++; return 0; } });
  for (const payload of [null, [], {}, { score: -50 }, { score: 1.5 }, { score: '100' }, { score: 51 }, { score: MAX_SCORE + 50 }, { score: Infinity }]) {
    assert.equal((await service('POST', payload)).status, 400);
  }
  assert.equal(writes, 0);
  assert.equal((await service('DELETE')).status, 405);
});

test('storage failures propagate instead of falsely confirming a saved record', async () => {
  const unavailable = new TableRecordStore({
    async getEntity() { throw { statusCode: 503 }; },
  });
  await assert.rejects(() => unavailable.get());
  await assert.rejects(() => unavailable.max(100));
});

test('repeated concurrency conflicts are bounded and surfaced', async () => {
  let attempts = 0;
  const busy = new TableRecordStore({
    async getEntity() { return { score: 0, etag: 'a' }; },
    async updateEntity() { attempts++; throw { statusCode: 412 }; },
  });
  await assert.rejects(() => busy.max(100), /busy/);
  assert.equal(attempts, 8);
});
