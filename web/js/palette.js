import { LANDSCAPES } from './landscapes.js';

// The sky and the whole world take their colours from one number: the lead, from 1 to 0.
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

const KEYS = ['skyTop', 'skyMid', 'skyLow', 'far', 'near', 'groundA', 'groundB', 'roadA', 'roadB',
  'edgeA', 'edgeB', 'line', 'haze', 'thing', 'sun'];

// [lead, stars, shade, ...colours in KEYS order]
const STOPS = [
  [1.00, 1.0, 0.00, '#04051a', '#0a1036', '#1b2660', '#121a45', '#0a0f2c', '#0e1a30', '#0b1528', '#1c2038', '#191d33', '#7884b8', '#2a3158', '#a8b4e0', '#18204e', '#060a1e', '#5a4a90'],
  [0.75, 0.8, 0.12, '#0b0730', '#2b1560', '#6a3498', '#2c1c60', '#170f3c', '#1c1a44', '#171639', '#2a2548', '#262142', '#9a8cd0', '#3c2c68', '#c8b8f0', '#4c2c80', '#0f0a28', '#c06ab8'],
  [0.50, 0.3, 0.30, '#231352', '#84307e', '#f07a9c', '#5c2a70', '#321a50', '#3c2650', '#342148', '#403450', '#3a2f4a', '#e0a0c0', '#5c3866', '#f4d0e0', '#b45c90', '#1e1034', '#ff9a80'],
  [0.25, 0.0, 0.45, '#5a3078', '#e0705c', '#ffc46c', '#a05468', '#60344c', '#84583c', '#7a5038', '#665256', '#5f4c50', '#ffe0a8', '#8c5c50', '#fff0d0', '#eca468', '#38202c', '#ffd070'],
  [0.05, 0.0, 0.55, '#f0b468', '#ffdc98', '#fffae4', '#e8b888', '#b88c68', '#d8b47c', '#d0ac76', '#b09c88', '#a89480', '#fffaf0', '#c89c70', '#ffffff', '#fff0cc', '#745848', '#fffbe8'],
  [0.00, 0.0, 0.55, '#ffe4b0', '#fff4d4', '#ffffff', '#f8dcb4', '#dcb890', '#ecd09c', '#e6ca98', '#ccbaa4', '#c4b29c', '#ffffff', '#e0bc90', '#ffffff', '#fffaea', '#987860', '#ffffff'],
].map(([lead, stars, shade, ...colours]) => ({ lead, stars, shade, colours: colours.map(hex) }));

const HAZE_LEVELS = 12;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c) => `rgb(${c.map(Math.round).join(',')})`;

// When a channel would clip, all three shrink together, so bright ground keeps its hue.
const tint = (c, by) => {
  const raw = c.map((v, i) => v * by[i]);
  const over = Math.max(255, ...raw) / 255;
  return raw.map((v) => v / over);
};

export function paletteFor(lead, landscape = 0) {
  let i = 0;
  while (i < STOPS.length - 2 && lead < STOPS[i + 1].lead) i += 1;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  const t = Math.min(1, Math.max(0, (a.lead - lead) / (a.lead - b.lead)));
  const rgb = Object.fromEntries(KEYS.map((key, k) => [key, mix(a.colours[k], b.colours[k], t)]));
  const land = LANDSCAPES[landscape];
  // Sunlight washes out the character of the ground, as it does with every colour.
  const own = land.ground.map((v) => 1 + (v - 1) * (0.45 + lead * 0.75));
  rgb.groundA = tint(rgb.groundA, own);
  rgb.groundB = tint(rgb.groundB, own);
  rgb.far = tint(rgb.far, land.far);
  rgb.near = tint(rgb.near, land.far);
  rgb.lit = mix(rgb.thing, rgb.haze, 0.38);
  rgb.pale = mix(rgb.edgeA, rgb.thing, 0.3);
  rgb.lamp = mix([255, 226, 150], rgb.thing, Math.min(0.75, (1 - lead) * 0.8));
  rgb.water = mix(rgb.skyMid, rgb.groundB, 0.15);
  rgb.glint = mix(rgb.skyLow, rgb.water, 0.2);
  rgb.mist = mix(rgb.skyLow, rgb.haze, 0.5);
  const p = { beams: 0.16 * lead ** 0.6, stars: a.stars + (b.stars - a.stars) * t, shade: a.shade + (b.shade - a.shade) * t, rgb };
  for (const key of Object.keys(rgb)) p[key] = css(rgb[key]);
  // Road colours fade into the haze with distance, in a few flat steps.
  p.fade = {};
  for (const key of ['groundA', 'groundB', 'roadA', 'roadB', 'edgeA', 'edgeB', 'line', 'thing', 'lit', 'pale', 'lamp', 'water', 'glint']) {
    p.fade[key] = Array.from({ length: HAZE_LEVELS }, (_, n) => css(mix(rgb[key], rgb.haze, (n / (HAZE_LEVELS - 1)) ** 1.6 * 0.92)));
  }
  // Sky bands, from the top of the screen to the horizon.
  p.bands = Array.from({ length: 28 }, (_, n) => {
    const at = n / 27;
    return css(at < 0.55 ? mix(rgb.skyTop, rgb.skyMid, at / 0.55) : mix(rgb.skyMid, rgb.skyLow, (at - 0.55) / 0.45));
  });
  return p;
}

export const hazeLevel = (metres, far) => Math.min(HAZE_LEVELS - 1, Math.floor(metres / far * HAZE_LEVELS));

const cache = new Map();
// 200 steps are too fine to see and keep us from mixing colours on every frame.
export function cachedPalette(lead, landscape = 0) {
  const step = Math.round(Math.min(1, Math.max(0, lead)) * 200);
  const key = landscape * 1000 + step;
  if (!cache.has(key)) cache.set(key, paletteFor(step / 200, landscape));
  return cache.get(key);
}
