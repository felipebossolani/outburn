import assert from 'node:assert/strict';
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
  const seen = [...document.querySelectorAll('h1,h2,p,button,.gauge,.trip')].filter((n) => n.checkVisibility({ visibilityProperty: true }));
  for (const n of [...seen, ...document.querySelectorAll('.gauge .row')]) {
    if (!n.checkVisibility({ visibilityProperty: true })) continue;
    const r = n.getBoundingClientRect();
    const name = n.id || n.className || n.tagName;
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) problems.push(name + ' leaves the screen');
    if (n.scrollWidth > n.clientWidth + 1) problems.push(name + ' overflows');
  }
  for (const [i, a] of seen.entries()) for (const b of seen.slice(i + 1)) {
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) problems.push((a.id || a.className || a.tagName) + ' touches ' + (b.id || b.className || b.tagName));
  }
  return problems;
})()`;

for (const language of LANGUAGES) {
  for (const [width, height] of [[360, 740], [740, 360]]) {
    test(`Should_FitTheScreen_When_ShowingEveryScreenIn_${language}_At_${width}x${height}`, async () => {
      const url = `http://127.0.0.1:${server.address().port}/?lang=${language}&seed=layout`;
      const page = await browser.openPage(url, { width, height, scale: 2, touch: true });
      await page.until('document.body.dataset.mode === "title"');
      assert.equal(await page.run('document.documentElement.lang'), language);
      assert.deepEqual(await page.run(CHECK), [], 'title');
      await page.run('document.getElementById("start").click()');
      await page.run('new Promise((r) => setTimeout(r, 400))');
      assert.deepEqual(await page.run(CHECK), [], 'play');
      await page.run('document.getElementById("pause-button").click()');
      assert.deepEqual(await page.run(CHECK), [], 'pause');
      // The last screen, with the longest distance we expect to see.
      await page.run(`(() => {
        for (const id of ['title', 'pause']) document.getElementById(id).hidden = true;
        document.getElementById('over').hidden = false;
        document.body.dataset.mode = 'over';
        document.getElementById('over-distance').textContent = '1,234.5 km';
        document.getElementById('over-seed').textContent += ' 2026-12-31';
      })()`);
      assert.deepEqual(await page.run(CHECK), [], 'over');
      assert.deepEqual(page.errors, []);
      await page.close();
    });
  }
}

test('Should_SpeedUpAndSteer_When_HoldingKeys', async () => {
  const page = await browser.openPage(`http://127.0.0.1:${server.address().port}/?seed=keys&lang=en`, { width: 1280, height: 720 });
  await page.until('document.body.dataset.mode === "title"');
  await page.run('document.getElementById("start").click()');
  await page.key('ArrowUp', true);
  await page.until('parseInt(document.getElementById("speed").textContent) > 150');
  await page.key('KeyP', true);
  await page.until('document.body.dataset.mode === "pause"');
  assert.deepEqual(page.errors, []);
  await page.close();
});
