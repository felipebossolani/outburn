// Films real bot runs, frame by frame, in headless Chrome.
//   node tools/video.mjs [en pt-BR es]                writes docs/media/outburn-<language>.mp4 and outburn.gif
//   node tools/video.mjs --highlights [en pt-BR es]   writes docs/media/outburn-highlights-<language>.mp4
// The simulation is deterministic, so every language shows the very same run. Needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser.mjs';
import { serve } from './serve.mjs';

const BARS = 257; // two bars of the music in frames, so the cuts fall on the beat
// A clip is a stretch of one run, from tick `start`. Without `frames` it lasts until the car burns out.
const FILMS = {
  run: [{ seed: 'video-773', bot: 2, start: 8637 }],
  highlights: [
    { seed: 'reel-263', bot: 2, start: 2520, frames: BARS }, // vineyard, deep night: three near misses
    { seed: 'reel-203', bot: 2, start: 6930, frames: BARS }, // swamp and tunnel, violet
    { seed: 'reel-204', bot: 0, start: 7605, frames: BARS }, // cemetery, pink: two turbos
    { seed: 'reel-371', bot: 106368, start: 9750, frames: BARS }, // city: a fork at full speed
    { seed: 'reel-342', bot: 2, start: 7065, frames: BARS }, // forest, orange
    { seed: 'reel-43', bot: 2, start: 5195, frames: BARS }, // salt flats: a near miss, a turbo and a tumble
    { seed: 'reel-448', bot: 2, start: 9405, frames: BARS }, // desert, almost white
    { seed: 'reel-110', bot: 255616, start: 12120 }, // city: caught at full speed
  ],
};
const FPS = 60;
const CAPTION = 150; // frames that show the one-line pitch
const END_CARD = 150;
const WARM_UP = 90; // frames drawn before each part, so the camera has settled
const PART = 400; // longest stretch, in frames, that one browser films
const BROWSERS = 8; // browsers working side by side
const LINK = 'felipebossolani.github.io/outburn';

const words = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const name = process.argv.includes('--highlights') ? 'highlights' : 'run';
const clips = FILMS[name];
const languages = words.length ? words : ['en', 'pt-BR', 'es'];
const fileOf = (language) => `${media}outburn-${name === 'run' ? '' : `${name}-`}${language}.mp4`;
const media = fileURLToPath(new URL('../docs/media/', import.meta.url));
mkdirSync(media, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'outburn-video-'));
const server = await serve();
const url = (language, seed) => `http://127.0.0.1:${server.address().port}/?seed=${seed}&lang=${language}`;
const ready = 'window.outburn && document.body.dataset.mode === "title"';

/** Plays the film without drawing it, to learn its length and to render its sound offline. */
async function soundtrack() {
  const browser = await openBrowser();
  const page = await browser.openPage(url('en', clips[0].seed), { width: 640, height: 360 });
  await page.until(ready);
  const { lengths, wav } = await page.run(`(async () => {
    outburn.freeze();
    const { seedNumber } = await import('./js/engine.js');
    const { engine } = outburn;
    const views = [], lengths = [];
    // Counters go on across a cut, so that a cut never sounds like a crash or a blood bag.
    const counters = ['bags', 'nears', 'bumps', 'tumbles', 'turbos', 'garlics'];
    for (const clip of ${JSON.stringify(clips)}) {
      engine.start(seedNumber(clip.seed));
      const tick = () => { engine.tick(engine.bot(clip.bot)); return engine.view(); };
      let view = engine.view();
      for (let i = 0; i < clip.start; i += 1) view = tick();
      const last = views.at(-1) ?? view;
      const shift = counters.map((key) => last[key] - view[key]);
      const first = views.length;
      while (clip.frames ? views.length - first < clip.frames : view.phase < 2) {
        view = tick();
        const heard = { ...view };
        counters.forEach((key, i) => { heard[key] += shift[i]; });
        views.push(heard);
      }
      lengths.push(views.length - first);
    }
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
    return { lengths, wav: url.split(',')[1] };
  })()`);
  await browser.close();
  writeFileSync(join(work, 'sound.pcm'), Buffer.from(wav, 'base64'));
  return lengths;
}

/** Photographs frames [from, to) of a clip that starts at frame `at` of the film; the last clip also holds the end card. */
async function film(language, { clip, at, frames, from, to }) {
  const copy = JSON.parse(readFileSync(new URL(`../i18n/${language}.json`, import.meta.url)));
  const browser = await openBrowser();
  const page = await browser.openPage(url(language, clip.seed), { width: 1920, height: 1080 });
  await page.until(ready);
  await page.run(`(() => {
    outburn.freeze(); outburn.play(); outburn.setPilot(${clip.bot});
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
    document.getElementById('pitch').textContent = ${JSON.stringify(copy['title.tagline'])};
    window.filmFrame = ${-clip.start};
    window.filmTo = (frame) => {
      while (filmFrame <= frame) {
        if (filmFrame < ${frames}) { outburn.step(); if (filmFrame >= ${from - WARM_UP}) outburn.draw(); }
        filmFrame += 1;
      }
      document.getElementById('hud').hidden = frame >= ${frames};
      const pitch = document.getElementById('pitch');
      pitch.hidden = ${at} + frame >= ${CAPTION};
      pitch.style.opacity = Math.min(1, (${CAPTION} - ${at} - frame) / 15);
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
    await page.run(`filmTo(${frame})`);
    const { data } = await page.call('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
    writeFileSync(join(work, `${language}-${String(at + frame).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64'));
  }
  if (page.errors.length) throw new Error(page.errors[0]);
  await browser.close();
}

const lengths = await soundtrack();
const total = lengths.reduce((sum, frames) => sum + frames, END_CARD);
const jobs = languages.flatMap((language) => clips.flatMap((clip, n) => {
  const at = lengths.slice(0, n).reduce((sum, frames) => sum + frames, 0);
  const length = lengths[n] + (n === clips.length - 1 ? END_CARD : 0);
  const parts = Math.ceil(length / PART);
  return Array.from({ length: parts }, (_, i) => [language, {
    clip, at, frames: lengths[n], from: Math.floor(length * i / parts), to: Math.floor(length * (i + 1) / parts),
  }]);
}));
await Promise.all(Array.from({ length: BROWSERS }, async () => {
  while (jobs.length) await film(...jobs.shift());
}));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
for (const language of languages) {
  ffmpeg('-framerate', String(FPS), '-i', join(work, `${language}-%05d.jpg`), '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', join(work, 'sound.pcm'),
    '-af', 'loudnorm=I=-15:TP=-1.5,aresample=48000', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
    '-shortest', '-movflags', '+faststart', fileOf(language));
}
if (name === 'run' && languages.includes('en')) {
  ffmpeg('-ss', '7', '-t', '9', '-i', `${media}outburn-en.mp4`,
    '-vf', 'fps=12,scale=480:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none', `${media}outburn.gif`);
}
console.log(`${(total / FPS).toFixed(1)} s, ${languages.length} videos in ${media}`);
rmSync(work, { recursive: true });
server.close();
