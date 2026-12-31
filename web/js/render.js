// Draws one frame from the numbers of the simulation. Rows of flat pixels, no smoothing.
import { AHEAD, BEHIND, PHASE, SEGMENT_M } from './engine.js';
import { cachedPalette, hazeLevel } from './palette.js';
import { CAR_WIDTH, drawCar } from './car.js';

const HALF_ROAD = 6;
const CAR_AHEAD = 4.4; // metres from the camera to the car
const CAMERA_HIGH = 2.45;
const CAMERA_LOW = 1.85;
const BEND = 1.35e-5; // radians per metre for one unit of curve
const FAR = AHEAD * SEGMENT_M;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
// Stable noise per integer, for scenery that must not flicker.
const noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export function createRenderer(canvas, { calm }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const spans = Array.from({ length: AHEAD + BEHIND }, () => ({ z: 0, x: 0, y: 0, scale: 0, clip: 0, index: 0 }));
  let W = 0;
  let H = 0;
  let cameraHeight = CAMERA_HIGH;
  let pitch = 0;
  let lean = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = window.innerWidth * ratio;
    const h = window.innerHeight * ratio;
    const pixel = Math.max(1, Math.round(Math.min(w, h) / 240));
    W = canvas.width = Math.ceil(w / pixel);
    H = canvas.height = Math.ceil(h / pixel);
    canvas.style.width = `${W * pixel / ratio}px`;
    canvas.style.height = `${H * pixel / ratio}px`;
  }

  const box = (colour, x, y, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  };

  function drawSky(p, horizon, pan) {
    const count = p.bands.length;
    const tall = horizon / count;
    for (let i = 0; i < count; i += 1) {
      const top = Math.round(i * tall);
      box(p.bands[i], 0, top, W, Math.ceil(tall) + 1);
      // One dithered row softens each step.
      if (i > 0) {
        ctx.fillStyle = p.bands[i - 1];
        for (let x = i % 2; x < W; x += 2) ctx.fillRect(x, top, 1, 1);
      }
    }
    if (horizon < H) box(p.skyLow, 0, horizon, W, H - horizon);
    if (p.stars > 0.02) {
      ctx.fillStyle = '#dfe6ff';
      for (let i = 0; i < 90; i += 1) {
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
    const moonY = horizon * (W < H ? 0.42 : 0.6);
    ctx.globalAlpha = clamp(p.stars * 1.2, 0.12, 1);
    for (let y = -11; y <= 11; y += 1) {
      const half = Math.round(Math.sqrt(11.4 * 11.4 - y * y));
      box('#e6e4f4', moon - half, moonY + y, half * 2, 1);
    }
    box('#c4c4e0', moon - 5, moonY - 4, 4, 3);
    box('#c4c4e0', moon + 2, moonY + 2, 5, 3);
    ctx.globalAlpha = 1;
  }

  function drawRidge(colour, horizon, pan, height, rough) {
    ctx.fillStyle = colour;
    for (let x = 0; x < W; x += 1) {
      const u = (x + Math.round(pan)) * rough;
      const top = (Math.sin(u) + Math.sin(u * 2.3 + 1.3) * 0.5 + Math.sin(u * 5.1 + 4) * 0.22 + 1.8) / 3.5 * height;
      ctx.fillRect(x, Math.round(horizon - top), 1, Math.ceil(top) + 1);
    }
  }

  // Integrates curve and height from the car outwards and projects every segment edge.
  function project(road, base, metres, camera, horizon, focal) {
    const curve = (i) => road[(clamp(i, -BEHIND, AHEAD - 1) + BEHIND) * 2];
    const height = (i) => road[(clamp(i, -BEHIND, AHEAD - 1) + BEHIND) * 2 + 1] / 1000;
    const part = metres / SEGMENT_M - base;
    const here = lerp(height(base), height(base + 1), part);
    const first = Math.floor((metres - CAR_AHEAD) / SEGMENT_M);
    let x = 0;
    let slope = 0;
    let done = metres;
    let count = 0;
    for (let i = first; i < AHEAD - 1; i += 1) {
      const edge = i * SEGMENT_M;
      if (edge > metres) {
        const run = edge - done;
        const bend = curve(i - 1) * BEND;
        x += slope * run + bend * run * run / 2;
        slope += bend * run;
        done = edge;
      }
      const s = spans[count];
      // The first edge may sit behind the camera: slide it to the near plane.
      let z = edge - metres + CAR_AHEAD;
      let y = height(i);
      if (z < 0.6) {
        y = lerp(y, height(i + 1), (0.6 - z) / SEGMENT_M);
        z = 0.6;
      }
      s.index = i;
      s.z = z;
      s.scale = focal / z;
      s.x = W / 2 + (x - camera.x) * s.scale;
      s.y = horizon - (y - here - camera.height) * s.scale;
      count += 1;
    }
    return { count, here };
  }

  function drawRoad(p, count, absolute) {
    let clip = H;
    for (let n = 0; n < count - 1; n += 1) {
      const a = spans[n];
      const b = spans[n + 1];
      a.clip = clip;
      const top = Math.max(0, Math.ceil(b.y));
      if (top >= clip || b.y >= a.y) continue;
      const id = absolute + a.index;
      const fog = hazeLevel(a.z, FAR);
      const ground = p.fade[Math.floor(id / 3) % 2 ? 'groundA' : 'groundB'][fog];
      const tar = p.fade[Math.floor(id / 3) % 2 ? 'roadA' : 'roadB'][fog];
      const edge = p.fade[id % 2 ? 'edgeA' : 'edgeB'][fog];
      const line = id % 3 === 0 ? p.fade.line[fog] : null;
      ctx.fillStyle = ground;
      ctx.fillRect(0, top, W, clip - top);
      for (let y = top; y < clip; y += 1) {
        const t = (a.y - y) / (a.y - b.y);
        const x = lerp(a.x, b.x, t);
        const half = lerp(a.scale, b.scale, t) * HALF_ROAD;
        const kerb = Math.max(1, half * 0.09);
        ctx.fillStyle = edge;
        ctx.fillRect(Math.round(x - half - kerb), y, Math.round((half + kerb) * 2), 1);
        ctx.fillStyle = tar;
        ctx.fillRect(Math.round(x - half), y, Math.round(half * 2), 1);
        if (line && half > 8) {
          const wide = Math.max(1, Math.round(half * 0.03));
          ctx.fillStyle = line;
          ctx.fillRect(Math.round(x - half / 3 - wide / 2), y, wide, 1);
          ctx.fillRect(Math.round(x + half / 3 - wide / 2), y, wide, 1);
        }
      }
      clip = top;
    }
  }

  function drawThing(kind, colour, light, x, y, s) {
    if (kind === 0) { // reflector post
      box(colour, x - 0.06 * s, y - 0.95 * s, 0.14 * s, 0.95 * s);
      box(light, x - 0.06 * s, y - 0.9 * s, 0.14 * s, 0.2 * s);
    } else if (kind === 1) { // cypress
      box(colour, x - 0.2 * s, y - s, 0.4 * s, s);
      for (let i = 0; i < 7; i += 1) {
        const wide = Math.sin((i + 1.2) / 8.4 * Math.PI) * 2.1 * s;
        box(colour, x - wide / 2, y - (1.7 + i) * s, wide, s + 1);
      }
    } else if (kind === 2) { // bare tree
      box(colour, x - 0.18 * s, y - 4.2 * s, 0.36 * s, 4.2 * s);
      box(colour, x - 1.6 * s, y - 3.4 * s, 1.6 * s, 0.22 * s);
      box(colour, x - 1.6 * s, y - 4.6 * s, 0.22 * s, 1.3 * s);
      box(colour, x, y - 2.7 * s, 1.3 * s, 0.22 * s);
      box(colour, x + 1.2 * s, y - 3.9 * s, 0.22 * s, 1.3 * s);
      box(colour, x - 0.7 * s, y - 5 * s, 0.2 * s, 1.7 * s);
    } else { // boulder
      box(colour, x - 1.1 * s, y - 0.7 * s, 2.2 * s, 0.7 * s);
      box(colour, x - 0.7 * s, y - 1.2 * s, 1.5 * s, 0.6 * s);
    }
  }

  function drawScenery(p, count, absolute) {
    for (let n = count - 2; n > 0; n -= 1) {
      const s = spans[n];
      if (s.z < CAR_AHEAD * 0.7 || s.z > 420) continue;
      const id = absolute + s.index;
      const colour = p.fade.thing[hazeLevel(s.z, FAR)];
      const put = (kind, side) => {
        const x = s.x + side * s.scale * HALF_ROAD;
        if (x < -140 || x > W + 140) return;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, s.clip);
        ctx.clip();
        drawThing(kind, colour, p.line, x, s.y, s.scale);
        ctx.restore();
      };
      if (id % 6 === 0) { put(0, -1.2); put(0, 1.2); }
      for (const side of [-1, 1]) {
        const roll = noise(id * 2 + (side + 1) / 2);
        if (roll < 0.26) put(1 + Math.floor(roll * 11.5) % 3, side * (1.6 + noise(id * 3 + side) * 3.4));
      }
    }
  }

  // Low light behind the car throws a long shadow down the road.
  function drawShadow(p, count, carX, lead, focal) {
    if (p.shade <= 0.01) return;
    const reach = 2 + (1 - lead) ** 2 * 46;
    ctx.fillStyle = '#0a0618';
    for (let n = 0; n < count - 1; n += 1) {
      const a = spans[n];
      const b = spans[n + 1];
      if (b.z < CAR_AHEAD || a.z > CAR_AHEAD + reach) continue;
      for (let y = Math.max(0, Math.ceil(b.y)); y < Math.min(a.clip, a.y); y += 1) {
        const t = (a.y - y) / (a.y - b.y);
        const scale = lerp(a.scale, b.scale, t);
        const gone = (focal / scale - CAR_AHEAD) / reach;
        if (gone < 0 || gone > 1) continue;
        const half = 0.85 * scale * (1 - gone * 0.35);
        ctx.globalAlpha = p.shade * (1 - gone * 0.8);
        ctx.fillRect(Math.round(lerp(a.x, b.x, t) + carX * scale - half), y, Math.round(half * 2), 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawMirror(p, road, lead, metres, clock) {
    const w = Math.round(clamp(W * 0.36, 104, 168));
    const h = Math.round(w * 0.32);
    const left = Math.round((W - w) / 2);
    const top = W < H ? Math.round(H * 0.125) : 5;
    box('#0a0818', left - 3, top - 2, w + 6, h + 4);
    box('#0a0818', left - 2, top - 3, w + 4, h + 6);
    box('#4a4670', left - 2, top - 2, w + 4, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.clip();

    const near = 1 - lead;
    const horizon = top + Math.round(h * 0.56);
    // The east is always one step brighter than the sky ahead.
    const east = cachedPalette(clamp(lead * 0.72, 0.02, 1));
    const rows = horizon - top;
    for (let y = 0; y < rows; y += 1) box(east.bands[Math.floor(y / rows * 27)], left, top + y, w, 1);

    const radius = Math.round(h * (0.2 + near * 0.3));
    const sunX = left + w / 2;
    const sunY = Math.round(horizon + radius * (1.02 - near * 1.75));
    ctx.fillStyle = east.sun;
    for (let ring = 3; ring >= 0; ring -= 1) {
      const r = radius + ring * (3 + near * 7);
      ctx.globalAlpha = ring === 0 ? 1 : 0.13 + near * 0.12;
      for (let y = -Math.round(r); y <= r; y += 1) {
        const row = sunY + y;
        if (row < top || row >= horizon) continue;
        const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
        ctx.fillRect(sunX - half, row, half * 2, 1);
      }
    }
    ctx.globalAlpha = 1;
    box(east.skyLow, left, horizon - 1, w, 1);

    // The road we leave behind, with the sunrise line running up it.
    const focal = w * 0.5;
    let x = 0;
    let slope = 0;
    let last = 0;
    const lit = lead * 1000;
    for (let y = top + h - 1; y >= horizon; y -= 1) {
      const z = 1.7 * focal / (y - horizon + 0.6);
      const run = Math.min(z, BEHIND * SEGMENT_M) - last;
      if (run > 0) {
        const at = clamp(BEHIND - Math.floor(last / SEGMENT_M), 0, BEHIND);
        const bend = road[at * 2] * BEND;
        x += slope * run + bend * run * run / 2;
        slope += bend * run;
        last += run;
      }
      const scale = focal / z;
      const sunlit = z > lit;
      const stripe = Math.floor((metres - z) / 12) % 2 === 0;
      box(sunlit ? '#fff2cc' : stripe ? p.groundA : p.groundB, left, y, w, 1);
      const half = HALF_ROAD * scale;
      box(sunlit ? '#fffaf0' : stripe ? p.roadA : p.roadB, sunX + x * scale - half, y, half * 2, 1);
      if (stripe && half > 5) box(p.line, sunX + x * scale, y, 1, 1);
    }
    // A slow glint keeps the glass alive.
    ctx.globalAlpha = 0.08;
    const glint = left + (clock * 0.12 % (w * 3));
    for (let y = 0; y < h; y += 1) box('#ffffff', glint - y * 0.6, top + y, 7, 1);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawWind(ratio, clock, horizon) {
    if (calm || ratio < 0.7) return;
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = (ratio - 0.7) * 0.75;
    for (let i = 0; i < 12; i += 1) {
      const t = (clock * 0.035 + noise(i + 40)) % 1;
      const angle = noise(i + 70 + Math.floor(clock * 0.035 + noise(i + 40)) * 13) * Math.PI * 2;
      const far = lerp(0.3, 1.1, t * t) * Math.max(W, H) * 0.6;
      const x = W / 2 + Math.cos(angle) * far;
      const y = horizon + Math.sin(angle) * far * 0.6;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(2 + t * 12), 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawPuffs(x, y, clock, count, colour) {
    ctx.fillStyle = colour;
    for (let i = 0; i < count; i += 1) {
      const t = (clock * 0.022 + i / count) % 1;
      const size = Math.round(2 + t * 5);
      ctx.globalAlpha = (1 - t) * 0.6;
      ctx.fillRect(Math.round(x + Math.sin(i * 2.4 + t * 5) * (3 + t * 8)), Math.round(y - t * 34), size, size);
    }
    ctx.globalAlpha = 1;
  }

  /** `now` holds interpolated simulation values. */
  function draw(now, road) {
    const { lead, speedRatio, clock, phase, burn } = now;
    const p = cachedPalette(lead);
    const focal = 0.3 * W + 72;
    const carLine = Math.round(H * (W < H ? 0.76 : 0.92));

    // `base` counts from the segment the car is in, `metres` from its near edge.
    const { metres } = now;
    const base = Math.floor(metres / SEGMENT_M);
    const heightAt = (i) => road[(i + BEHIND) * 2 + 1] / 1000;
    const grade = (heightAt(base + 3) - heightAt(base)) / (3 * SEGMENT_M);

    cameraHeight = lerp(cameraHeight, calm ? CAMERA_HIGH : lerp(CAMERA_HIGH, CAMERA_LOW, smooth(speedRatio)), 0.06);
    pitch = lerp(pitch, calm ? 0 : grade * focal * 0.22, 0.1);
    lean = lerp(lean, now.steer, 0.25);
    const horizon = Math.round(carLine - cameraHeight * focal / CAR_AHEAD + pitch);
    const pan = now.heading * BEND * focal;

    const camera = { x: now.x * 0.88, height: cameraHeight };
    const { count } = project(road, base, metres, camera, horizon, focal);

    const lift = Math.round(pitch * 0.6);
    drawSky(p, horizon, pan);
    drawRidge(p.far, horizon + lift, pan * 0.6, H * 0.12, 0.021);
    drawRidge(p.near, horizon + lift, pan, H * 0.06, 0.043);
    box(p.near, 0, horizon + lift, W, H);
    drawRoad(p, count, now.segment);
    drawShadow(p, count, now.x, lead, focal);
    drawScenery(p, count, now.segment);

    const scale = focal / CAR_AHEAD;
    const carX = Math.round(W / 2 + (now.x - camera.x) * scale);
    const ground = Math.round(horizon + cameraHeight * scale);
    const rough = now.offRoad && speedRatio > 0.05 && !calm;
    const bounce = rough ? Math.floor(clock * 0.5) % 3 : speedRatio > 0.8 && !calm ? Math.floor(clock * 0.25) % 2 : 0;
    const strain = Math.abs(now.push) / Math.max(1, now.reach);

    ctx.globalAlpha = 0.45;
    box('#05030c', carX - CAR_WIDTH / 2, ground - 2, CAR_WIDTH, 4);
    ctx.globalAlpha = 1;
    if (now.offRoad && speedRatio > 0.1) {
      drawPuffs(carX - 28, ground, clock * 2, 6, p.groundA);
      drawPuffs(carX + 28, ground, clock * 2 + 9, 6, p.groundA);
    } else if (strain > 0.8 && phase === PHASE.driving) {
      drawPuffs(carX - 28, ground, clock * 2, 4, p.edgeA);
      drawPuffs(carX + 28, ground, clock * 2 + 9, 4, p.edgeA);
    }
    const ash = phase !== PHASE.driving;
    drawCar(ctx, carX, ground, { lean, braking: now.braking, clock, speedRatio, driver: !ash || burn < 26, bounce });
    if (!ash && lead < 0.2) drawPuffs(carX - 14, ground - 42, clock, Math.round(3 + (0.2 - lead) * 40), '#8c88a4');
    if (ash) drawAsh(carX - 12, ground - 36, burn);

    drawWind(speedRatio, clock, horizon);
    if (ash) drawDawn(burn, horizon);
    drawMirror(p, road, lead, now.segment * SEGMENT_M + metres, clock);
  }

  function drawAsh(x, y, burn) {
    if (burn < 20 || burn > 130) return;
    const t = (burn - 20) / 110;
    for (let i = 0; i < 46; i += 1) {
      const drift = noise(i) * 60 * t + Math.sin(i + burn * 0.08) * 3;
      const rise = noise(i + 60) * 46 * t - t * t * 18;
      ctx.globalAlpha = (1 - t) * 0.9;
      box(i % 3 ? '#4c4658' : '#a49cb0', x + (noise(i + 30) - 0.5) * 16 + drift, y + (noise(i + 90) - 0.5) * 18 - rise, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // The light runs up the road from behind the car, then stays as a soft glow.
  function drawDawn(burn, horizon) {
    const front = lerp(H, horizon - H * 0.2, smooth(burn / 55));
    const strength = calm ? 0.28 : 0.5;
    ctx.fillStyle = '#fff6dc';
    for (let y = Math.floor(front); y < H; y += 1) {
      ctx.globalAlpha = strength * smooth((y - front) / (H * 0.25)) * smooth(burn / 40);
      ctx.fillRect(0, y, W, 1);
    }
    ctx.globalAlpha = 1;
  }

  return { resize, draw };
}
