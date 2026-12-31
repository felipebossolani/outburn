// All sound is synthesised here: an original night tune that gains layers as the sun gets
// closer, plus engine, wind, tyres and effects. Every call takes a time, so the same code also
// renders the soundtrack of the launch video offline.

const BEAT = 60 / 112;
const STEP = BEAT / 4; // sixteenth notes
const BARS = 16;
const note = (n) => 440 * 2 ** ((n - 69) / 12);

// One chord per bar: root and the notes above it, as MIDI numbers. Home is E minor.
const E = [40, [52, 59, 62, 67]];
const C = [36, [55, 59, 64, 67]];
const A = [33, [52, 57, 60, 67]];
const B = [35, [54, 57, 62, 66]];
const G = [43, [55, 59, 62, 69]];
const D = [38, [54, 57, 62, 64]];
const CHORDS = [E, E, C, C, A, A, B, B, E, G, C, D, A, C, B, B];
const ARP = [0, 2, 1, 3, 2, 0, 3, 1, 0, 3, 2, 1, 3, 2, 1, 2];
const BASS = [0, null, 0, 12, null, 0, null, 12, 0, null, 0, 12, null, 7, 10, 12];
// Lead phrases: [bar, step, length in steps, note].
const LEAD = [
  [0, 0, 6, 71], [0, 6, 4, 74], [0, 10, 6, 76], [1, 4, 8, 71], [2, 0, 6, 72], [2, 6, 4, 71], [2, 10, 6, 67], [3, 4, 10, 64],
  [4, 0, 6, 69], [4, 6, 4, 72], [4, 10, 6, 76], [5, 4, 8, 74], [6, 0, 8, 71], [6, 8, 8, 69], [7, 0, 12, 66],
  [8, 0, 4, 76], [8, 4, 4, 79], [8, 8, 8, 78], [9, 0, 6, 74], [9, 6, 10, 71], [10, 0, 4, 72], [10, 4, 4, 76], [10, 8, 8, 79], [11, 0, 12, 78],
  [12, 0, 6, 76], [12, 6, 4, 72], [12, 10, 6, 69], [13, 0, 12, 67], [14, 0, 8, 66], [14, 8, 8, 69], [15, 0, 14, 71],
];

