import { BOT, INPUT, MODE, PHASE, ROAD, SEGMENT_M, THING, createEngine, seedNumber } from './engine.js';
import { LANGUAGES, applyCopy, loadCopy, pickLanguage } from './i18n.js';
import { LANDSCAPES } from './landscapes.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSound } from './audio.js';
import { drawPicture, share, toBlob } from './share.js';
import { addProgress, loadProgress, read, stagesOf, write } from './storage.js';

const TICK_MS = 1000 / 60;
const NIGHT_SEED = 1897;
const SHELTER_M = 236; // the shelter stands this far after the finish line, just past where the car stops
const SITE = 'https://felipebossolani.github.io/outburn/';
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const today = () => new Date().toISOString().slice(0, 10);
const seedText = (query.get('seed') || today()).slice(0, 32);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let [copy, module] = await Promise.all([
  loadCopy(pickLanguage({ query: query.get('lang'), saved: read('outburn.lang'), preferred: navigator.languages })),
  fetch('game.wasm').then((r) => r.arrayBuffer()).then((bytes) => WebAssembly.compile(bytes)),
]);

const engine = createEngine(module);
const canvas = $('screen');
const renderer = createRenderer(canvas, { calm });
const input = createInput(canvas, $('turbo'));
const hud = createHud(() => copy);

let screen = 'title'; // title, play, pause, over, map, about
let mode = MODE.day;
let before;
let after;
let thingsBefore = new Map();
let thingsNow = [];
let bits = 0;
let last = performance.now();
let owed = 0;
let frames = 0;
let moment = null;
let finishLine = 0;
let pilot = null;
let frozen = false;

// ── Sound ───────────────────────────────────────────────────────────────────────────────────────

let audio = null;
let sound = null;
let volume = Math.min(1, Math.max(0, Number(read('outburn.volume') ?? 0.7) || 0));
let muted = read('outburn.muted') === '1';

function wakeSound() {
  if (!audio) {
    try {
      audio = new AudioContext();
      sound = createSound(audio, audio.destination);
    } catch { return; }
  }
  audio.resume();
  applyVolume();
}

function applyVolume() {
  sound?.volume(muted ? 0 : volume, audio.currentTime);
  for (const node of document.querySelectorAll('.mute')) {
    node.textContent = copy.text(muted ? 'sound.off' : 'sound.on');
    node.setAttribute('aria-pressed', String(muted));
  }
  for (const node of document.querySelectorAll('.volume')) node.value = String(Math.round(volume * 100));
}

function toggleMute() {
  muted = !muted;
  write('outburn.muted', muted ? '1' : '0');
  applyVolume();
}

// ── Screens ─────────────────────────────────────────────────────────────────────────────────────

function show(next) {
  screen = next;
  for (const name of ['title', 'pause', 'over', 'map', 'about']) $(name).hidden = name !== next;
  $('hud').hidden = next !== 'play' && next !== 'pause';
  document.body.dataset.mode = next;
  if (next !== 'play') audio?.suspend();
}

function paintCopy() {
  applyCopy(copy);
  for (const node of document.querySelectorAll('[data-lang]')) node.setAttribute('aria-pressed', String(node.dataset.lang === copy.language));
  $('road-name').textContent = roadName();
  applyVolume();
  if (screen === 'over') paintResult();
  if (screen === 'map') paintMap();
}

async function changeLanguage(language) {
  if (!LANGUAGES.includes(language) || language === copy.language) return;
  copy = await loadCopy(language);
  write('outburn.lang', language);
  paintCopy();
  if (screen === 'pause') hud.update(after);
}

