// Drives the bots over many seeds and prints how far and how long they get.
import { readFileSync } from 'node:fs';
import { BOT, PHASE, createEngine } from '../web/js/engine.js';

const seeds = Number(process.argv[2] ?? 1000);
const capSeconds = 900;
const engine = createEngine(new WebAssembly.Module(readFileSync(new URL('../dist/game.wasm', import.meta.url))));
const at = (list, q) => list[Math.min(list.length - 1, Math.floor(list.length * q))];

for (const [name, kind] of Object.entries(BOT)) {
  if (kind === BOT.follow) continue;
  const km = [];
  const seconds = [];
  const sum = { bags: 0, nears: 0, bumps: 0, tumbles: 0, turbos: 0, garlics: 0 };
  for (let seed = 0; seed < seeds; seed += 1) {
    engine.start(seed);
    let view = engine.view();
    while (view.phase === PHASE.driving && view.ticks < capSeconds * 60) {
      for (let i = 0; i < 20; i += 1) engine.tick(engine.bot(kind));
      view = engine.view();
    }
    km.push(view.score / 1000);
    seconds.push(view.ticks / 60);
    for (const key of Object.keys(sum)) sum[key] += view[key] / seeds;
  }
  km.sort((a, b) => a - b);
  seconds.sort((a, b) => a - b);
  const over5 = km.filter((v) => v >= 5).length / seeds;
  const row = (list) => [0.05, 0.5, 0.95].map((q) => at(list, q).toFixed(1)).join(' / ');
  console.log(`${name.padEnd(12)} km p5/p50/p95 ${row(km)} | s ${row(seconds)} | >= 5 km ${(over5 * 100).toFixed(1)}%`);
  console.log(`             per run: ${Object.entries(sum).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}`);
}
