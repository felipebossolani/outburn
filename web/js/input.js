// Keyboard and touch become the input bits of the simulation.
import { INPUT } from './engine.js';

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'turbo', ShiftLeft: 'turbo', ShiftRight: 'turbo',
};

export function createInput(surface, turboButton) {
  const held = new Set();
  const touches = new Map();
  let touched = false;
  let boost = false;

  addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || event.metaKey || event.ctrlKey || event.target.closest?.('button, a, input')) return;
    held.add(event.code);
    touched = false;
    event.preventDefault();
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
  turboButton.addEventListener('pointerdown', (event) => { boost = true; event.preventDefault(); });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => { touches.delete(event.pointerId); boost = false; });
  }
  surface.addEventListener('contextmenu', (event) => event.preventDefault());
  turboButton.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    release() { held.clear(); touches.clear(); boost = false; },
    useTouch(on) { touched = on; },
    bits() {
      const actions = new Set([...held].map((code) => KEYS[code]));
      const sides = new Set(touches.values());
      // Both thumbs down is the brake; one thumb steers.
      if (sides.size === 2) actions.add('brake');
      else for (const s of sides) actions.add(s);
      if (boost) actions.add('turbo');
      if (touched && !actions.has('brake')) actions.add('gas');
      let bits = 0;
      for (const action of actions) bits |= INPUT[action];
      return bits;
    },
  };
}
