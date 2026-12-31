// Keyboard and touch become the input bits of the simulation.
import { INPUT } from './engine.js';

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake',
};

export function createInput(surface) {
  const held = new Set();
  const touches = new Map();
  let touched = false;

  addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || event.metaKey || event.ctrlKey) return;
    held.add(event.code);
    touched = false;
    if (event.target.tagName !== 'BUTTON') event.preventDefault();
  });
  addEventListener('keyup', (event) => held.delete(event.code));

  const side = (event) => (event.clientX < innerWidth / 2 ? 'left' : 'right');
  surface.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    touched = true;
    touches.set(event.pointerId, side(event));
  });
  surface.addEventListener('pointermove', (event) => {
    if (touches.has(event.pointerId)) touches.set(event.pointerId, side(event));
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => touches.delete(event.pointerId));
  }
  surface.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    release() { held.clear(); touches.clear(); },
    useTouch(on) { touched = on; },
    bits() {
      const actions = new Set([...held].map((code) => KEYS[code]));
      const sides = new Set(touches.values());
      // Both thumbs down is the brake; one thumb steers.
      if (sides.size === 2) actions.add('brake');
      else for (const s of sides) actions.add(s);
      if (touched && !actions.has('brake')) actions.add('gas');
      let bits = 0;
      for (const action of actions) bits |= INPUT[action];
      return bits;
    },
  };
}
