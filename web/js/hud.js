// The few words and bars on top of the road.
import { CHARGE, PHASE } from './engine.js';
import { LANDSCAPES } from './landscapes.js';

const $ = (id) => document.getElementById(id);
const SIGN_FROM = 118; // segments before the fork locks

export function createHud(copy) {
  let place = -1;
  let toastEnd = 0;
  let nears = 0;
  let words = copy;

  const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const placeName = (n) => words().text(`place.${LANDSCAPES[n].key}`);

  function toast(text, ticks, ms = 2200) {
    set($('toast'), text);
    $('toast').hidden = false;
    toastEnd = ticks + ms * 0.06;
  }

  return {
    reset() { place = -1; nears = 0; toastEnd = 0; $('toast').hidden = true; $('fork').hidden = true; },
    update(view) {
      const c = words();
      const lead = view.lead / view.leadFull;
      set($('distance'), c.text('unit.km', { value: c.number(view.score / 1000, 1) }));
      set($('speed'), c.text('unit.kmh', { value: c.number(view.speed * 0.0036) }));
      set($('lead'), c.text('unit.m', { value: c.number(view.lead / 1000) }));
      $('lead-fill').style.transform = `scaleX(${lead.toFixed(3)})`;
      $('lead-bar').setAttribute('aria-valuenow', String(Math.round(lead * 100)));
      // White words vanish on a white sky.
      $('hud').classList.toggle('dawn', lead < 0.22 && !view.tunnel);
      const charges = Math.floor(view.blood / CHARGE);
      for (const [i, cell] of [...$('tank').children].entries()) {
        const fill = Math.min(1, Math.max(0, (view.blood - i * CHARGE) / CHARGE));
        cell.firstElementChild.style.transform = `scaleY(${fill})`;
        cell.classList.toggle('full', fill === 1);
      }
      $('tank').setAttribute('aria-valuenow', String(charges));
      $('turbo').classList.toggle('ready', charges > 0);
      set($('turbo-count'), c.number(charges));

      const forking = view.phase === PHASE.driving && view.toLock > 0 && view.toLock < SIGN_FROM;
      $('fork').hidden = !forking;
      if (forking) {
        for (const [side, id, landscape] of [[-1, 'left', view.leftLandscape], [1, 'right', view.rightLandscape]]) {
          const risky = side === view.riskySide;
          set($(`fork-${id}-name`), placeName(landscape));
          set($(`fork-${id}-kind`), c.text(risky ? 'fork.risky' : 'fork.safe'));
          $(`fork-${id}`).classList.toggle('risky', risky);
        }
      }
      if (view.landscape !== place) {
        place = view.landscape;
        toast(placeName(place), view.ticks);
      }
      if (view.nears > nears) toast(c.text('hud.near'), view.ticks, 700);
      nears = view.nears;
      if (view.ticks > toastEnd || forking || view.phase !== PHASE.driving) $('toast').hidden = true;
    },
  };
}
