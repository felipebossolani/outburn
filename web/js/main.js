import { BOT, INPUT, PHASE, SEGMENT_M, createEngine, seedNumber } from './engine.js';
import { applyCopy, loadCopy, pickLanguage, savedLanguage } from './i18n.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';

const TICK_MS = 1000 / 60;
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const seedText = (query.get('seed') || new Date().toISOString().slice(0, 10)).slice(0, 32);
const seed = seedNumber(seedText);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const [copy, module] = await Promise.all([
  loadCopy(pickLanguage({ query: query.get('lang'), saved: savedLanguage(), preferred: navigator.languages })),
  fetch('game.wasm').then((r) => r.arrayBuffer()).then((bytes) => WebAssembly.compile(bytes)),
]);
applyCopy(copy);

const engine = createEngine(module);
const canvas = $('screen');
const renderer = createRenderer(canvas, { calm });
const input = createInput(canvas);

let mode = 'title'; // title, play, pause, over
let before;
let after;
let bits = 0;
let last = performance.now();
let owed = 0;
let frames = 0;

function show(next) {
  mode = next;
  for (const name of ['title', 'pause', 'over']) $(name).hidden = name !== next;
  $('hud').hidden = next === 'title';
  document.body.dataset.mode = next;
}

function reset() {
  engine.start(seed);
  before = after = engine.view();
  owed = 0;
}

function play(byTouch) {
  reset();
  input.release();
  input.useTouch(byTouch);
  show('play');
  document.activeElement?.blur();
}

function pause() { if (mode === 'play') show('pause'); }
function resume() {
  input.release();
  last = performance.now();
  show('play');
  document.activeElement?.blur();
}

function finish() {
  $('over-distance').textContent = copy.text('over.distance', { km: copy.number(after.score / 1000, 1) });
  $('over-seed').textContent = copy.text('over.seed', { seed: seedText });
  show('over');
  $('again').focus({ preventScroll: true });
}

function step() {
  before = after;
  if (mode === 'title') bits = engine.bot(BOT.careful);
  else if (mode === 'play') bits = input.bits();
  engine.tick(bits);
  after = engine.view();
  if (mode === 'title' && after.phase !== PHASE.driving) reset();
  if (mode === 'play' && after.phase === PHASE.over) finish();
}

function frame(now) {
  requestAnimationFrame(frame);
  owed = Math.min(owed + now - last, 100);
  last = now;
  if (mode !== 'pause' && mode !== 'over') {
    while (owed >= TICK_MS) {
      owed -= TICK_MS;
      step();
    }
  } else {
    owed = 0;
  }
  draw(mode === 'pause' || mode === 'over' ? 1 : owed / TICK_MS);
  if (frames++ % 6 === 0 && mode !== 'title') updateHud();
}

function draw(t) {
  const blend = (key) => before[key] + (after[key] - before[key]) * t;
  // Metres from the near edge of the segment the car is in now; slightly negative while blending.
  const travelled = (after.segment - before.segment) * SEGMENT_M + (after.offset - before.offset) / 1000;
  renderer.draw({
    metres: after.offset / 1000 - travelled * (1 - t),
    segment: after.segment,
    x: blend('x') / 1000,
    lead: blend('lead') / after.leadFull,
    speedRatio: blend('speed') / after.topSpeed,
    steer: blend('steer') / 1024,
    heading: blend('heading') / 60,
    clock: after.ticks + t,
    burn: blend('burn'),
    push: after.push,
    reach: after.reach,
    offRoad: after.offRoad === 1,
    phase: after.phase,
    braking: (bits & INPUT.brake) !== 0,
  }, engine.road());
}

function updateHud() {
  const lead = after.lead / after.leadFull;
  $('distance').textContent = copy.text('unit.km', { value: copy.number(after.score / 1000, 1) });
  $('speed').textContent = copy.text('unit.kmh', { value: copy.number(after.speed * 0.0036) });
  $('lead').textContent = copy.text('unit.m', { value: copy.number(after.lead / 1000) });
  $('lead-fill').style.transform = `scaleX(${lead.toFixed(3)})`;
  $('lead-bar').setAttribute('aria-valuenow', String(Math.round(lead * 100)));
}

addEventListener('resize', renderer.resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', pause);
addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (mode === 'play') pause();
    else if (mode === 'pause') resume();
  } else if (event.code === 'Enter' && event.target.tagName !== 'BUTTON') {
    if (mode === 'title' || mode === 'over') play(false);
    else if (mode === 'pause') resume();
  }
});
const byTouch = (event) => event.pointerType === 'touch' || (event.pointerType === undefined && matchMedia('(pointer: coarse)').matches);
$('start').addEventListener('click', (event) => play(byTouch(event)));
$('again').addEventListener('click', (event) => play(byTouch(event)));
$('resume').addEventListener('click', (event) => { resume(); input.useTouch(byTouch(event)); });
$('pause-button').addEventListener('click', pause);

renderer.resize();
reset();
show('title');
requestAnimationFrame(frame);