/** A dated seed reads as a date in the player's language; any other seed is shown as typed. */
function roadName() {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(seedText) ? new Date(`${seedText}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? copy.date(date) : seedText;
}

function reset(nextMode) {
  mode = nextMode;
  engine.start(mode === MODE.night ? NIGHT_SEED : seedNumber(seedText), mode);
  before = after = engine.view();
  thingsBefore = new Map();
  thingsNow = readThings();
  owed = 0;
  moment = null;
  finishLine = 0;
  renderer.settle(after.landscape);
  hud.reset();
  sound?.restart();
}

function play(nextMode, byTouch) {
  wakeSound();
  reset(nextMode);
  input.release();
  input.useTouch(byTouch);
  show('play');
  hud.update(after);
  document.activeElement?.blur();
}

function pause() { if (screen === 'play') show('pause'); }

function resume() {
  wakeSound();
  input.release();
  last = performance.now();
  show('play');
  document.activeElement?.blur();
}

function goTitle() {
  reset(MODE.day);
  show('title');
}

function finish() {
  const km = after.score / 1000;
  const night = mode === MODE.night;
  const ending = after.phase === PHASE.arrived ? after.stage - 10 : null;
  const old = loadProgress();
  addProgress({ stages: night ? stagesOf(after.route, after.depth) : [], ending, km: night ? 0 : km });
  $('over').dataset.record = String(!night && km > old.best && old.best > 0);
  show('over');
  paintResult();
  $('again').focus({ preventScroll: true });
}

function paintResult() {
  const km = copy.number(after.score / 1000, 1);
  const ending = after.phase === PHASE.arrived ? LANDSCAPES[after.landscape].key : null;
  $('over').dataset.ending = ending ?? '';
  $('over-heading').textContent = ending ? copy.text(`ending.${ending}.title`) : copy.text('over.heading');
  $('over-story').textContent = ending ? copy.text(`ending.${ending}.text`) : copy.text('over.story');
  $('over-distance').textContent = copy.text('unit.km', { value: km });
  $('over-road').textContent = $('over').dataset.record === 'true' ? copy.text('over.record')
    : mode === MODE.night ? copy.text('mode.night') : copy.text('over.road', { name: roadName() });
  $('share-status').textContent = '';
}

function paintMap() {
  const progress = loadProgress();
  const svg = $('map-tree');
  const parts = [];
  const spot = (d, p) => [160 + (p - d / 2) * 60, 22 + d * 46];
  const known = (d, p) => progress.stages.includes(d * (d + 1) / 2 + p);
  for (let d = 0; d < 4; d += 1) {
    for (let p = 0; p <= d; p += 1) {
      for (const q of [p, p + 1]) {
        const [x1, y1] = spot(d, p);
        const [x2, y2] = spot(d + 1, q);
        parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${known(d, p) && known(d + 1, q) ? 'on' : ''}"/>`);
      }
    }
  }
  for (let d = 0; d < 5; d += 1) {
    for (let p = 0; p <= d; p += 1) {
      const [x, y] = spot(d, p);
      const done = d === 4 && progress.endings.includes(p);
      parts.push(`<rect x="${x - 10}" y="${y - 10}" width="20" height="20" class="${known(d, p) ? 'on' : ''}${done ? ' done' : ''}"/>`);
      if (done) parts.push(`<path d="M${x - 5} ${y}l4 4l7 -8" class="tick"/>`);
    }
  }
  svg.innerHTML = parts.join('');
  $('map-count').textContent = copy.text('map.count', { stages: copy.number(progress.stages.length), endings: copy.number(progress.endings.length) });
  $('map-endings').replaceChildren(...progress.endings.map((n) => {
    const item = document.createElement('li');
    item.textContent = copy.text(`place.${LANDSCAPES[10 + n].key}`);
    return item;
  }));
}

// ── Sharing ─────────────────────────────────────────────────────────────────────────────────────

function shareLink() {
  const params = new URLSearchParams({ seed: seedText, lang: copy.language });
  return `${SITE}?${params}`;
}

function shareText() {
  const km = copy.number(after.score / 1000, 1);
  const ending = after.phase === PHASE.arrived ? LANDSCAPES[after.landscape].key : null;
  return ending ? copy.text('share.ending', { km, place: copy.text(`place.${ending}`) }) : copy.text('share.text', { km });
}

