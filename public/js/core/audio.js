import { settings } from './settings.js';

// Sound engine. Real recordings are used when they are listed in assets/audio/manifest.json
// (drop CC0 .wav/.mp3 files in that folder). Everything also has a layered synthesized version,
// so the game always has sound: filtered noise + pitch-dropping thumps, a real bell, crowd ambience
// and a small arena reverb, all through a compressor.
let ctx, master, reverb, comp;
const samples = {};
let crowd = null, crowdTimer = null, lastCombat = 0;

const vol = () => settings.volume / 100;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ctx.createGain();
    master.connect(comp);
    comp.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    reverb = ctx.createConvolver();
    reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.25;
    reverb.connect(wet);
    wet.connect(master);
    loadSamples();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function loadSamples() {
  fetch('assets/audio/manifest.json').then(r => (r.ok ? r.json() : {})).then(async m => {
    for (const [name, files] of Object.entries(m)) {
      samples[name] = [];
      for (const f of files) {
        try {
          const r = await fetch('assets/audio/' + f);
          samples[name].push(await ctx.decodeAudioData(await r.arrayBuffer()));
        } catch { /* skip files that fail */ }
      }
    }
  }).catch(() => {});
}

// Send a node to the speakers, with some of it going through the arena reverb
function out(node, wet = 0.15) {
  master.gain.value = vol();
  node.connect(master);
  if (wet > 0) { const s = ctx.createGain(); s.gain.value = wet; node.connect(s); s.connect(reverb); }
}

