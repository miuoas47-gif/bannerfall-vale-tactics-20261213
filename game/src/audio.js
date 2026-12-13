// Bannerfall Vale — synthesized sound. No audio files: every effect is a
// few WebAudio oscillators/noise bursts, created on first user gesture.

import { progress } from './state.js';

let ctx = null;
let master = null;

function ensureCtx() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.25, slideTo = null, delay = 0 } = {}) {
  if (progress.muted || !ensureCtx()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { vol = 0.2, freq = 1200, delay = 0 } = {}) {
  if (progress.muted || !ensureCtx()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', vol: 0.12 }); },
  move() { noise(0.12, { vol: 0.08, freq: 500 }); tone(220, 0.1, { type: 'triangle', vol: 0.06, slideTo: 180 }); },
  swing() { noise(0.14, { vol: 0.16, freq: 2400 }); },
  bow() { tone(900, 0.16, { type: 'sawtooth', vol: 0.05, slideTo: 300 }); noise(0.1, { vol: 0.1, freq: 3000 }); },
  hit() { noise(0.18, { vol: 0.3, freq: 700 }); tone(140, 0.2, { type: 'square', vol: 0.14, slideTo: 70 }); },
  crit() { noise(0.25, { vol: 0.35, freq: 900 }); tone(1200, 0.3, { type: 'triangle', vol: 0.2, slideTo: 2400 }); },
  miss() { noise(0.2, { vol: 0.12, freq: 3200 }); },
  fire() { noise(0.45, { vol: 0.28, freq: 450 }); tone(180, 0.4, { type: 'sawtooth', vol: 0.08, slideTo: 60 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.35, { type: 'sine', vol: 0.14, delay: i * 0.09 })); },
  shield() { tone(392, 0.3, { type: 'triangle', vol: 0.16 }); tone(587, 0.35, { type: 'triangle', vol: 0.12, delay: 0.08 }); },
  death() { tone(330, 0.5, { type: 'triangle', vol: 0.18, slideTo: 82 }); noise(0.3, { vol: 0.14, freq: 400 }); },
  horn(enemy = false) {
    const base = enemy ? 174 : 261;
    [0, 0.16].forEach(d => tone(base, 0.34, { type: 'sawtooth', vol: 0.07, delay: d }));
    tone(base * 1.5, 0.5, { type: 'sawtooth', vol: 0.07, delay: 0.32 });
  },
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, { type: 'triangle', vol: 0.18, delay: i * 0.13 })); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.6, { type: 'triangle', vol: 0.16, delay: i * 0.2 })); },
  deny() { tone(160, 0.12, { type: 'square', vol: 0.08 }); },
};