function picture() {
  const night = mode === MODE.night;
  return drawPicture(moment, {
    title: 'Outburn',
    distance: copy.text('unit.km', { value: copy.number(after.score / 1000, 1) }),
    caption: night ? copy.text('mode.night') : copy.text('over.seed', { seed: seedText }),
    handle: '@felipebossolani',
  });
}

async function shareRun() {
  const button = $('share');
  button.disabled = true;
  try {
    const result = await share({ blob: await toBlob(picture()), text: shareText(), url: shareLink(), name: `outburn-${seedText.replace(/[^\w-]/g, '_')}.png` });
    if (result === 'copied') $('share-status').textContent = copy.text('share.copied');
    if (result === 'saved') $('share-status').textContent = copy.text('share.saved');
  } finally {
    button.disabled = false;
  }
}

// ── Loop ────────────────────────────────────────────────────────────────────────────────────────

/** Traffic and items with their place along the road, counted in metres from the start. */
function readThings() {
  const raw = engine.things();
  const here = after.segment * SEGMENT_M + after.along / 1000;
  const list = [];
  for (let i = 0; i < raw.length; i += THING.size) {
    list.push({ kind: raw[i], at: here + raw[i + THING.ahead] / 1000, x: raw[i + THING.x] / 1000, state: raw[i + THING.state], slot: raw[i + THING.slot] });
  }
  return list;
}

function step() {
  before = after;
  thingsBefore = new Map(thingsNow.map((t) => [t.slot, t]));
  if (pilot !== null) bits = typeof pilot === 'function' ? pilot(after) : engine.bot(pilot);
  else if (screen === 'play') bits = input.bits();
  else bits = engine.bot(BOT.careful);
  engine.tick(bits);
  after = engine.view();
  if (after.toFinish > 0 && after.toFinish < 5000) finishLine = after.segment + after.toFinish;
  thingsNow = readThings();
  // Keep the instant the light reaches the car: that is the picture people share.
  if (screen === 'play' && !moment && (after.phase === PHASE.burning && after.burn >= 30 || after.phase === PHASE.arriving && after.burn >= 120)) {
    moment = snapshot(1);
  }
  if (screen === 'play') {
    if (after.phase === PHASE.over || after.phase === PHASE.arrived) finish();
  } else if (after.phase !== PHASE.driving) reset(MODE.day);
}

function frameState(t) {
  const blend = (key) => before[key] + (after[key] - before[key]) * t;
  const place = (v) => v.segment * SEGMENT_M + v.along / 1000;
  const at = place(before) + (place(after) - place(before)) * t;
  return {
    // Metres from the near edge of the segment the car is in now; slightly negative while blending.
    metres: at - after.segment * SEGMENT_M,
    segment: after.segment,
    x: blend('x') / 1000,
    offset: blend('offset') / 1000,
    lead: blend('lead') / after.leadFull,
    leadMetres: blend('lead') / 1000,
    speedRatio: blend('speed') / after.topSpeed,
    steer: blend('steer') / 1024,
    heading: blend('heading') / 60,
    clock: after.ticks + t,
    burn: blend('burn'),
    push: after.push,
    reach: after.reach,
    offRoad: after.offRoad === 1,
    phase: after.phase,
    landscape: after.landscape,
    // Metres to the shelter that ends the last stage, or null.
    shelter: finishLine > 0 && after.depth === 4 ? (finishLine - after.segment) * SEGMENT_M + SHELTER_M : null,
    tunnel: after.tunnel === 1,
    turbo: after.turbo,
    garlic: after.garlic,
    bump: after.bump,
    tumble: after.tumble > 0 ? Math.max(1, after.tumble + 1 - t) : 0,
    mercy: after.mercy,
    riskySide: after.riskySide,
    braking: (bits & INPUT.brake) !== 0,
  };
}

function thingsAt(t) {
  const origin = after.segment * SEGMENT_M;
  return thingsNow.map((thing) => {
    const old = thingsBefore.get(thing.slot);
    const same = old && old.kind === thing.kind && Math.abs(old.at - thing.at) < 4;
    const mix = (key) => (same ? old[key] + (thing[key] - old[key]) * t : thing[key]);
    return { kind: thing.kind, state: thing.state, x: mix('x'), at: mix('at') - origin };
  });
}

