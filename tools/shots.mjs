// Renders chosen moments of a bot run into shots/ (ignored by git), at desktop and phone sizes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const out = new URL('../shots/', import.meta.url);
mkdirSync(out, { recursive: true });
const server = await serve();
const browser = await openBrowser();
const base = `http://127.0.0.1:${server.address().port}/`;

// Drives without drawing until `test` holds for the current view, then paints that instant.
const reach = (test, ticks = 40000) => `(() => {
  for (let i = 0; i < ${ticks}; i += 1) { if ((${test})(outburn.view(), outburn.engine)) break; outburn.step(); }
  for (let i = 0; i < 12; i += 1) { outburn.step(); outburn.draw(); }
})()`;
const MOMENTS = [
  ['traffic', 'v => v.ticks > 500'],
  ['turbo', 'v => v.turbo > 60 && v.turbo < 100'],
  ['sign', 'v => v.toLock < 60 && v.toLock > 0'],
  ['fork', 'v => v.toLock < 14 && v.toLock > 0'],
  ['stage', 'v => v.depth === 1 && v.toLock > 200'],
  ['tunnel', 'v => v.tunnel === 1'],
  ['burn', 'v => v.phase === 1 && v.burn > 34'],
];

await Promise.all([['wide', { width: 1280, height: 720 }], ['tall', { width: 390, height: 844, scale: 2, touch: true }]].map(async ([name, size]) => {
  const page = await browser.openPage(`${base}?seed=shots&lang=${name === 'wide' ? 'en' : 'pt-BR'}`, size);
  const shoot = async (label) => writeFileSync(new URL(`${name}-${label}.png`, out), await page.screenshot());
  await page.until('window.outburn && document.body.dataset.mode === "title"');
  await new Promise((r) => { setTimeout(r, 1500); });
  await shoot('title');
  for (const id of ['open-map', 'open-about']) {
    await page.run(`document.getElementById("${id}").click()`);
    await shoot(id);
    await page.key('Escape', true);
  }
  await page.run('outburn.freeze(); outburn.play(); outburn.setPilot(0)');
  for (const [label, test] of MOMENTS) {
    await page.run(reach(test));
    await shoot(label);
  }
  await page.run('for (let i = 0; i < 400 && document.body.dataset.mode === "play"; i += 1) outburn.step(); outburn.draw()');
  await shoot('over');
  writeFileSync(new URL(`${name}-picture.png`, out), Buffer.from((await page.run('outburn.picture()')).split(',')[1], 'base64'));
  // Night Drive, all the way to an ending.
  await page.run(`outburn.play(true); outburn.setPilot(0 | 128 | ${name === 'wide' ? 5 : 10} << 8)`);
  await page.run('for (let i = 0; i < 40000 && document.body.dataset.mode === "play"; i += 1) outburn.step(); outburn.draw()');
  await shoot('ending');
  if (page.errors.length) console.log(name, page.errors.slice(0, 2));
  await page.close();
}));
await browser.close();
server.close();
