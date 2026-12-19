import { settings } from './settings.js';

let ctx;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
const vol = () => settings.volume / 100;

function tone(freq, dur, type, gain, endFreq) {
  const v = vol();
  if (!v) return;
  const c = ac(), t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(gain * v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur);
}

function noise(dur, gain, freq) {
  const v = vol();
  if (!v) return;
  const c = ac(), t = c.currentTime;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(gain * v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(c.destination);
  s.start(t);
}

export const sfx = {
  unlock() { try { ac(); } catch { /* audio unavailable */ } },
  click() { tone(560, 0.05, 'square', 0.08); },
  whoosh() { noise(0.14, 0.3, 1800); },
  hit(power = 1) { tone(140, 0.16, 'sine', 0.8 * Math.min(power, 1.5), 50); noise(0.1, 0.5 * Math.min(power, 1.5), 700); },
  block() { tone(220, 0.06, 'square', 0.22); noise(0.05, 0.2, 3000); },
  bell() { tone(880, 1.2, 'sine', 0.3); tone(1320, 0.9, 'sine', 0.15); },
  beep(high) { tone(high ? 880 : 520, 0.15, 'square', 0.15); },
  ko() { tone(120, 0.7, 'sawtooth', 0.4, 40); },
  thud() { tone(90, 0.35, 'sine', 0.9, 35); noise(0.2, 0.6, 180); },
  drone() { tone(60, 3, 'sine', 0.25, 42); },
  crunch() { tone(110, 0.5, 'sawtooth', 0.7, 30); noise(0.25, 0.9, 400); noise(0.12, 0.6, 1500); },
  bone() { tone(320, 0.18, 'square', 0.5, 60); noise(0.12, 0.9, 2600); noise(0.3, 0.5, 900); },
  ring() { tone(3400, 3.6, 'sine', 0.07); tone(3330, 3.6, 'sine', 0.05); },
  achv() { [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.25), i * 110)); },
  crate() { tone(120, 0.8, 'sawtooth', 0.3, 60); noise(0.7, 0.3, 600); },
  godlike() { [440, 554, 659, 880, 1108, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.9, 'sine', 0.3), i * 90)); noise(1.2, 0.4, 3000); }
};