const snapshot = (t) => ({ now: frameState(t), road: engine.road().slice(), things: thingsAt(t) });

function draw(t) { renderer.draw(frameState(t), engine.road(), thingsAt(t)); }

function frame(now) {
  requestAnimationFrame(frame);
  if (frozen) return;
  owed = Math.min(owed + now - last, 100);
  last = now;
  const still = screen === 'pause' || screen === 'over';
  if (still) owed = 0;
  while (owed >= TICK_MS && !(screen === 'over')) {
    owed -= TICK_MS;
    step();
  }
  draw(still ? 1 : Math.min(1, owed / TICK_MS));
  if (screen === 'play') {
    if (frames++ % 4 === 0) hud.update(after);
    if (audio?.state === 'running') sound.update(after, audio.currentTime);
  }
}

// ── Wiring ──────────────────────────────────────────────────────────────────────────────────────

addEventListener('resize', renderer.resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => { if (!frozen) pause(); });
addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey) return;
  if (event.code === 'KeyM') toggleMute();
  else if (event.code === 'Escape' || event.code === 'KeyP') {
    if (screen === 'play') pause();
    else if (screen === 'pause') resume();
    else if (screen !== 'title') goTitle();
  } else if (event.code === 'Enter' && !event.target.closest?.('button, a, input')) {
    if (screen === 'title') play(MODE.day, false);
    else if (screen === 'over') play(mode, false);
    else if (screen === 'pause') resume();
  }
});
const byTouch = (event) => event.pointerType === 'touch' || (!event.pointerType && matchMedia('(pointer: coarse)').matches);
const on = (id, act) => $(id).addEventListener('click', act);
on('start-day', (event) => play(MODE.day, byTouch(event)));
on('start-night', (event) => play(MODE.night, byTouch(event)));
on('again', (event) => play(mode, byTouch(event)));
on('resume', (event) => { resume(); input.useTouch(byTouch(event)); });
on('pause-button', pause);
on('quit', goTitle);
on('over-title', goTitle);
on('open-map', () => { show('map'); paintMap(); });
on('open-about', () => show('about'));
on('close-map', goTitle);
on('close-about', goTitle);
on('share', shareRun);
for (const node of document.querySelectorAll('[data-lang]')) node.addEventListener('click', () => changeLanguage(node.dataset.lang));
for (const node of document.querySelectorAll('.mute')) node.addEventListener('click', toggleMute);
for (const node of document.querySelectorAll('.volume')) {
  node.addEventListener('input', () => {
    volume = Number(node.value) / 100;
    muted = volume === 0;
    write('outburn.volume', String(volume));
    write('outburn.muted', muted ? '1' : '0');
    applyVolume();
  });
}

renderer.resize();
reset(MODE.day);
show('title');
paintCopy();
requestAnimationFrame(frame);

// A door for the tests, the screenshots and the launch video. Nothing in the game uses it.
window.outburn = {
  engine,
  view: () => after,
  play: (night = false) => play(night ? MODE.night : MODE.day, false),
  freeze(on_ = true) { frozen = on_; last = performance.now(); },
  setPilot(kind) { pilot = kind; },
  step,
  snapshot: () => snapshot(1),
  draw() { draw(1); hud.update(after); },
  /** Paints the current road as if it were in another landscape at another hour. */
  paint(lead, landscape) {
    const road = engine.road().slice();
    for (let i = ROAD.flags; i < road.length; i += ROAD.size) road[i] = road[i] % 16 + landscape * 16;
    renderer.settle(landscape, 0.8);
    renderer.draw({ ...frameState(1), lead, leadMetres: lead * 750, landscape }, road, thingsAt(1));
  },
  picture: () => picture().toDataURL('image/png'),
  share: () => ({ text: shareText(), url: shareLink() }),
};
