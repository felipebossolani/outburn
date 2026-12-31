// Measures the frame rate of the attract mode in headless Chrome with the CPU slowed down.
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const slowdown = Number(process.argv[2] ?? 4);
const server = await serve();
const browser = await openBrowser();
const page = await browser.openPage(`http://127.0.0.1:${server.address().port}/?seed=perf`, { width: 390, height: 844, scale: 3, touch: true });
await page.until('document.body.dataset.mode === "title"');
await page.call('Emulation.setCPUThrottlingRate', { rate: slowdown });
const gaps = await page.run(`new Promise((done) => {
  const gaps = [];
  let last = performance.now();
  const loop = (now) => { gaps.push(now - last); last = now; if (gaps.length < 600) requestAnimationFrame(loop); else done(gaps.slice(30)); };
  requestAnimationFrame(loop);
})`);
gaps.sort((a, b) => a - b);
const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
console.log(`CPU ${slowdown}x slower, 390x844@3: ${(1000 / mean).toFixed(1)} fps mean, p95 frame ${gaps[Math.floor(gaps.length * 0.95)].toFixed(1)} ms`);
await page.close();
await browser.close();
server.close();
