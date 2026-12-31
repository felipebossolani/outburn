// Paints web/card.png, the signed picture shown when the link is posted. Run it after tools/build.mjs.
import { writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const server = await serve();
const browser = await openBrowser();
const page = await browser.openPage(`http://127.0.0.1:${server.address().port}/?seed=card&lang=en`, { width: 1200, height: 675 });
await page.until('window.outburn && document.body.dataset.mode === "title"');
const data = await page.run(`(async () => {
  const { drawPicture } = await import('./js/share.js');
  outburn.freeze(); outburn.play(true); outburn.setPilot(0);
  while (outburn.view().ticks < 4000 && !(outburn.view().landscape === 1 && outburn.view().turbo > 80)) outburn.step();
  const moment = outburn.snapshot();
  Object.assign(moment.now, { lead: 0.3, leadMetres: 225 });
  return drawPicture(moment, { title: '', distance: 'Outburn', caption: document.querySelector('meta[property="og:title"]').content.split(': ')[1], handle: '@felipebossolani' }).toDataURL('image/png');
})()`);
writeFileSync(new URL('../web/card.png', import.meta.url), Buffer.from(data.split(',')[1], 'base64'));
await browser.close();
server.close();
