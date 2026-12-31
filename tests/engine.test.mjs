import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { BOT, PHASE, createEngine, seedNumber } from '../web/js/engine.js';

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

test('Should_LastSixtySecondsOrMore_When_ANoviceDrives', () => {
  const seconds = [];
  for (let seed = 0; seed < 200; seed += 1) {
    const engine = drive(seed, BOT.novice, 0);
    while (engine.view().phase === PHASE.driving) for (let i = 0; i < 30; i += 1) engine.tick(engine.bot(BOT.novice));
    seconds.push(engine.view().ticks / 60);
  }
  seconds.sort((a, b) => a - b);
  assert.ok(seconds[100] >= 60, `median ${seconds[100]} s`);
});

test('Should_BeatTheOtherBots_When_BrakingForBends', () => {
  const median = (kind) => {
    const list = [];
    for (let seed = 0; seed < 200; seed += 1) {
      const engine = drive(seed, kind, 0);
      while (engine.view().phase === PHASE.driving) for (let i = 0; i < 30; i += 1) engine.tick(engine.bot(kind));
      list.push(engine.view().score);
    }
    return list.sort((a, b) => a - b)[100];
  };
  assert.ok(median(BOT.careful) > median(BOT.neverBrakes));
});

test('Should_GiveTheSameNumber_When_SeedTextMatches', () => {
  assert.equal(seedNumber('2026-12-31'), seedNumber('2026-12-31'));
  assert.notEqual(seedNumber('2026-12-31'), seedNumber('2027-01-01'));
});
