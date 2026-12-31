// Draws one frame from the numbers of the simulation. Rows of flat pixels, no smoothing.
import { AHEAD, BEHIND, FLAG, PHASE, ROAD, SEGMENT_M } from './engine.js';
import { LANDSCAPES, RIDGES, SHAPES, windowAt } from './landscapes.js';
import { cachedPalette, hazeLevel } from './palette.js';
import { drawMirror } from './mirror.js';
import { GORE, boxesFor, signBoxes } from './things.js';
import { CAR_WIDTH, drawCar } from './car.js';

const HALF_ROAD = 6;
const CAR_AHEAD = 4.4; // metres from the camera to the car
const CAMERA_HIGH = 2.45;
const CAMERA_LOW = 1.85;
const BEND = 1.35e-5; // radians per metre for one unit of curve
const FAR = AHEAD * SEGMENT_M;
const TUNNEL_HALF = 7.4;
const TUNNEL_HIGH = 5.6;

const BAND = 16;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
// Stable noise per integer, for scenery that must not flicker.
const noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export function createRenderer(canvas, { calm }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const spans = Array.from({ length: AHEAD + BEHIND }, () => ({ z: 0, x: 0, y: 0, scale: 0, clip: 0, index: 0, bend: 0, split: 0, flags: 0, object: 0, land: 0 }));
  const layer = () => {
    const c = document.createElement('canvas');
    return { canvas: c, ctx: c.getContext('2d'), p: null, from: 0, mix: 0, tall: 0 };
  };
  const sky = layer();
  const ridges = [layer(), layer()];
  let W = 0;
  let H = 0;
  let cameraHeight = CAMERA_HIGH;
  let pitch = 0;
  let lean = 0;
  let zoom = 1;
  let land = 0;
  let oldLand = 0;
  let landMix = 1;

  function setSize(w, h) {
    W = canvas.width = w;
    H = canvas.height = h;
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = window.innerWidth * ratio;
    const h = window.innerHeight * ratio;
    const pixel = Math.max(1, Math.round(Math.min(w, h) / 240));
    setSize(Math.ceil(w / pixel), Math.ceil(h / pixel));
    canvas.style.width = `${W * pixel / ratio}px`;
    canvas.style.height = `${H * pixel / ratio}px`;
  }

  const box = (colour, x, y, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };
  // Edges are rounded, not sizes, so neighbouring boxes never leave a gap.
  const boxes = (list, x, y, scale) => {
    for (const [bx, by, bw, bh, colour] of list) {
      const l = Math.round(x + bx * scale);
      const r = Math.round(x + (bx + bw) * scale);
      const t = Math.round(y - (by + bh) * scale);
      const b = Math.round(y - by * scale);
      ctx.fillStyle = colour;
      ctx.fillRect(l, t, Math.max(1, r - l), Math.max(1, b - t));
    }
  };

  function drawSky(p, horizon, pan) {
    if (sky.p !== p || sky.canvas.width !== W) {
      // Painted at full height once per colour step, then cut to the horizon.
      sky.p = p;
      sky.canvas.width = W;
      sky.canvas.height = p.bands.length * BAND;
      p.bands.forEach((colour, i) => {
        sky.ctx.fillStyle = colour;
        sky.ctx.fillRect(0, i * BAND, W, BAND);
        // One dithered row softens each step.
        if (i === 0) return;
        sky.ctx.fillStyle = p.bands[i - 1];
        for (let x = i % 2; x < W; x += 2) sky.ctx.fillRect(x, i * BAND, 1, 1);
      });
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sky.canvas, 0, 0, W, horizon);
    if (horizon < H) box(p.skyLow, 0, horizon, W, H - horizon);
    if (p.stars > 0.02) {
      ctx.fillStyle = '#dfe6ff';
      for (let i = 0; i < 110; i += 1) {
        ctx.globalAlpha = p.stars * (0.3 + noise(i + 500) * 0.7);
        const x = ((noise(i) * W * 2 - pan * 0.35) % (W * 2) + W * 2) % (W * 2);
        const size = noise(i + 900) > 0.93 ? 2 : 1;
        ctx.fillRect(Math.floor(x), Math.floor(noise(i + 200) ** 1.4 * horizon * 0.85), size, size);
      }
      ctx.globalAlpha = 1;
    }
    // The setting moon, straight west: where the night is going.
    const span = W + 400;
    const moon = ((W * 0.72 - pan * 0.35) % span + span) % span - 60;
    const moonY = horizon * (W < H ? 0.46 : 0.62);
    ctx.globalAlpha = clamp(p.stars * 1.2, 0.12, 1);
    for (let y = -11; y <= 11; y += 1) {
      const half = Math.round(Math.sqrt(11.4 * 11.4 - y * y));
      box('#e6e4f4', moon - half, moonY + y, half * 2, 1);
    }
    box('#c4c4e0', moon - 5, moonY - 4, 4, 3);
    box('#c4c4e0', moon + 2, moonY + 2, 5, 3);
    ctx.globalAlpha = 1;
    // Long flat clouds take the colour of the hour.
    for (let i = 0; i < 7; i += 1) {
      const wide = 40 + noise(i + 20) * 70;
      const x = ((noise(i + 3) * span * 1.4 - pan * 0.45) % (span * 1.2) + span * 1.2) % (span * 1.2) - 120;
      const y = horizon * (0.5 + noise(i + 8) * 0.38);
      ctx.globalAlpha = 0.5;
      box(p.far, x, y, wide, 2);
      box(p.far, x + wide * 0.2, y - 2, wide * 0.5, 2);
      box(p.skyLow, x + wide * 0.1, y + 2, wide * 0.7, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Each layer of hills is painted on a strip wider than the screen, and again only when the
  // colours change or the view has slid past the end of the strip.
  function drawRidges(p, base, pan) {
    const now = LANDSCAPES[land];
    const was = LANDSCAPES[oldLand];
    ridges.forEach((strip, layer) => {
      const tall = Math.ceil(H * (layer ? 0.07 : 0.12));
      const shift = Math.round(pan * (layer ? 1 : 0.6)) + 100000;
      const inside = shift >= strip.from && shift + W <= strip.from + strip.canvas.width;
      if (strip.p !== p || strip.mix !== landMix || strip.tall !== tall || !inside) {
        strip.p = p;
        strip.mix = landMix;
        strip.tall = tall;
        strip.from = shift - 128;
        strip.canvas.width = W + 256;
        strip.canvas.height = tall;
        const c = strip.ctx;
        for (let i = 0; i < W + 256; i += 1) {
          const x = strip.from + i;
          const a = RIDGES[now.ridge](x + layer * 777);
          const top = Math.round((landMix >= 1 ? a : lerp(RIDGES[was.ridge](x + layer * 777), a, landMix)) * tall);
          c.fillStyle = layer ? p.near : p.far;
          c.fillRect(i, tall - top, 1, top);
          if (layer === 0 && now.snow && top > tall * 0.66) {
            c.fillStyle = p.pale;
            c.fillRect(i, tall - top, 1, Math.max(1, Math.round((top - tall * 0.66) * 0.7)));
          }
          if (now.ridge === 'skyline' && landMix > 0.6) {
            c.fillStyle = p.lamp;
            for (let y = 3; y < top; y += 1) if (windowAt(x + layer * 777, y)) c.fillRect(i, tall - y, 1, 1);
          }
        }
      }
      ctx.drawImage(strip.canvas, shift - strip.from, 0, W, tall, 0, base - tall, W, tall);
    });
    // Mist lies at the foot of the hills and catches the colour of the horizon.
    ctx.fillStyle = p.mist;
    for (let i = 0; i < 9; i += 1) {
      ctx.globalAlpha = 0.34 * (1 - i / 9);
      ctx.fillRect(0, base - i, W, 1);
    }
    ctx.globalAlpha = 1;
    // Only as deep as the ground can dip: below that the road covers it anyway.
    box(p.fade.groundB[9], 0, base, W, H - base);
  }

  // Integrates curve and height from the car outwards and projects every segment edge.
  function project(road, metres, camera, horizon, focal) {
    const total = road.length / ROAD.size - BEHIND;
    const read = (i, field) => road[(clamp(i, -BEHIND, total - 1) + BEHIND) * ROAD.size + field];
    const base = Math.floor(metres / SEGMENT_M);
    const part = metres / SEGMENT_M - base;
    const here = lerp(read(base, ROAD.height), read(base + 1, ROAD.height), part) / 1000;
    const first = Math.floor((metres - CAR_AHEAD) / SEGMENT_M);
    let x = 0;
    let slope = 0;
    let done = metres;
    let count = 0;
    for (let i = first; i < Math.min(AHEAD, total); i += 1) {
      const edge = i * SEGMENT_M;
      if (edge > metres) {
        const run = edge - done;
        const bend = read(i - 1, ROAD.curve) * BEND;
        x += slope * run + bend * run * run / 2;
        slope += bend * run;
        done = edge;
      }
      const s = spans[count];
      // The first edge may sit behind the camera: slide it to the near plane.
      let z = edge - metres + CAR_AHEAD;
      let y = read(i, ROAD.height) / 1000;
      s.center = read(i, ROAD.center) / 1000;
      s.split = read(i, ROAD.split) / 1000;
      s.flags = read(i, ROAD.flags);
      if (z < 0.6) {
        const t = (0.6 - z) / SEGMENT_M;
        y = lerp(y, read(i + 1, ROAD.height) / 1000, t);
        s.split = lerp(s.split, read(i + 1, ROAD.split) / 1000, t);
        z = 0.6;
      }
      s.index = i;
      s.z = z;
      s.scale = focal / z;
      s.bend = x;
      s.object = read(i, ROAD.object) / 1000;
      s.land = Math.floor(s.flags / 16);
      s.x = W / 2 + (x + s.center - camera.x) * s.scale;
      s.y = horizon - (y - here - camera.height) * s.scale;
      count += 1;
    }
    return count;
  }

  function drawRoad(lead, count, absolute) {
    let clip = H;
    for (let n = 0; n < count - 1; n += 1) {
      const a = spans[n];
      const b = spans[n + 1];
      a.clip = clip;
      const top = Math.max(0, Math.ceil(b.y));
      if (top >= clip || b.y >= a.y) continue;
      const id = absolute + a.index;
      const fog = hazeLevel(a.z, FAR);
      const p = cachedPalette(lead, a.land);
      const tunnel = a.flags & FLAG.tunnel;
      const band = Math.floor(id / 3) % 2;
      const ground = tunnel ? '#100c1c' : p.fade[band ? 'groundA' : 'groundB'][fog];
      const tar = tunnel ? (band ? '#262238' : '#221e32') : p.fade[band ? 'roadA' : 'roadB'][fog];
      const edge = tunnel ? (id % 2 ? '#d8b868' : '#4c4058') : p.fade[id % 2 ? 'edgeA' : 'edgeB'][fog];
      const line = id % 3 === 0 ? (tunnel ? '#c8c0dc' : p.fade.line[fog]) : null;
      const water = LANDSCAPES[a.land].water && !tunnel;
      // On the last step of a fork the two edges belong to different middles.
      const same = !(a.split > 0 && b.split === 0);
      const bx = same ? b.x : b.x + (a.center - b.center) * b.scale;
      const bSplit = same ? b.split : a.split;
      ctx.fillStyle = ground;
      ctx.fillRect(0, top, W, clip - top);
      for (let y = top; y < clip; y += 1) {
        const t = (a.y - y) / (a.y - b.y);
        const x = lerp(a.x, bx, t);
        const scale = lerp(a.scale, b.scale, t);
        const half = scale * HALF_ROAD;
        const kerb = Math.max(1, half * 0.09);
        if (water) {
          const shore = Math.round(x - scale * 13 - lerp(a.split, bSplit, t) * scale);
          if (shore > 0) {
            ctx.fillStyle = p.fade.water[fog];
            ctx.fillRect(0, y, shore, 1);
            ctx.fillStyle = p.fade.glint[fog];
            const at = noise(id * 7 + y * 3) * shore;
            ctx.fillRect(Math.round(at), y, Math.round(3 + scale * 0.4), 1);
          }
        }
        const spread = lerp(a.split, bSplit, t) * scale;
        const sides = spread > 0.5 ? [-1, 1] : [0];
        ctx.fillStyle = edge;
        for (const side of sides) ctx.fillRect(Math.round(x + side * spread - half - kerb), y, Math.round((half + kerb) * 2), 1);
        ctx.fillStyle = tar;
        for (const side of sides) ctx.fillRect(Math.round(x + side * spread - half), y, Math.round(half * 2), 1);
        if (line && half > 8) {
          const wide = Math.max(1, Math.round(half * 0.03));
          ctx.fillStyle = line;
          for (const side of sides) {
            ctx.fillRect(Math.round(x + side * spread - half / 3 - wide / 2), y, wide, 1);
            ctx.fillRect(Math.round(x + side * spread + half / 3 - wide / 2), y, wide, 1);
          }
        }
      }
      clip = top;
    }
  }

  const clipped = (bottom, paint) => {
    if (bottom >= H) { paint(); return; }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, bottom);
    ctx.clip();
    paint();
    ctx.restore();
  };

  function drawShape(name, p, fog, x, y, scale) {
    const { thing, lit, pale, lamp } = p.fade;
    boxes(SHAPES[name].map(([bx, by, bw, bh, light]) => [bx, by, bw, bh, light === 3 ? lamp[fog] : light === 2 ? pale[fog] : light === 1 ? lit[fog] : thing[fog]]), x, y, scale);
  }

  // One ring of tunnel between two segment edges: walls, then ceiling.
  function drawTunnelRing(a, b, id) {
    const shade = clamp(1 - a.z / 260, 0.25, 1);
    const tone = (r, g, bl) => `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(bl * shade)})`;
    const wall = Math.floor(id / 2) % 2 ? tone(62, 52, 84) : tone(54, 45, 74);
    const roof = Math.floor(id / 2) % 2 ? tone(38, 32, 56) : tone(34, 28, 50);
    const topA = a.y - TUNNEL_HIGH * a.scale;
    const topB = b.y - TUNNEL_HIGH * b.scale;
    for (const side of [-1, 1]) {
      const xa = a.x + side * TUNNEL_HALF * a.scale;
      const xb = b.x + side * TUNNEL_HALF * b.scale;
      const from = clamp(Math.floor(Math.min(xa, xb)), -1, W);
      const to = clamp(Math.ceil(Math.max(xa, xb)), -1, W);
      ctx.fillStyle = wall;
      for (let x = from; x < to; x += 1) {
        const t = clamp((x + 0.5 - xa) / (xb - xa || 1), 0, 1);
        const top = Math.max(-1, Math.round(lerp(topA, topB, t)));
        const bottom = Math.min(H, Math.round(lerp(a.y, b.y, t)));
        ctx.fillRect(x, top, 1, bottom - top);
      }
      // A line of pale tiles gives the walls their speed.
      if (id % 2) {
        ctx.fillStyle = tone(216, 184, 104);
        for (let x = from; x < to; x += 1) {
          const t = clamp((x + 0.5 - xa) / (xb - xa || 1), 0, 1);
          const scale = lerp(a.scale, b.scale, t);
          ctx.fillRect(x, Math.round(lerp(a.y, b.y, t) - 1.5 * scale), 1, Math.max(1, Math.round(0.22 * scale)));
        }
      }
    }
    ctx.fillStyle = roof;
    const fromY = Math.max(0, Math.floor(topA));
    for (let y = fromY; y < topB; y += 1) {
      const t = clamp((y + 0.5 - topA) / (topB - topA || 1), 0, 1);
      const x = lerp(a.x, b.x, t);
      const half = TUNNEL_HALF * lerp(a.scale, b.scale, t);
      ctx.fillRect(Math.round(x - half), y, Math.round(half * 2), 1);
    }
    if (id % 5 === 0) box(tone(255, 236, 170), a.x - 1.1 * a.scale, topA, 2.2 * a.scale, Math.max(1, 0.25 * a.scale));
  }

  function drawPortal(s, p, fog) {
    const l = s.x - TUNNEL_HALF * s.scale;
    const r = s.x + TUNNEL_HALF * s.scale;
    const top = s.y - TUNNEL_HIGH * s.scale;
    const { thing, lit } = p.fade;
    const crown = top - 7 * s.scale;
    clipped(s.clip, () => {
      box(thing[fog], l - 46 * s.scale, top - 3 * s.scale, 46 * s.scale, s.y - top + 3 * s.scale);
      box(thing[fog], r, top - 3 * s.scale, 46 * s.scale, s.y - top + 3 * s.scale);
      box(thing[fog], l - 26 * s.scale, crown + 2 * s.scale, r - l + 52 * s.scale, top - crown - 2 * s.scale);
      box(thing[fog], l - 8 * s.scale, crown, r - l + 16 * s.scale, 3 * s.scale);
      box(lit[fog], l - 1 * s.scale, top - 1 * s.scale, r - l + 2 * s.scale, 1 * s.scale);
      box(lit[fog], l - 1 * s.scale, top, 1 * s.scale, s.y - top);
      box(lit[fog], r, top, 1 * s.scale, s.y - top);
    });
  }

  function drawScenery(lead, count, absolute, now, buckets) {
    for (let n = count - 2; n >= 0; n -= 1) {
      const s = spans[n];
      const next = spans[n + 1];
      const p = cachedPalette(lead, s.land);
      const fog = hazeLevel(s.z, FAR);
      const id = absolute + s.index;
      if (s.flags & FLAG.tunnel) {
        if (next.flags & FLAG.tunnel || s.z > 0.7) drawTunnelRing(s, next, id);
        // Seen from outside, the first ring wears the hill around it.
        if (n > 0 && !(spans[n - 1].flags & FLAG.tunnel)) drawPortal(s, p, fog);
      }
      const inFork = s.flags & FLAG.fork;
      const plain = !(s.flags & FLAG.tunnel) && s.z > CAR_AHEAD * 0.7;
      const put = (offset, paint) => {
        const x = s.x + offset * s.scale;
        if (x > -260 && x < W + 260) clipped(s.clip, () => paint(x));
      };
      if (plain && s.z < 420) {
        if (id % 6 === 0) {
          for (const side of [-1, 1]) {
            put(side * (s.split + 7.2), (x) => {
              box(p.fade.thing[fog], x - 0.06 * s.scale, s.y - 0.95 * s.scale, 0.14 * s.scale, 0.95 * s.scale);
              box(p.fade.line[fog], x - 0.06 * s.scale, s.y - 0.9 * s.scale, 0.14 * s.scale, 0.2 * s.scale);
            });
          }
        }
        if (s.object !== 0 && !inFork) {
          const list = LANDSCAPES[s.land].things;
          put(s.object, (x) => drawShape(list[Math.floor(noise(id) * list.length)], p, fog, x, s.y, s.scale));
        }
        if (s.flags & FLAG.sign) put(0, (x) => boxes(signBoxes(now.riskySide), x, s.y, s.scale));
        if (s.flags & FLAG.gore) put(0, (x) => boxes(GORE, x, s.y, s.scale));
      }
      if (now.shelter !== null && now.shelter !== undefined && s.index === Math.floor(now.shelter / SEGMENT_M)) drawShelter(s, p, Math.min(fog, 5));
      for (const thing of buckets.get(s.index) ?? []) drawThing(thing, s, next, now);
    }
  }

  // The place that ends the night: its landmark, twice life size, lamps lit.
  function drawShelter(s, p, fog) {
    clipped(s.clip, () => drawShape(LANDSCAPES[s.land].things[0], p, fog, s.x + 16 * s.scale, s.y, s.scale * 1.9));
  }

  function drawThing(thing, a, b, now) {
    const t = clamp(thing.along, 0, 1);
    const scale = 1 / lerp(1 / a.scale, 1 / b.scale, t);
    if (scale > 90) return;
    const x = W / 2 + (lerp(a.bend, b.bend, t) + thing.x - now.cameraX) * scale;
    // Heights blend in world space, so undo the projection first.
    const rise = lerp((now.horizon - a.y) / a.scale, (now.horizon - b.y) / b.scale, t);
    const y = now.horizon - rise * scale;
    clipped(a.clip, () => {
      ctx.globalAlpha = 0.35;
      const half = thing.kind <= 3 ? 1.1 : 0.7;
      box('#05030c', x - half * scale, y - 0.08 * scale, half * 2 * scale, 0.16 * scale);
      ctx.globalAlpha = 1;
      boxes(boxesFor(thing.kind, thing.state, now.clock), x, y, scale);
    });
  }

  // Low light behind the car throws a long shadow down the road.
  function drawShadow(shade, count, carX, lead, focal) {
    if (shade <= 0.01) return;
    const reach = 2 + (1 - lead) ** 2 * 46;
    ctx.fillStyle = '#0a0618';
    for (let n = 0; n < count - 1; n += 1) {
      const a = spans[n];
      const b = spans[n + 1];
      if (b.z < CAR_AHEAD || a.z > CAR_AHEAD + reach || a.flags & FLAG.tunnel) continue;
      for (let y = Math.max(0, Math.ceil(b.y)); y < Math.min(a.clip, a.y); y += 1) {
        const t = (a.y - y) / (a.y - b.y);
        const scale = lerp(a.scale, b.scale, t);
        const gone = (focal / scale - CAR_AHEAD) / reach;
        if (gone < 0 || gone > 1) continue;
        const half = 0.85 * scale * (1 - gone * 0.35);
        const middle = W / 2 + (lerp(a.bend, b.bend, t) + carX) * scale;
        ctx.globalAlpha = shade * (1 - gone * 0.8);
        ctx.fillRect(Math.round(middle - half), y, Math.round(half * 2), 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Two overlapping pools of lamplight on the road ahead; daylight drowns them.
  function drawBeams(strength, count, carX, focal) {
    if (strength < 0.01) return;
    ctx.fillStyle = '#ffe6a8';
    for (let n = 0; n < count - 1; n += 1) {
      const a = spans[n];
      const b = spans[n + 1];
      if (b.z < CAR_AHEAD + 2 || a.z > 62) continue;
      for (let y = Math.max(0, Math.ceil(b.y)); y < Math.min(a.clip, a.y); y += 1) {
        const t = (a.y - y) / (a.y - b.y);
        const scale = lerp(a.scale, b.scale, t);
        const far = focal / scale - CAR_AHEAD;
        const fade = Math.min(1, far / 4) * clamp(1 - far / 56, 0, 1);
        const half = (0.9 + far * 0.085) * scale;
        const middle = W / 2 + (lerp(a.bend, b.bend, t) + carX) * scale;
        ctx.globalAlpha = strength * fade;
        ctx.fillRect(Math.round(middle - half * 1.35), y, Math.round(half * 2.7), 1);
        ctx.fillRect(Math.round(middle - half), y, Math.round(half * 2), 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWind(ratio, clock, horizon, turbo) {
    if (calm || ratio < 0.7) return;
    ctx.fillStyle = turbo ? '#ff7a78' : '#ffffff';
    ctx.globalAlpha = Math.min(0.5, (ratio - 0.7) * (turbo ? 0.8 : 0.75));
    const lines = turbo ? 26 : 12;
    for (let i = 0; i < lines; i += 1) {
      const phase = clock * 0.035 + noise(i + 40);
      const t = phase % 1;
      const angle = noise(i + 70 + Math.floor(phase) * 13) * Math.PI * 2;
      const far = lerp(0.3, 1.1, t * t) * Math.max(W, H) * 0.6;
      const x = W / 2 + Math.cos(angle) * far;
      const y = horizon + Math.sin(angle) * far * 0.6;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(2 + t * (turbo ? 26 : 12)), 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawPuffs(x, y, clock, count, colour, rise = 34) {
    ctx.fillStyle = colour;
    for (let i = 0; i < count; i += 1) {
      const t = (clock * 0.022 + i / count) % 1;
      const size = Math.round(2 + t * 5);
      ctx.globalAlpha = (1 - t) * 0.6;
      ctx.fillRect(Math.round(x + Math.sin(i * 2.4 + t * 5) * (3 + t * 8)), Math.round(y - t * rise), size, size);
    }
    ctx.globalAlpha = 1;
  }

  // Ribbons of red light from the tail lamps towards the camera.
  function drawTrail(x, ground, clock, strength) {
    for (const side of [-1, 1]) {
      for (let y = 0; y < H - ground + 16; y += 1) {
        const t = y / (H - ground + 16);
        const wobble = Math.sin(clock * 0.5 + y * 0.25) * 1.5;
        ctx.globalAlpha = strength * (1 - t) * 0.85;
        box(y % 3 ? '#e8283c' : '#ff8a80', x + side * (27 + t * 26) - 6 - t * 5 + wobble, ground - 14 + y, 12 + t * 10, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  const stunt = document.createElement('canvas');
  stunt.width = stunt.height = 96;
  const stuntCtx = stunt.getContext('2d');

  function drawPlayer(p, now, carX, ground) {
    const { phase, burn, clock, speedRatio, lead, tumble } = now;
    const strain = Math.abs(now.push) / Math.max(1, now.reach);
    const rough = now.offRoad && speedRatio > 0.05 && !calm;
    const bounce = rough ? Math.floor(clock * 0.5) % 3 : speedRatio > 0.8 && !calm ? Math.floor(clock * 0.25) % 2 : 0;
    const burning = phase === PHASE.burning || phase === PHASE.over;
    const look = { lean, braking: now.braking, clock, speedRatio, driver: !burning || burn < 26, bounce };

    ctx.globalAlpha = 0.45;
    box('#05030c', carX - CAR_WIDTH / 2, ground - 2, CAR_WIDTH, 4);
    ctx.globalAlpha = 1;
    if (tumble > 0) {
      const t = 1 - tumble / 84;
      stuntCtx.clearRect(0, 0, 96, 96);
      drawCar(stuntCtx, 48, 70, look);
      const hop = Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * 40;
      const turn = Math.round(smooth(t * 1.15) * 16) / 16 * Math.PI * 2 * (calm ? 0 : 1);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(carX, ground - 20 - hop);
      ctx.rotate(turn);
      ctx.drawImage(stunt, -48, -50);
      ctx.restore();
      drawPuffs(carX, ground, clock * 2, 12, p.groundA, 40);
      return;
    }
    if (now.turbo > 0) drawTrail(carX, ground, clock, Math.min(1, now.turbo / 30));
    if (now.offRoad && speedRatio > 0.1) {
      drawPuffs(carX - 28, ground, clock * 2, 6, p.groundA);
      drawPuffs(carX + 28, ground, clock * 2 + 9, 6, p.groundA);
    } else if (strain > 0.8 && phase === PHASE.driving) {
      drawPuffs(carX - 28, ground, clock * 2, 4, p.edgeA);
      drawPuffs(carX + 28, ground, clock * 2 + 9, 4, p.edgeA);
    }
    // After a crash the car is a ghost for a moment.
    if (now.mercy > 0 && Math.floor(clock / 8) % 2) ctx.globalAlpha = 0.65;
    drawCar(ctx, carX, ground, look);
    ctx.globalAlpha = 1;
    if (now.garlic > 0) drawPuffs(carX, ground - 14, clock, 9, '#c8dc90', 44);
    if (phase === PHASE.driving && lead < 0.2) drawPuffs(carX - 14, ground - 42, clock, Math.round(3 + (0.2 - lead) * 40), '#8c88a4');
    if (burning) drawAsh(carX - 12, ground - 36, burn);
  }

  function drawAsh(x, y, burn) {
    if (burn < 18 || burn > 150) return;
    const t = (burn - 18) / 132;
    for (let i = 0; i < 80; i += 1) {
      const late = clamp(t * 1.3 - noise(i + 7) * 0.3, 0, 1);
      const drift = (noise(i) * 74 + 8) * late + Math.sin(i + burn * 0.07) * 4 * late;
      const rise = (noise(i + 60) * 60 + 6) * late - late * late * 12;
      ctx.globalAlpha = (1 - late) * 0.95;
      // The first grains still hold the shape of the driver.
      box(i % 5 === 0 ? '#ffb870' : i % 3 ? '#4c4658' : '#a49cb0', x + (noise(i + 30) - 0.5) * 16 + drift, y + (noise(i + 90) - 0.5) * 22 - rise, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // The light runs up the road from behind the car, then stays as a soft glow.
  function drawDawn(burn, horizon) {
    const front = lerp(H, horizon - H * 0.2, smooth(burn / 55));
    const strength = calm ? 0.24 : 0.42;
    ctx.fillStyle = '#fff6dc';
    for (let y = Math.floor(front); y < H; y += 1) {
      ctx.globalAlpha = strength * smooth((y - front) / (H * 0.25)) * smooth(burn / 40);
      ctx.fillRect(0, y, W, 1);
    }
    if (burn < 60 && !calm) {
      ctx.globalAlpha = 0.5 * (1 - burn / 60);
      ctx.fillRect(0, Math.floor(front), W, 2);
    }
    ctx.globalAlpha = 1;
  }

  /** `now` holds interpolated values; `things` lists traffic and items as { kind, state, x, at }. */
  function draw(now, road, things) {
    const { lead, speedRatio, clock, phase, burn, metres } = now;
    if (now.landscape !== land) { oldLand = land; land = now.landscape; landMix = 0; }
    landMix = Math.min(1, landMix + 0.012);
    const p = cachedPalette(lead, land);
    zoom = lerp(zoom, calm || now.turbo === 0 ? 1 : 0.86, 0.08);
    const focal = (0.3 * W + 72) * zoom;
    const carLine = Math.round(H * (W < H ? 0.76 : 0.92));

    // `base` counts from the segment the car is in, `metres` from its near edge.
    const base = Math.floor(metres / SEGMENT_M);
    const heightAt = (i) => road[(i + BEHIND) * ROAD.size + ROAD.height] / 1000;
    const grade = (heightAt(base + 3) - heightAt(base)) / (3 * SEGMENT_M);

    cameraHeight = lerp(cameraHeight, calm ? CAMERA_HIGH : lerp(CAMERA_HIGH, CAMERA_LOW, smooth(speedRatio)), 0.06);
    pitch = lerp(pitch, calm ? 0 : grade * focal * 0.22, 0.1);
    lean = lerp(lean, now.steer + (now.garlic > 0 ? Math.sin(clock * 0.35) * 0.4 : 0), 0.25);
    const shake = calm || now.bump <= 0 ? 0 : Math.round(Math.sin(clock * 2.1) * now.bump * 0.08);
    const horizon = Math.round(carLine - cameraHeight * focal / CAR_AHEAD + pitch) + shake;
    const pan = now.heading * BEND * focal;

    // The camera hangs back towards the middle of the road the car is on.
    const camera = { x: now.x - now.offset * 0.12, height: cameraHeight };
    const count = project(road, metres, camera, horizon, focal);
    Object.assign(now, { horizon, cameraX: camera.x });

    drawSky(p, horizon, pan);
    drawRidges(p, horizon + Math.round(pitch * 0.6), pan);
    drawRoad(lead, count, now.segment);
    if (now.phase === PHASE.driving || now.phase >= PHASE.arriving) drawBeams(now.tunnel ? 0.16 : p.beams, count, now.x - camera.x, focal);
    if (!now.tunnel) drawShadow(p.shade, count, now.x - camera.x, lead, focal);

    const buckets = new Map();
    for (const thing of things) {
      if (thing.at - metres < -CAR_AHEAD + 0.8) continue;
      const index = Math.floor(thing.at / SEGMENT_M);
      if (!buckets.has(index)) buckets.set(index, []);
      buckets.get(index).push({ ...thing, along: thing.at / SEGMENT_M - index });
    }
    drawScenery(lead, count, now.segment, now, buckets);

    const scale = focal / CAR_AHEAD;
    const carX = Math.round(W / 2 + (now.x - camera.x) * scale);
    const ground = Math.round(horizon + cameraHeight * scale);
    drawPlayer(p, now, carX, ground);
    drawWind(speedRatio, clock, horizon, now.turbo > 0);
    if (phase === PHASE.burning || phase === PHASE.over) drawDawn(burn, horizon);
    if (now.mirror !== false) {
      drawMirror(ctx, box, { W, H, lead, lit: now.leadMetres, road, things, metres, travelled: now.segment * SEGMENT_M + metres, clock, landscape: land, tunnel: now.tunnel, bend: BEND, calm });
    }
  }

  /** Forgets camera motion and landscape blends, for a new run or a still picture. */
  function settle(landscape, speedRatio = 0.4) {
    land = oldLand = landscape;
    landMix = 1;
    pitch = lean = 0;
    zoom = 1;
    cameraHeight = calm ? CAMERA_HIGH : lerp(CAMERA_HIGH, CAMERA_LOW, smooth(speedRatio));
  }

  return { resize, setSize, draw, settle };
}
