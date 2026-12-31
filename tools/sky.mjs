// Contact sheet of the sky: four landscapes at 100, 75, 50, 25 and 5% of the lead, into shots/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const lands = (process.argv[2] ?? '0,1,3,4').split(',').map(Number);
const out = new URL('../shots/', import.meta.url);
mkdirSync(out, { recursive: true });
const server = await serve();
const browser = await openBrowser();
const page = await browser.openPage(`http://127.0.0.1:${server.address().port}/?seed=sky2&lang=en`, { width: 960, height: 540 });
await page.until('window.outburn && document.body.dataset.mode === "title"');
const data = await page.run(`(() => {
  outburn.freeze(); outburn.play(); outburn.setPilot(0);
  for (let i = 0; i < 700; i += 1) outburn.step();
  const sheet = document.createElement('canvas');
  const c = sheet.getContext('2d');
  const screen = document.getElementById('screen');
  sheet.width = screen.width * 5; sheet.height = screen.height * ${lands.length};
  ${JSON.stringify(lands)}.forEach((land, row) => [1, 0.75, 0.5, 0.25, 0.05].forEach((lead, column) => {
    outburn.paint(lead, land);
    c.drawImage(screen, column * screen.width, row * screen.height);
  }));
  return sheet.toDataURL('image/png');
})()`);
writeFileSync(new URL('sky.png', out), Buffer.from(data.split(',')[1], 'base64'));
if (page.errors.length) console.log(page.errors);
await browser.close();
server.close();
