// Thin wrapper around the WASM simulation. No game rule lives here.
export const INPUT = { left: 1, right: 2, gas: 4, brake: 8, turbo: 16 };
export const PHASE = { driving: 0, burning: 1, over: 2, arriving: 3, arrived: 4 };
export const MODE = { day: 0, night: 1 };
export const BOT = { careful: 0, neverBrakes: 1, novice: 2, neverTurbo: 3, follow: 128 };
export const KIND = { car: 1, truck: 2, garlicTruck: 3, bagSafe: 4, bagRisky: 5, crate: 6 };
export const FLAG = { tunnel: 1, fork: 2, sign: 4, gore: 8 };
export const ROAD = { curve: 0, height: 1, center: 2, split: 3, flags: 4, object: 5, size: 6 };
export const THING = { kind: 0, ahead: 1, x: 2, state: 3, slot: 4, size: 5 };
export const CHARGE = 8;
export const BEHIND = 40;
export const AHEAD = 150;
export const SEGMENT_M = 4;

// Same order as `outburn_view` in src/wasm.blood.
const VIEW = ['phase', 'segment', 'offset', 'x', 'speed', 'steer', 'push', 'lead', 'leadFull',
  'score', 'offRoad', 'burn', 'ticks', 'heading', 'topSpeed', 'reach', 'landscape', 'depth', 'route',
  'blood', 'turbo', 'garlic', 'bump', 'tumble', 'mercy', 'bags', 'nears', 'bumps', 'tumbles', 'turbos',
  'garlics', 'tunnel', 'toLock', 'riskySide', 'leftLandscape', 'rightLandscape', 'toFinish',
  'stage', 'offset', 'way'];
const THINGS_MAX = 36;

export function seedNumber(text) {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) h = Math.imul(h ^ byte, 0x01000193);
  return h >>> 0;
}

export function createEngine(module) {
  const e = new WebAssembly.Instance(module, {}).exports;
  e.__wasm_call_ctors?.();
  const alloc = (bytes) => {
    const at = e.blood_alloc(bytes, 16) >>> 0;
    if (at === 0) throw new Error('wasm out of memory');
    return at;
  };
  const roadLength = (BEHIND + AHEAD) * ROAD.size;
  const state = alloc(e.outburn_state_size());
  const viewAt = alloc(VIEW.length * 4);
  const roadAt = alloc(roadLength * 4);
  const thingsAt = alloc(THINGS_MAX * THING.size * 4);
  const ints = (at, count) => new Int32Array(e.memory.buffer, at, count);

  return {
    start: (seed, mode = MODE.day) => e.outburn_new(state, seed, mode),
    tick: (input) => e.outburn_tick(state, input),
    bot: (kind) => e.outburn_bot(state, kind) >>> 0,
    hash: () => e.outburn_hash(state) >>> 0,
    view() {
      e.outburn_view(state, viewAt, VIEW.length);
      const raw = ints(viewAt, VIEW.length);
      return Object.fromEntries(VIEW.map((name, i) => [name, raw[i]]));
    },
    // ROAD.size numbers per segment, from BEHIND segments back up to where the road is built.
    road() {
      const count = e.outburn_road(state, roadAt, roadLength) >>> 0;
      return ints(roadAt, count * ROAD.size);
    },
    // THING.size numbers per vehicle, bag or crate.
    things() {
      const count = e.outburn_things(state, thingsAt, THINGS_MAX * THING.size) >>> 0;
      return ints(thingsAt, count * THING.size);
    },
  };
}
