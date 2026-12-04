import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, FLIGHT_SECONDS, ROUND_SECONDS, SCENES, rateRound } from '../src/game.ts';
import type { Species } from '../src/game.ts';

function target(game: Game, species: Species = 'cat', id = 100): void {
  game.targets = [{ id, species, x: 0.5, y: 0.5, age: 0, lifetime: 4, radius: 0.071, direction: 1 }];
}
function hit(game: Game, species: Species = 'cat', id = 100): void {
  target(game, species, id);
  assert.equal(game.throwAt(0.5, 0.5), true);
  game.update(0.31);
}

test('a round starts with a visible cat, sixty seconds and a clean score', () => {
  const game = new Game(() => 0.2);
  game.start();
  assert.equal(game.phase, 'playing');
  assert.equal(game.remaining, ROUND_SECONDS);
  assert.equal(game.targets[0].species, 'cat');
  assert.equal(game.score, 0);
});

test('all six items can tag a cat and produce a funny reaction', () => {
  for (const item of ['apple', 'can', 'poop', 'icecream', 'snowball', 'horseshoe'] as const) {
    const game = new Game(() => 0.2);
    game.start();
    game.select(item);
    target(game);
    game.throwAt(0.5, 0.5);
    assert.equal(game.shots[0].item, item);
    assert.equal(game.score, 0, 'score changes at impact, not at launch');
    game.update(FLIGHT_SECONDS);
    assert.equal(game.score, 100);
    assert.equal(game.hits, 1);
    assert.equal(game.targets.some((entry) => entry.id === 100), false);
    assert.equal(game.reactions[0].species, 'cat');
    assert.equal(game.reactions[0].item, item);
    assert.ok(game.reactions[0].caption.length > 0);
  }
});

test('each new round rotates to a different real location and spawn layout', () => {
  const game = new Game(() => 0.2);
  const locations = new Set<number>();
  const positions = new Set<string>();
  for (let round = 0; round < SCENES.length; round++) {
    game.start();
    locations.add(game.sceneIndex);
    positions.add(`${game.targets[0].x},${game.targets[0].y}`);
  }
  assert.equal(locations.size, 6);
  assert.ok(positions.size >= 4);
  game.start();
  assert.equal(game.sceneIndex, 0);
});

test('moving birds are worth more and have their own reaction', () => {
  const game = new Game(() => 0.2);
  game.start();
  hit(game, 'bird');
  assert.equal(game.score, 150);
  assert.equal(game.reactions[0].species, 'bird');
});

test('monkeys, bats, crocodiles and mice spawn and react to each item with the correct points', () => {
  for (const [species, random, points] of [
    ['monkey', 0.65, 100], ['bat', 0.8, 150], ['crocodile', 0.86, 100], ['mouse', 0.95, 100],
  ] as const) {
    const spawnGame = new Game(() => random);
    spawnGame.start();
    spawnGame.update(0.7);
    assert.ok(spawnGame.targets.some((entry) => entry.species === species));
    for (const item of ['apple', 'can', 'poop', 'icecream', 'snowball', 'horseshoe'] as const) {
      const game = new Game(() => random);
      game.start();
      game.select(item);
      hit(game, species);
      assert.equal(game.score, points);
      assert.equal(game.reactions[0].species, species);
      assert.equal(game.reactions[0].item, item);
      assert.ok(game.reactions[0].caption.length > 0);
    }
  }
});

test('crocodiles and mice spawn only under the tree, preferring renderer-measured positions', () => {
  for (const [species, random] of [['crocodile', 0.86], ['mouse', 0.95]] as const) {
    for (let round = 0; round < SCENES.length; round++) {
      const game = new Game(() => random);
      for (let start = 0; start <= round; start++) game.start();
      game.targets = [];
      game.update(0.7);
      const spawned = game.targets.filter((entry) => entry.species === species);
      assert.ok(spawned.length > 0);
      const treeSlots = SCENES[game.sceneIndex].treeSlots      .map(([x, y]) => `${x},${y}`);
            for (const entry of spawned) assert.ok(treeSlots.includes(`${entry.x},${entry.y}`));
    }
    const measured = new Game(() => random);
    measured.treeSlots = () => [[0.33, 0.77]];
    measured.start();
    measured.targets = [];
    measured.update(0.7);
    assert.deepEqual(measured.targets.map((entry) => [entry.species, entry.x, entry.y]), [[species, 0.33, 0.77]]);
  }
});

test('streak multipliers rise every three hits and cap at four', () => {
  const game = new Game(() => 0.2);
  game.start();
  const points: number[] = [];
  for (let i = 0; i < 13; i++) {
    const before = game.score;
    hit(game, 'cat', 100 + i);
    points.push(game.score - before);
  }
  assert.deepEqual(points, [100, 100, 100, 200, 200, 200, 300, 300, 300, 400, 400, 400, 400]);
  assert.equal(game.bestCombo, 13);
});

