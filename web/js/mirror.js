// The rear-view mirror: the sunrise is the opponent, and this is where it shows its face.
import { BEHIND, KIND, ROAD, SEGMENT_M } from './engine.js';
import { RIDGES, LANDSCAPES } from './landscapes.js';
import { cachedPalette } from './palette.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function mirrorBox(W, H) {
  const w = Math.round(clamp(W * 0.38, 104, 172));
  const h = Math.round(w * 0.34);
  return { w, h, left: Math.round((W - w) / 2), top: W < H ? Math.round(H * 0.125) : 5 };
}

export function drawMirror(ctx, box, { W, H, lead, lit, road, things, metres, travelled, clock, landscape, tunnel, bend, calm }) {
  const { w, h, left, top } = mirrorBox(W, H);
  // Frame, stem and a thin light on its upper edge.
  if (W >= H) box('#0a0818', left + w / 2 - 3, 0, 6, top);
  box('#0a0818', left - 3, top - 2, w + 6, h + 4);
  box('#0a0818', left - 2, top - 3, w + 4, h + 6);
  box('#5c588c', left - 1, top - 2, w + 2, 1);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, w, h);
  ctx.clip();

  const near = 1 - lead;
  const horizon = top + Math.round(h * 0.6);
  // The east is always one step brighter than the sky ahead.
  const east = cachedPalette(clamp(lead * 0.72, 0.02, 1), landscape);
  const rows = horizon - top;
  for (let y = 0; y < rows; y += 1) box(east.bands[Math.floor(y / rows * 27)], left, top + y, w, 1);

  const cx = left + w / 2;
  const radius = Math.round(h * (0.2 + near * 0.26));
  const sunY = Math.round(horizon + radius * (0.95 - near * 1.75));
  const disc = (r, alpha, colour) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    for (let y = -Math.round(r); y <= r; y += 1) {
      const row = sunY + y;
      if (row < top || row >= horizon) continue;
      const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
      ctx.fillRect(cx - half, row, half * 2, 1);
    }
  };
  for (let ring = 4; ring > 0; ring -= 1) disc(radius + ring * (3 + near * 8), 0.09 + near * 0.09, east.sun);
  // Slow rays, wider as the sun climbs.
  if (near > 0.2) {
    ctx.fillStyle = east.sun;
    ctx.globalAlpha = (near - 0.2) * 0.16;
    const turn = calm ? 0 : clock * 0.002;
    for (let i = 0; i < 14; i += 1) {
      const a = turn + i / 14 * Math.PI * 2;
      for (let r = radius; r < w * 0.6; r += 2) {
        const y = sunY + Math.sin(a) * r;
        if (y < horizon) ctx.fillRect(Math.round(cx + Math.cos(a) * r - r * 0.05), Math.round(y), Math.ceil(r * 0.1), 2);
      }
    }
  }
  disc(radius, 1, east.sun);
  disc(radius * 0.72, 0.5, '#fffbe8');
  ctx.globalAlpha = 1;
  // Thin clouds cut across the disc.
  for (let i = 0; i < 5; i += 1) {
    const y = horizon - 3 - i * Math.max(3, h * 0.085);
    const x = left + ((i * 53 + clock * 0.02 * (i + 1)) % (w + 60)) - 40;
    ctx.globalAlpha = 0.55;
    box(i % 2 ? east.skyMid : east.far, x, y, 38 - i * 4, 1);
    box(i % 2 ? east.skyMid : east.far, x + 8, y - 1, 18, 1);
  }
  ctx.globalAlpha = 1;
  const ridge = RIDGES[LANDSCAPES[landscape].ridge];
  ctx.fillStyle = east.near;
  for (let x = 0; x < w; x += 1) {
    const tall = Math.round(ridge(x * 1.7 + 300) * h * 0.09);
    ctx.fillRect(left + x, horizon - tall, 1, tall);
  }

  // The road we leave behind, with the sunrise line running up it.
  const p = cachedPalette(lead, landscape);
  const focal = w * 0.5;
  const places = [];
  let x = 0;
  let slope = 0;
  let last = 0;
  for (let y = top + h - 1; y >= horizon; y -= 1) {
    const z = 1.7 * focal / (y - horizon + 0.6);
    const run = Math.min(z, BEHIND * SEGMENT_M) - last;
    if (run > 0) {
      const at = clamp(BEHIND - Math.floor(last / SEGMENT_M), 0, BEHIND);
      const turn = road[at * ROAD.size + ROAD.curve] * bend;
      x += slope * run + turn * run * run / 2;
      slope += turn * run;
      last += run;
    }
    const scale = focal / z;
    places.push([z, x, y, scale]);
    const sunlit = z > lit;
    const stripe = Math.floor((travelled - z) / 12) % 2 === 0;
    box(sunlit ? '#fff2cc' : stripe ? p.groundA : p.groundB, left, y, w, 1);
    const half = 6 * scale;
    box(sunlit ? '#fffaf0' : stripe ? p.roadA : p.roadB, cx + x * scale - half, y, half * 2, 1);
    if (stripe && half > 5) box(p.line, cx + x * scale, y, 1, 1);
  }
  // Whoever we have just passed, seen from the front.
  for (const thing of things) {
    const back = metres - thing.at;
    if (thing.kind > KIND.garlicTruck || back < 5 || back > 58) continue;
    const spot = places.find(([z]) => z >= back) ?? places.at(-1);
    const scale = focal / back;
    const middle = cx + (spot[1] - (thing.x - road[BEHIND * ROAD.size + ROAD.center] / 1000)) * scale;
    const tall = thing.kind === KIND.car ? 1.4 : 3.2;
    box('#141024', middle - scale, spot[2] - tall * scale, 2 * scale, tall * scale);
    box('#fff0c0', middle - 0.8 * scale, spot[2] - 0.8 * scale, 0.4 * scale, 0.3 * scale);
    box('#fff0c0', middle + 0.4 * scale, spot[2] - 0.8 * scale, 0.4 * scale, 0.3 * scale);
  }
  if (tunnel) {
    // Inside a tunnel the dawn is only a far-off doorway.
    const open = 5;
    box('#0c0a18', left, top, w, horizon - top - open);
    box('#0c0a18', left, horizon - open, w / 2 - 9, h);
    box('#0c0a18', cx + 9, horizon - open, w / 2, h);
    box('#181428', left, horizon + 3, w, h);
  }
  // Two headrests and nobody in the driver's seat: vampires have no reflection.
  box('#120e20', left + w * 0.2, top + h - 5, 18, 5);
  box('#120e20', left + w * 0.8 - 18, top + h - 5, 18, 5);
  box('#2c2444', left + w * 0.2, top + h - 5, 18, 1);
  box('#2c2444', left + w * 0.8 - 18, top + h - 5, 18, 1);
  if (!calm) {
    ctx.globalAlpha = 0.07;
    const glint = left + (clock * 0.12 % (w * 4));
    for (let y = 0; y < h; y += 1) box('#ffffff', glint - y * 0.6, top + y, 7, 1);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
