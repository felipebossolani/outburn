// Thin wrapper around the WASM simulation. No game rule lives here.
export const INPUT = { left: 1, right: 2, gas: 4, brake: 8 };
export const PHASE = { driving: 0, burning: 1, over: 2 };
export const BOT = { careful: 0, neverBrakes: 1, novice: 2 };
export const BEHIND = 40;
export const AHEAD = 150;
export const SEGMENT_M = 4;

// Same order as `outburn_view` in src/wasm.blood.
const VIEW = ['phase', 'segment', 'offset', 'x', 'speed', 'steer', 'push', 'lead', 'leadFull',
  'score', 'offRoad', 'burn', 'ticks', 'heading', 'topSpeed', 'reach'];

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
  const roadLength = (BEHIND + AHEAD) * 2;
  const state = alloc(e.outburn_state_size());
  const viewAt = alloc(VIEW.length * 4);
  const roadAt = alloc(roadLength * 4);
  const ints = (at, count) => new Int32Array(e.memory.buffer, at, count);

  return {
    start: (seed) => e.outburn_new(state, seed),
    tick: (input) => e.outburn_tick(state, input),
    bot: (kind) => e.outburn_bot(state, kind) >>> 0,
    hash: () => e.outburn_hash(state) >>> 0,
    view() {
      e.outburn_view(state, viewAt, VIEW.length);
      const raw = ints(viewAt, VIEW.length);
      return Object.fromEntries(VIEW.map((name, i) => [name, raw[i]]));
    },
    // Pairs of curve and height, from BEHIND segments back to AHEAD segments ahead.
    road() {
      e.outburn_road(state, roadAt, roadLength);
      return ints(roadAt, roadLength);
    },
  };
}