test('misses reset the multiplier but not the score or best streak', () => {
  const game = new Game(() => 0.2);
  game.start();
  hit(game);
  hit(game);
  game.throwAt(0.01, 0.98);
  game.update(0.31);
  assert.equal(game.combo, 0);
  assert.equal(game.bestCombo, 2);
  assert.equal(game.score, 200);
  assert.equal(game.throws, 3);
});

test('escaping thieves steal an apple, disappear, and break a streak', () => {
  const game = new Game(() => 0.2);
  game.start();
  hit(game);
  target(game);
  game.targets[0].age = 3.9;
  game.update(0.2);
  assert.equal(game.stolen, 1);
  assert.equal(game.combo, 0);
  assert.equal(game.targets.some((entry) => entry.id === 100), false);
});

test('a shot cannot hit a thief that escaped before impact', () => {
  const game = new Game(() => 0.2);
  game.start();
  target(game);
  game.targets[0].age = 3.9;
  game.throwAt(0.5, 0.5);
  game.update(FLIGHT_SECONDS);
  assert.equal(game.score, 0);
  assert.equal(game.stolen, 1);
});

test('one shot cannot tag two overlapping thieves', () => {
  const game = new Game(() => 0.2);
  game.start();
  target(game);
  game.targets.push({ ...game.targets[0], id: 101 });
  game.throwAt(0.5, 0.5);
  game.update(FLIGHT_SECONDS);
  assert.equal(game.hits, 1);
  assert.equal(game.targets.length, 1);
});

test('pause freezes targets, projectiles, and timer; resume preserves the round', () => {
  const game = new Game(() => 0.2);
  game.start();
  game.throwAt(0.5, 0.5);
  game.pause();
  game.update(20);
  assert.equal(game.remaining, 60);
  assert.equal(game.targets[0].age, 0);
  assert.equal(game.shots[0].age, 0);
  assert.equal(game.throwAt(0.2, 0.2), false);
  game.resume();
  game.update(0.2);
  assert.equal(game.remaining, 59.8);
});

test('cooldown and input validation prevent rapid fire and invalid shots', () => {
  const game = new Game(() => 0.2);
  assert.equal(game.throwAt(0.5, 0.5), false);
  game.start();
  for (const [x, y] of [[NaN, 0], [Infinity, 0], [-1, 0.5], [0.5, 1.01]]) {
    assert.equal(game.throwAt(x, y), false);
  }
  assert.equal(game.throws, 0);
  assert.equal(game.throwAt(0.5, 0.5), true);
  assert.equal(game.throwAt(0.5, 0.5), false);
  game.update(0.31);
  assert.equal(game.throwAt(0.5, 0.5), true);
});

test('the round ends exactly at zero and restart clears all prior state', () => {
  const game = new Game(() => 0.2);
  game.start();
  hit(game);
  game.update(100);
  assert.equal(game.remaining, 0);
  assert.equal(game.phase, 'results');
  assert.equal(game.targets.length, 0);
  assert.equal(game.shots.length, 0);
  assert.equal(game.throwAt(0.5, 0.5), false);
  game.start();
  assert.equal(game.phase, 'playing');
  assert.equal(game.remaining, 60);
  assert.equal(game.score, 0);
  assert.equal(game.throws, 0);
  assert.equal(game.bestCombo, 0);
  assert.equal(game.reactions.length, 0);
});

test('end-of-round rating tracks items and roasts poop-heavy players', () => {
  const game = new Game(() => 0.2);
  game.start();
  game.select('poop');
  hit(game);
  hit(game);
  game.select('apple');
  hit(game);
  assert.deepEqual(game.itemThrows, { apple: 1, can: 0, poop: 2, icecream: 0, snowball: 0, horseshoe: 0 });
  const items = { apple: 0, can: 0, poop: 0, icecream: 0, snowball: 0, horseshoe: 0 };
  assert.equal(rateRound({ score: 9000, hits: 10, throws: 10, itemThrows: { ...items, poop: 5, apple: 5 } }), 'poopLord');
  assert.equal(rateRound({ score: 9000, hits: 10, throws: 10, itemThrows: { ...items, poop: 3, apple: 7 } }), 'pooper');
  assert.equal(rateRound({ score: 0, hits: 0, throws: 0, itemThrows: items }), 'pacifist');
  assert.equal(rateRound({ score: 0, hits: 0, throws: 5, itemThrows: { ...items, can: 5 } }), 'blind');
  assert.equal(rateRound({ score: 9000, hits: 10, throws: 10, itemThrows: { ...items, apple: 10 } }), 'legend');
  game.start();
  assert.equal(game.itemThrows.poop, 0);
});