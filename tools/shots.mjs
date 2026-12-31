// Renders chosen moments of a bot run into shots/ (ignored by git), at desktop and phone sizes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const out = new URL('../shots/', import.meta.url);
mkdirSync(out, { recursive: true });
const server = await serve();
const browser = await openBrowser();
const base = `http://127.0.0.1:${server.address().port}/`;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

await Promise.all([['wide', { width: 1280, height: 720 }], ['tall', { width: 390, height: 844, scale: 3, touch: true }]].map(async ([name, size]) => {
  const page = await browser.openPage(`${base}?seed=shots&lang=${name === 'wide' ? 'en' : 'pt-BR'}`, size);
  await page.until('document.body.dataset.mode === "title"');
  await wait(2500);
  const shoot = async (label) => writeFileSync(new URL(`${name}-${label}.png`, out), await page.screenshot());
  await shoot('0-title');
  await page.run('document.getElementById("start").click()');
  await page.key('ArrowUp', true);
  for (const label of ['1-early', '2-mid', '3-later']) {
    await wait(3500);
    await shoot(label);
  }
  await page.key('ArrowUp', false);
  await page.key('ArrowDown', true);
  await page.until('Number(document.getElementById("lead-bar").getAttribute("aria-valuenow")) < 45', 60000);
  await shoot('4-half');
  await page.until('Number(document.getElementById("lead-bar").getAttribute("aria-valuenow")) < 14', 60000);
  await shoot('5-smoke');
  await page.until('Number(document.getElementById("lead-bar").getAttribute("aria-valuenow")) < 1', 60000);
  await wait(500);
  await shoot('6-burn');
  await page.until('document.body.dataset.mode === "over"', 60000);
  await wait(200);
  await shoot('7-over');
  if (page.errors.length) console.log(name, page.errors.slice(0, 2));
  await page.close();
}));
await browser.close();
server.close();