export function createSound(ctx, output) {
  const master = ctx.createGain();
  const muffle = ctx.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 16000;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 6;
  master.connect(muffle).connect(limit).connect(output);
  const bus = (level) => { const g = ctx.createGain(); g.gain.value = level; g.connect(master); return g; };
  const music = bus(0.55);
  const effects = bus(0.8);

  // Echo for the arpeggio and the lead.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = STEP * 3;
  const back = ctx.createGain();
  back.gain.value = 0.36;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  echo.connect(back).connect(echo);
  echo.connect(wet).connect(music);

  const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i += 1) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    data[i] = seed / 2 ** 31;
  }

  function tone(t, { type = 'sawtooth', from, to = from, length, level, attack = 0.005, cutoff = 8000, target = effects, send = false, detune = 0 }) {
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(from, t);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + length);
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + Math.max(length, attack + 0.01));
    o.connect(f).connect(g).connect(target);
    if (send) g.connect(echo);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  function noise(t, { length, level, from, to = from, q = 1, type = 'bandpass', attack = 0.003, target = effects }) {
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = hiss;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + length);
    s.connect(f).connect(g).connect(target);
    s.start(t);
    s.stop(t + length + 0.05);
  }

  // Sounds that never stop, only change.
  function drone(type, frequency, cutoff) {
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = frequency;
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.value = 0;
    o.connect(f).connect(g).connect(effects);
    o.start();
    return { o, f, g };
  }
  function wash(type, frequency, q) {
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = hiss;
    s.loop = true;
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(effects);
    s.start();
    return { f, g };
  }
  const motor = drone('sawtooth', 50, 400);
  const motorLow = drone('square', 25, 200);
  const wind = wash('bandpass', 700, 0.6);
  const tyres = wash('bandpass', 2300, 5);
  const dirt = wash('lowpass', 300, 1);

  let step = 0;
  let nextStep = null;
  let nextBeat = 0;
  let old = null;

  function playStep(t, lead, silent) {
    const bar = Math.floor(step / 16) % BARS;
    const at = step % 16;
    const [root, chord] = CHORDS[bar];
    const danger = 1 - lead;
    if (silent) return;
    if (at === 0) {
      for (const n of chord) for (const detune of [-7, 7]) tone(t, { from: note(n), length: BEAT * 4.4, level: 0.034, attack: 0.5, cutoff: 500 + danger * 1900, target: music, detune });
    }
    if (BASS[at] !== null && (danger > 0.12 || at % 8 === 0)) {
      tone(t, { type: 'sawtooth', from: note(root + BASS[at]), length: STEP * 1.7, level: 0.17, cutoff: 260 + danger * 700, target: music });
    }
    if (danger > 0.22 && at % 4 === 2) noise(t, { length: 0.05, level: 0.09, from: 9000, type: 'highpass', target: music });
    if (danger > 0.3 && at % 4 === 0) {
      tone(t, { type: 'sine', from: 130, to: 42, length: 0.2, level: 0.5, target: music });
    }
    if (danger > 0.42) {
      tone(t, { type: 'square', from: note(chord[ARP[at]] + 12), length: STEP * 0.9, level: 0.035 + danger * 0.02, cutoff: 1400 + danger * 2600, target: music, send: true });
    }
    if (danger > 0.55 && at % 8 === 4) {
      noise(t, { length: 0.16, level: 0.26, from: 1900, q: 0.6, target: music });
      tone(t, { type: 'triangle', from: 210, to: 150, length: 0.1, level: 0.2, target: music });
    }
    if (danger > 0.66) {
      for (const [b, s, long, n] of LEAD) {
        if (b === bar && s === at) for (const detune of [-5, 5]) tone(t, { from: note(n), length: STEP * long * 1.05, level: 0.055, attack: 0.02, cutoff: 3400, target: music, send: true, detune });
      }
    }
    if (danger > 0.8 && at % 2 === 1) noise(t, { length: 0.03, level: 0.06, from: 10500, type: 'highpass', target: music });
  }

  const cues = {
    bags: (t) => { [0, 4, 9].forEach((n, i) => tone(t + i * 0.06, { type: 'triangle', from: note(74 + n), length: 0.18, level: 0.24, send: true })); },
    nears: (t) => { noise(t, { length: 0.3, level: 0.4, from: 2600, to: 500, q: 1.4 }); tone(t, { type: 'sine', from: 1300, to: 1900, length: 0.12, level: 0.1 }); },
    bumps: (t) => { noise(t, { length: 0.3, level: 0.8, from: 900, to: 160, q: 0.7 }); tone(t, { type: 'square', from: 120, to: 45, length: 0.25, level: 0.3, cutoff: 700 }); },
    tumbles: (t) => { for (let i = 0; i < 4; i += 1) { noise(t + i * 0.28, { length: 0.24, level: 0.7 - i * 0.14, from: 700 - i * 90, to: 120, q: 0.7 }); tone(t + i * 0.28, { type: 'triangle', from: 170 - i * 20, to: 50, length: 0.2, level: 0.3 }); } },
    turbos: (t) => { noise(t, { length: 1.5, level: 0.5, from: 400, to: 5200, q: 0.9, attack: 0.1 }); tone(t, { from: 90, to: 420, length: 1.1, level: 0.17, cutoff: 1700, attack: 0.05 }); },
    garlics: (t) => { [0, -1, -5].forEach((n, i) => tone(t + i * 0.11, { type: 'square', from: note(58 + n), to: note(55 + n), length: 0.16, level: 0.13, cutoff: 1100 })); },
  };

  function burn(t) {
    noise(t, { length: 2.2, level: 0.35, from: 6500, to: 1500, q: 0.5, attack: 0.25 });
    [76, 71, 67, 64, 59, 52].forEach((n, i) => tone(t + 0.25 + i * 0.17, { type: 'triangle', from: note(n), length: 0.9, level: 0.16, send: true }));
    tone(t + 1.5, { type: 'sine', from: note(40), length: 2.2, level: 0.3 });
  }
  function arrive(t) {
    [52, 59, 64, 67, 71, 76, 79].forEach((n, i) => tone(t + i * 0.14, { type: 'triangle', from: note(n), length: 1.8, level: 0.15, send: true }));
  }

  /** Follows one frame of the simulation; music is scheduled up to `ahead` seconds early. */
  function update(view, t, ahead = 0.12) {
    const lead = view.lead / view.leadFull;
    const ratio = view.speed / view.topSpeed;
    const driving = view.phase === 0;
    const ease = (param, value, time = 0.06) => param.setTargetAtTime(value, t, time);
    // Five made-up gears give the engine its rise and fall.
    const gear = Math.min(4, Math.floor(ratio * 5));
    const revs = 0.45 + (ratio * 5 - gear) * 0.45 + gear * 0.06;
    ease(motor.o.frequency, 52 + revs * 88);
    ease(motorLow.o.frequency, 26 + revs * 44);
    ease(motor.f.frequency, 320 + revs * 700 + (view.turbo > 0 ? 900 : 0));
    ease(motor.g.gain, driving ? 0.075 : ratio * 0.05);
    ease(motorLow.g.gain, driving ? 0.085 : ratio * 0.05);
    ease(wind.g.gain, Math.max(0, ratio - 0.3) ** 2 * 0.34);
    ease(wind.f.frequency, 500 + ratio * 900);
    const strain = Math.abs(view.push) / Math.max(1, view.reach);
    ease(tyres.g.gain, driving && !view.offRoad && view.speed > 25000 ? Math.min(0.2, Math.max(0, strain - 0.72) * 0.5) : 0);
    ease(dirt.g.gain, view.offRoad ? ratio * 0.9 : 0);
    ease(muffle.frequency, view.tunnel ? 1100 : 16000, 0.12);

    if (old) {
      for (const [key, play] of Object.entries(cues)) if (view[key] > old[key]) play(t);
      if (view.phase === 1 && old.phase === 0) burn(t);
      if (view.phase === 3 && old.phase === 0) arrive(t);
    }
    old = view;

    nextStep ??= t + 0.05;
    // Coming back from a pause, skip what was missed.
    if (nextStep < t - 0.3) nextStep = t;
    while (nextStep < t + ahead) {
      playStep(nextStep, lead, !driving);
      step += 1;
      nextStep += STEP;
    }
    if (driving && lead < 0.25 && t >= nextBeat) {
      const rate = 0.42 + lead * 1.8;
      for (const [late, level] of [[0, 0.75], [0.17, 0.5]]) tone(t + late, { type: 'sine', from: 72, to: 38, length: 0.16, level });
      nextBeat = t + rate;
    }
  }

  return {
    update,
    volume(value, t) { master.gain.setTargetAtTime(value ** 1.6, t, 0.03); },
    restart() { old = null; step = 0; nextStep = null; nextBeat = 0; },
  };
}