function noiseBuf(dur) {
  const b = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function osc(type, f0, f1, dur, peak, wet = 0.1, delay = 0) {
  if (!vol()) return;
  const c = ac(), t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  out(g, wet);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Filtered noise whose centre frequency sweeps from f0 to f1
function nz(dur, peak, type, f0, f1, q = 1, attack = 0.003, wet = 0.12, delay = 0) {
  if (!vol()) return;
  const c = ac(), t = c.currentTime + delay;
  const s = c.createBufferSource();
  s.buffer = noiseBuf(dur + 0.05);
  const f = c.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g);
  out(g, wet);
  s.start(t);
}

function sample(name, gain = 1, rate = 1) {
  const list = samples[name];
  if (!list || !list.length || !vol()) return false;
  const c = ac();
  const s = c.createBufferSource();
  s.buffer = list[Math.floor(Math.random() * list.length)];
  s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const g = c.createGain();
  g.gain.value = gain;
  s.connect(g);
  out(g, 0.15);
  s.start();
  return true;
}

// Crowd ambience that swells on big hits and fades away when the fighting stops
function touchCombat() {
  lastCombat = performance.now();
  if (crowd || !vol()) return;
  const c = ac();
  const s = c.createBufferSource();
  s.buffer = noiseBuf(4);
  s.loop = true;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
  const bp = c.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 320; bp.gain.value = 6;
  const g = c.createGain(); g.gain.value = 0.0001;
  s.connect(lp); lp.connect(bp); bp.connect(g);
  out(g, 0.3);
  s.start();
  g.gain.setTargetAtTime(0.07, c.currentTime, 0.8);
  crowd = { s, g };
  crowdTimer = setInterval(() => {
    if (performance.now() - lastCombat > 7000 && crowd) {
      crowd.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
      const old = crowd; crowd = null;
      setTimeout(() => { try { old.s.stop(); } catch { /* already stopped */ } }, 2500);
      clearInterval(crowdTimer);
    }
  }, 1000);
}
function swell(a) {
  if (!crowd) return;
  const t = ctx.currentTime;
  crowd.g.gain.cancelScheduledValues(t);
  crowd.g.gain.setTargetAtTime(0.07 + a * 0.12, t, 0.05);
  crowd.g.gain.setTargetAtTime(0.07, t + 0.25, 0.7);
}

const BELL = [[520, 0.34, 2.0], [1248, 0.2, 1.3], [1560, 0.14, 0.9], [2132, 0.1, 0.6], [2760, 0.06, 0.4]];
const ding = delay => BELL.forEach(([f, p, d]) => osc('sine', f, f, d, p, 0.35, delay));

export const sfx = {
  unlock() { try { ac(); } catch { /* audio unavailable */ } },
  click() { osc('triangle', 920, 620, 0.04, 0.07, 0.05); },
  whoosh() {
    touchCombat();
    if (sample('whoosh', 0.7)) return;
    nz(0.24, 0.3, 'bandpass', 450, 2800, 1.1, 0.07, 0.15);
    nz(0.12, 0.12, 'highpass', 3000, 3000, 0.7, 0.04, 0.1);
  },
  hit(power = 1) {
    touchCombat();
    const p = Math.min(power, 1.6);
    const real = sample(p > 1 ? 'heavy' : 'punch', 0.9, 1.05 - p * 0.08) || sample('punch', 0.9);
    osc('sine', 160, 42, 0.18, 0.95 * p, 0.12);                  // chest thump
    nz(0.16, 0.7 * p, 'lowpass', 1400, 260, 0.8, 0.002, 0.1);    // flesh and leather
    nz(0.04, 0.5 * p, 'highpass', 2600, 2600, 0.7, 0.001, 0.05); // glove snap
    if (p > 1 && !real) osc('square', 700, 90, 0.06, 0.22, 0.05);
    if (p > 0.85) swell(p * 0.7);
  },
  block() { touchCombat(); sample('block', 0.8); nz(0.08, 0.55, 'bandpass', 950, 480, 2, 0.002, 0.1); osc('sine', 240, 110, 0.09, 0.4, 0.1); },
  bell() { sample('bell', 0.9) || (ding(0), ding(0.2)); },
  beep(high) { osc('sine', high ? 880 : 520, high ? 880 : 520, 0.16, 0.2, 0.25); },
  ko() { sample('ko', 1); osc('sine', 95, 26, 1.0, 0.9, 0.3); nz(0.8, 0.45, 'lowpass', 600, 80, 0.8, 0.01, 0.3); swell(1.4); },
  thud() { osc('sine', 80, 28, 0.35, 0.95, 0.2); nz(0.22, 0.6, 'lowpass', 500, 90, 0.8, 0.002, 0.2); },
  drone() { osc('sawtooth', 55, 42, 3, 0.12, 0.4); osc('sine', 110, 84, 3, 0.1, 0.4); },
  crunch() { nz(0.32, 0.9, 'lowpass', 2200, 180, 0.9, 0.002, 0.2); osc('sine', 130, 30, 0.5, 0.8, 0.2); nz(0.05, 0.7, 'highpass', 3200, 3200, 0.7, 0.001, 0.1); swell(1.5); },
  bone() { nz(0.06, 0.95, 'bandpass', 3600, 1800, 3, 0.001, 0.1); nz(0.22, 0.5, 'bandpass', 900, 380, 1.5, 0.004, 0.2); osc('square', 420, 70, 0.2, 0.4, 0.15); },
  ring() { osc('sine', 3400, 3400, 3.6, 0.07, 0); osc('sine', 3330, 3330, 3.6, 0.05, 0); },
  achv() { [660, 880, 1320, 1760].forEach((f, i) => { osc('triangle', f, f, 0.55, 0.22, 0.3, i * 0.11); osc('sine', f * 2, f * 2, 0.4, 0.06, 0.3, i * 0.11); }); },
  crate() { osc('sawtooth', 70, 140, 1.5, 0.22, 0.25); nz(1.5, 0.3, 'bandpass', 200, 1800, 0.8, 0.3, 0.3); },
  godlike() {
    [440, 554, 659, 880, 1108, 1320].forEach((f, i) => { osc('triangle', f, f, 1.2, 0.26, 0.4, i * 0.09); osc('sine', f * 1.005, f * 1.005, 1.2, 0.12, 0.4, i * 0.09); });
    [220, 277, 330].forEach(f => osc('sawtooth', f, f * 1.01, 2.4, 0.07, 0.5, 0.5));
    nz(1.4, 0.35, 'highpass', 2000, 6000, 0.7, 0.5, 0.4);
  }
};
