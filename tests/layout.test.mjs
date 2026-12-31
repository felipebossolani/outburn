import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { openBrowser } from '../tools/browser.mjs';
import { serve } from '../tools/serve.mjs';
import { LANGUAGES } from '../web/js/i18n.js';

let server;
let browser;
before(async () => { server = await serve(); browser = await openBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

// Every visible text must fit its own box, the viewport, and stay clear of its neighbours.
const CHECK = `(() => {
  const problems = [];
  const seen = [...document.querySelectorAll('h1,h2,p,li,button,a,.gauge,.trip,#fork > div')].filter((n) => n.checkVisibility({ visibilityProperty: true }));
  for (const n of [...seen, ...document.querySelectorAll('.gauge .row')]) {
    if (!n.checkVisibility({ visibilityProperty: true })) continue;
    const r = n.getBoundingClientRect();
    const name = n.id || n.className || n.tagName;
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) problems.push(name + ' leaves the screen');
    if (n.scrollWidth > n.clientWidth + 1) problems.push(name + ' overflows');
  }
  for (const [i, a] of seen.entries()) for (const b of seen.slice(i + 1)) {
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) if (!a.contains(b) && !b.contains(a)) problems.push((a.id || a.className || a.tagName) + ' touches ' + (b.id || b.className || b.tagName));
  }
  return problems;
})()`;

const start = async (language, size, seed = 'layout') => {
  const page = await browser.openPage(`http://127.0.0.1:${server.address().port}/?lang=${language}&seed=${seed}`, size);
  await page.until('document.body.dataset.mode === "title"');
  return page;
};
const PHONE = { width: 360, height: 740, scale: 2, touch: true };
const click = (page, id) => page.run(`document.getElementById("${id}").click()`);

for (const language of LANGUAGES) {
  for (const [width, height] of [[360, 740], [740, 360]]) {
    test(`Should_FitTheScreen_When_ShowingEveryScreenIn_${language}_At_${width}x${height}`, async () => {
      const page = await start(language, { ...PHONE, width, height });
      const fits = async (name) => assert.deepEqual(await page.run(CHECK), [], name);
      assert.equal(await page.run('document.documentElement.lang'), language);
      await fits('title');
      for (const name of ['map', 'about']) {
        await click(page, `open-${name}`);
        await fits(name);
        await click(page, `close-${name}`);
      }
      const words = JSON.parse(readFileSync(new URL(`../i18n/${language}.json`, import.meta.url)));
      const starting = (prefix, suffix = '') => Object.keys(words).filter((k) => k.startsWith(prefix) && k.endsWith(suffix)).map((k) => words[k]);
      const put = (values) => page.run(`for (const [id, text] of Object.entries(${JSON.stringify(values)})) { const n = document.getElementById(id); n.hidden = false; n.textContent = text; }`);
      await page.run('outburn.freeze(); outburn.play()');
      await fits('play');
      for (const place of [...starting('place.'), words['hud.near']]) {
        await put({ toast: place });
        await fits(place);
      }
      await page.run('document.getElementById("toast").hidden = true; document.getElementById("fork").hidden = false');
      for (const place of starting('place.')) {
        await put({ 'fork-left-name': place, 'fork-right-name': place, 'fork-left-kind': words['fork.safe'], 'fork-right-kind': words['fork.risky'] });
        await fits(`fork ${place}`);
      }
      await click(page, 'pause-button');
      await fits('pause');
      // The last screen, with the longest distance and every story we may tell on it.
      await page.run('outburn.setPilot(8); while (document.body.dataset.mode !== "over") { if (document.body.dataset.mode === "pause") document.getElementById("resume").click(); outburn.step(); }');
      await fits('over');
      await put({ 'over-distance': words['unit.km'].replace('{value}', '1,234.5') });
      const titles = starting('ending.', '.title');
      for (const [i, text] of starting('ending.', '.text').entries()) {
        await put({ 'over-heading': titles[i], 'over-story': text, 'share-status': words['share.copied'] });
        await fits(titles[i]);
      }
      assert.deepEqual(page.errors, []);
      await page.close();
    });
  }
}

test('Should_SpeedUpAndPause_When_HoldingKeys', async () => {
  const page = await start('en', { width: 1280, height: 720 });
  await click(page, 'start-day');
  await page.key('ArrowUp', true);
  await page.until('parseInt(document.getElementById("speed").textContent) > 150');
  await page.key('KeyP', true);
  await page.until('document.body.dataset.mode === "pause"');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Should_ChangeEveryWordWithoutReload_When_SwitchingLanguageWhilePaused', async () => {
  const page = await start('en', PHONE);
  await click(page, 'start-day');
  await page.run('window.marker = 1; document.getElementById("pause-button").click()');
  const before = await page.run('outburn.engine.hash()');
  await page.run('document.querySelector("#pause [data-lang=es]").click()');
  await page.until('document.documentElement.lang === "es"');
  assert.equal(await page.run('document.querySelector("#pause h2").textContent'), 'En pausa');
  assert.equal(await page.run('document.title'), 'Outburn: escapa del amanecer');
  assert.equal(await page.run('window.marker'), 1);
  assert.equal(await page.run('outburn.engine.hash()'), before);
  await page.close();
});

test('Should_ShareTextLinkAndPicture_When_TheRunEnds', async () => {
  const page = await start('pt-BR', PHONE, 'a%20b');
  await page.run('outburn.freeze(); outburn.play(); outburn.setPilot(0); while (document.body.dataset.mode === "play") outburn.step()');
  const { text, url } = await page.run('outburn.share()');
  assert.match(text, /^Fugi do sol por [\d.,]+ km\. .*por @felipebossolani$/);
  assert.equal(url, 'https://felipebossolani.github.io/outburn/?seed=a+b&lang=pt-BR');
  const png = Buffer.from((await page.run('outburn.picture()')).split(',')[1], 'base64');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 675]);
  await page.close();
});

test('Should_RememberEndingsAndStages_When_NightDriveIsFinished', async () => {
  const page = await start('en', PHONE);
  await page.run('localStorage.clear(); outburn.freeze(); outburn.play(true); outburn.setPilot(128 | 15 << 8); while (document.body.dataset.mode === "play") outburn.step()');
  assert.equal(await page.run('document.getElementById("over-heading").textContent'), 'The ferry sails west');
  assert.deepEqual(await page.run('JSON.parse(localStorage.getItem("outburn.progress"))'), { stages: [0, 2, 5, 9, 14], endings: [4], best: 0 });
  await click(page, 'over-title');
  await click(page, 'open-map');
  assert.match(await page.run('document.getElementById("map-count").textContent'), /5 of 15 stages, 1 of 5/);
  await page.close();
});

test('Should_OpenCreditsSafely_When_LinksLeaveTheGame', async () => {
  const page = await start('en', PHONE);
  const links = await page.run(`[...document.querySelectorAll('a')].map((a) => [a.target, a.rel])`);
  assert.ok(links.length >= 6);
  for (const link of links) assert.deepEqual(link, ['_blank', 'noopener']);
  const small = await page.run(`[...document.querySelectorAll('#title a, #title button')].filter((n) => n.getBoundingClientRect().width < 44 || n.getBoundingClientRect().height < 44).length`);
  assert.equal(small, 0);
  await page.close();
});
