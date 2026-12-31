// Vehicles, bags, crates and signs, described in metres and painted as flat boxes.
// Tail lamps and signals are amber: red belongs to the player, the blood and the turbo.
import { KIND } from './engine.js';

const BODIES = [
  { main: '#2c8c8c', dark: '#1c5a62', light: '#58c0b4' },
  { main: '#c8b070', dark: '#86703e', light: '#ecd89c' },
  { main: '#6c7cb4', dark: '#444e80', light: '#a0b0e0' },
  { main: '#4c8c58', dark: '#2e5a3c', light: '#80bc80' },
];

// [x, bottom, width, height, colour]
function carBoxes(c) {
  return [
    [-0.95, 0, 0.35, 0.4, '#0a0812'], [0.6, 0, 0.35, 0.4, '#0a0812'],
    [-0.95, 0.28, 1.9, 0.55, c.main], [-0.95, 0.28, 1.9, 0.14, c.dark],
    [-0.72, 0.83, 1.44, 0.5, c.dark], [-0.6, 0.88, 1.2, 0.36, '#1a2040'], [-0.72, 1.3, 1.44, 0.1, c.light],
    [-0.9, 0.58, 0.4, 0.14, '#ffc46c'], [0.5, 0.58, 0.4, 0.14, '#ffc46c'], [-0.25, 0.45, 0.5, 0.16, '#d8d4c0'],
  ];
}

const TRUCK = [
  [-1.2, 0, 0.5, 0.7, '#0a0812'], [0.7, 0, 0.5, 0.7, '#0a0812'],
  [-1.3, 0.6, 2.6, 0.3, '#3a4060'], [-1.3, 0.9, 2.6, 2.7, '#98a4c8'], [-1.3, 0.9, 0.12, 2.7, '#5c688c'], [1.18, 0.9, 0.12, 2.7, '#5c688c'],
  [-0.03, 0.9, 0.06, 2.7, '#5c688c'], [-1.3, 3.5, 2.6, 0.14, '#c8d0ec'], [-0.3, 1.8, 0.1, 0.8, '#5c688c'], [0.2, 1.8, 0.1, 0.8, '#5c688c'],
];

const GARLIC_TRUCK = [
  [-1.2, 0, 0.5, 0.7, '#0a0812'], [0.7, 0, 0.5, 0.7, '#0a0812'],
  [-1.3, 0.6, 2.6, 0.3, '#2c4a34'], [-1.3, 0.9, 2.6, 1.1, '#5c8c50'], [-1.3, 1.35, 2.6, 0.12, '#2c4a34'],
  [-1.2, 2, 2.4, 0.5, '#efe8d4'], [-1, 2.5, 0.6, 0.35, '#efe8d4'], [-0.3, 2.5, 0.6, 0.45, '#fffaf0'], [0.4, 2.5, 0.6, 0.35, '#efe8d4'],
  [-0.75, 2.85, 0.12, 0.25, '#9cb070'], [-0.05, 2.95, 0.12, 0.25, '#9cb070'], [0.65, 2.85, 0.12, 0.25, '#9cb070'],
  [-0.7, 2.1, 0.1, 0.35, '#b8ac90'], [0.1, 2.1, 0.1, 0.35, '#b8ac90'], [0.8, 2.1, 0.1, 0.35, '#b8ac90'],
];

const lamps = (blink, clock) => {
  const on = Math.floor(clock / 9) % 2 === 0;
  return [
    [-1.28, 0.66, 0.5, 0.2, blink === 1 && on ? '#fff0b0' : '#c88838'],
    [0.78, 0.66, 0.5, 0.2, blink === 2 && on ? '#fff0b0' : '#c88838'],
    // A big arrow of light, readable from far away and without colour.
    ...(blink && on ? [[blink === 1 ? -1.9 : 1.3, 1.6, 0.6, 0.5, '#fff0b0'], [blink === 1 ? -2.3 : 1.9, 1.72, 0.4, 0.26, '#fff0b0']] : []),
  ];
};

const pouch = (x, y) => [
  [x - 0.42, y, 0.84, 1, '#d81f33'], [x - 0.42, y, 0.84, 0.16, '#8c1024'], [x - 0.34, y + 1, 0.68, 0.14, '#ff5a58'],
  [x - 0.1, y + 1.14, 0.2, 0.2, '#ffe2e0'], [x - 0.24, y + 0.34, 0.48, 0.4, '#ffe2e0'], [x - 0.07, y + 0.4, 0.14, 0.28, '#d81f33'], [x - 0.32, y + 0.76, 0.12, 0.2, '#ff9a98'],
];

const CRATE = [
  [-0.75, 0, 1.5, 0.8, '#8c6440'], [-0.75, 0.34, 1.5, 0.1, '#5c4028'], [-0.75, 0, 0.12, 0.8, '#b48858'], [0.63, 0, 0.12, 0.8, '#b48858'],
  [-0.6, 0.8, 0.5, 0.4, '#efe8d4'], [-0.05, 0.8, 0.6, 0.5, '#fffaf0'], [-0.4, 1.2, 0.1, 0.2, '#9cb070'], [0.2, 1.3, 0.1, 0.2, '#9cb070'],
];

export function boxesFor(kind, state, clock) {
  if (kind === KIND.car) return carBoxes(BODIES[state % 16 % BODIES.length]);
  if (kind === KIND.truck) return [...TRUCK, ...lamps(state >> 4, clock)];
  if (kind === KIND.garlicTruck) return [...GARLIC_TRUCK, ...lamps(0, clock)];
  if (kind === KIND.crate) return CRATE;
  const lift = 0.35 + Math.sin(clock * 0.09) * 0.12;
  return kind === KIND.bagRisky ? [...pouch(-0.5, lift), ...pouch(0.5, lift + 0.12)] : pouch(0, lift);
}

/** Gantry over the road. The dangerous way gets a zigzag, the safe one a plain long arrow. */
export function signBoxes(riskySide) {
  const board = (side) => {
    const at = side * 3.1;
    const risky = side === riskySide;
    const back = risky ? '#ffc46c' : '#dfe6ff';
    const ink = '#1b1040';
    const arrow = risky
      ? [[at - 0.5, 5.2, 0.35, 0.7, ink], [at - 0.2, 5.7, 0.35, 0.7, ink], [at + 0.1, 6.2, 0.35, 0.7, ink], [at - 0.2, 6.9, 0.95, 0.3, ink]]
      : [[at - 0.15, 5.2, 0.3, 1.7, ink], [at - 0.55, 6.5, 1.1, 0.3, ink], [at - 0.3, 6.8, 0.6, 0.3, ink]];
    return [[at - 2.6, 4.8, 5.2, 2.8, ink], [at - 2.45, 4.95, 4.9, 2.5, back], ...arrow,
      [side < 0 ? at - 2 : at + 1.2, 6, 0.8, 0.35, ink], [side < 0 ? at - 2.2 : at + 1.8, 5.85, 0.35, 0.65, ink]];
  };
  return [[-6.9, 0, 0.35, 7.6, '#0a0818'], [6.55, 0, 0.35, 7.6, '#0a0818'], ...board(-1), ...board(1)];
}

/** The barrier where the road splits. */
export const GORE = [
  [-1.5, 0, 3, 1.5, '#1b1040'], ...[0, 1, 2, 3].map((i) => [-1.4 + i * 0.75, 0.15, 0.38, 1.2, '#ffc46c']), [-1.5, 1.5, 3, 0.15, '#dfe6ff'],
];
