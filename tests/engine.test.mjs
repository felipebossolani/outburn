import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { BOT, PHASE, createEngine, seedNumber } from '../web/js/engine.js';
import { stagesOf } from '../web/js/storage.js';

const bytes = readFileSync(new URL('../dist/game.wasm', import.meta.url));
const module = new WebAssembly.Module(bytes);

function drive(seed, kind, ticks) {
  const engine = createEngine(module);
  engine.start(seed);
  for (let i = 0; i < ticks; i += 1) engine.tick(engine.bot(kind));
  return engine;
}

test('Should_ImportNothing_When_Loaded', () => {
  assert.deepEqual(WebAssembly.Module.imports(module), []);
});

test('Should_StayUnder50KB_When_Gzipped', () => {
  assert.ok(gzipSync(bytes, { level: 9 }).length < 50 * 1024);
});

test('Should_MatchTheNativeBuild_When_RunningTheGoldenRun', () => {
  const native = readFileSync(new URL('../src/sim_tests.blood', import.meta.url), 'utf8').match(/GOLDEN: u32 = (\d+)/)[1];
  assert.equal(drive(1986, BOT.careful, 3600).hash(), Number(native));
});

const medians = {};
for (const kind of ['careful', 'neverBrakes', 'novice', 'neverTurbo']) {
  const runs = [];
  for (let seed = 0; seed < 200; seed += 1) {
    const engine = drive(seed, BOT[kind], 0);
    while (engine.view().phase === PHASE.driving) for (let i = 0; i < 30; i += 1) engine.tick(engine.bot(BOT[kind]));
    runs.push(engine.view());
  }
  const middle = (key) => runs.map((v) => v[key]).sort((x, y) => x - y)[100];
  medians[kind] = { score: middle('score'), seconds: middle('ticks') / 60 };
}

test('Should_LastSixtyToOneHundredAndTwentySeconds_When_ANoviceDrives', () => {
  const { seconds } = medians.novice;
  assert.ok(seconds >= 60 && seconds <= 120, `median ${seconds} s`);
});

test('Should_BeatTheOtherBots_When_UsingBrakesAndTurbo', () => {
  assert.ok(medians.careful.score > medians.neverBrakes.score);
  assert.ok(medians.careful.score > medians.neverTurbo.score);
});

test('Should_ListTheStagesOfARoute_When_TheMapAsks', () => {
  assert.deepEqual(stagesOf(0, 4), [0, 1, 3, 6, 10]);
  assert.deepEqual(stagesOf(15, 4), [0, 2, 5, 9, 14]);
  assert.deepEqual(stagesOf(1, 1), [0, 2]);
});

test('Should_GiveTheSameNumber_When_SeedTextMatches', () => {
  assert.equal(seedNumber('2026-12-31'), seedNumber('2026-12-31'));
  assert.notEqual(seedNumber('2026-12-31'), seedNumber('2027-01-01'));
});
