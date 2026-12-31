// Films the last seconds of a real bot run, frame by frame, in headless Chrome.
//   node tools/video.mjs [en pt-BR es]   writes docs/media/outburn-<language>.mp4 and outburn.gif
// The simulation is deterministic, so every language shows the very same run. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const RUN = { seed: 'video-773', bot: 2, start: 8637 };
const FPS = 60;
const CAPTION = 150; // frames that show the one-line pitch
const END_CARD = 150;
const WARM_UP = 90; // frames drawn before each part, so the camera has settled
const PARTS = 3; // browsers working side by side, each on its own stretch of the film
const LINK = 'felipebossolani.github.io/outburn';

const languages = process.argv.length > 2 ? process.argv.slice(2) : ['en', 'pt-BR', 'es'];
const media = fileURLToPath(new URL('../docs/media/', import.meta.url));
mkdirSync(media, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'outburn-video-'));
const server = await serve();
const url = (language) => `http://127.0.0.1:${server.address().port}/?seed=${RUN.seed}&lang=${language}`;
const ready = 'window.outburn && document.body.dataset.mode === "title"';
const begin = `outburn.freeze(); outburn.play(); outburn.setPilot(${RUN.bot}); for (let i = 0; i < ${RUN.start}; i += 1) outburn.step();`;

/** Plays the film without drawing it, to learn its length and to render its sound offline. */
async function soundtrack() {
  const browser = await openBrowser();
  const page = await browser.openPage(url('en'), { width: 640, height: 360 });
  await page.until(ready);
  const { frames, wav } = await page.run(`(async () => {
    ${begin}
    const views = [];
    while (outburn.view().phase < 2) { outburn.step(); views.push(outburn.view()); }
    const { createSound } = await import('./js/audio.js');
    const rate = 48000;
    const audio = new OfflineAudioContext(2, Math.ceil((views.length + ${END_CARD}) / ${FPS} * rate), rate);
    const sound = createSound(audio, audio.destination);
    sound.volume(0.9, 0);
    views.forEach((view, i) => sound.update(view, i / ${FPS}));
    const buffer = await audio.startRendering();
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    const pcm = new Int16Array(left.length * 2);
    for (let i = 0; i < left.length; i += 1) {
      pcm[i * 2] = Math.max(-1, Math.min(1, left[i])) * 32767;
      pcm[i * 2 + 1] = Math.max(-1, Math.min(1, right[i])) * 32767;
    }
    const url = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(new Blob([pcm])); });
    return { frames: views.length, wav: url.split(',')[1] };
  })()`);
  await browser.close();
  writeFileSync(join(work, 'sound.pcm'), Buffer.from(wav, 'base64'));
  return frames;
}

/** Photographs frames [from, to) of the film. */
async function film(language, frames, from, to) {
  const words = JSON.parse(readFileSync(new URL(`../i18n/${language}.json`, import.meta.url)));
  const browser = await openBrowser();
  const page = await browser.openPage(url(language), { width: 1920, height: 1080 });
  await page.until(ready);
  await page.run(`(() => {
    ${begin}
    const style = document.createElement('style');
    style.textContent = \`
      #pause-button, #toast, #over { display: none !important; }
      #hud { zoom: 1.6; }
      .film { position: fixed; left: 0; right: 0; text-align: center; font-size: 54px; line-height: 1.25; text-wrap: balance; padding: 0 200px; color: #fff; }
      #pitch { top: 330px; }
      #end { inset: 0; padding: 400px 0 0; color: #2a1450; background: linear-gradient(#fff6dc00 25%, #fff6dcd0 60%); text-shadow: 0 0 14px #fff6dc; }
      #end b { display: block; font-size: 190px; line-height: 1.1; color: #8c2c68; }\`;
    document.head.append(style);
    document.body.insertAdjacentHTML('beforeend', '<div class="film" id="pitch"></div><div class="film" id="end" hidden><span></span><b></b><span></span></div>');
    document.getElementById('pitch').textContent = ${JSON.stringify(words['title.tagline'])};
    window.filmFrame = 0;
    window.filmTo = (frame, warm) => {
      while (filmFrame <= frame) {
        if (filmFrame < ${frames}) { outburn.step(); if (filmFrame >= warm) outburn.draw(); }
        filmFrame += 1;
      }
      document.getElementById('hud').hidden = frame >= ${frames};
      const pitch = document.getElementById('pitch');
      pitch.hidden = frame >= ${CAPTION};
      pitch.style.opacity = Math.min(1, (${CAPTION} - frame) / 15);
      const end = document.getElementById('end');
      end.hidden = frame < ${frames};
      end.style.opacity = Math.min(1, (frame - ${frames}) / 15);
      if (!end.hidden && !end.children[0].textContent) {
        end.children[0].textContent = document.getElementById('over-heading').textContent;
        end.children[1].textContent = document.getElementById('over-distance').textContent;
        end.children[2].textContent = '${LINK}';
      }
      return new Promise((done) => { requestAnimationFrame(() => done()); });
    };
  })()`);
  for (let frame = from; frame < to; frame += 1) {
    await page.run(`filmTo(${frame}, ${from - WARM_UP})`);
    const { data } = await page.call('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
    writeFileSync(join(work, `${language}-${String(frame).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
  }
  if (page.errors.length) throw new Error(page.errors[0]);
  await browser.close();
}

const frames = await soundtrack();
const total = frames + END_CARD;
await Promise.all(languages.flatMap((language) => Array.from({ length: PARTS }, (_, i) => (
  film(language, frames, Math.floor(total * i / PARTS), Math.floor(total * (i + 1) / PARTS))))));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
for (const language of languages) {
  ffmpeg('-framerate', String(FPS), '-i', join(work, `${language}-%05d.jpg`), '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', join(work, 'sound.pcm'),
    '-af', 'loudnorm=I=-15:TP=-1.5,aresample=48000', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
    '-shortest', '-movflags', '+faststart', `${media}outburn-${language}.mp4`);
}
if (languages.includes('en')) {
  ffmpeg('-ss', '7', '-t', '9', '-i', `${media}outburn-en.mp4`,
    '-vf', 'fps=12,scale=480:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none', `${media}outburn.gif`);
}
console.log(`${(total / FPS).toFixed(1)} s, ${languages.length} videos in ${media}`);
rmSync(work, { recursive: true });
server.close();
