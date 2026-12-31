// Everything the game remembers. Private windows and full disks must never stop a run.
const KEY = 'outburn.progress';
const EMPTY = { stages: [], endings: [], best: 0 };

export function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* The game goes on without memory. */ }
}

export function loadProgress() {
  try {
    const saved = JSON.parse(read(KEY) ?? '{}');
    const list = (v, max) => (Array.isArray(v) ? v.filter((n) => Number.isInteger(n) && n >= 0 && n < max) : []);
    return { stages: list(saved.stages, 15), endings: list(saved.endings, 5), best: Number(saved.best) || 0 };
  } catch {
    return { ...EMPTY };
  }
}

/** Adds what a run discovered and returns the new progress. */
export function addProgress({ stages = [], ending = null, km = 0 }) {
  const old = loadProgress();
  const next = {
    stages: [...new Set([...old.stages, ...stages])].sort((a, b) => a - b),
    endings: [...new Set([...old.endings, ...(ending === null ? [] : [ending])])].sort((a, b) => a - b),
    best: Math.max(old.best, km),
  };
  write(KEY, JSON.stringify(next));
  return next;
}

/** Stages of the Night Drive triangle crossed by a route. Bit `d` says whether fork `d` went right. */
export function stagesOf(route, depth) {
  const out = [];
  let place = 0;
  for (let d = 0; d <= Math.min(depth, 4); d += 1) {
    out.push(d * (d + 1) / 2 + place);
    if (route >> d & 1) place += 1;
  }
  return out;
}
