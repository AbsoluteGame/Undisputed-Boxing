import * as THREE from 'three';
import { GUARD_PRESETS, clonePose } from '../data/guardStyles.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const SPH = new THREE.SphereGeometry(1, 24, 16);
const INK = new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide });
const clamp = THREE.MathUtils.clamp;
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, t) => a + (b - a) * t;
const ARM = 0.34, LEG = 0.46, STANCE = -0.55, GC = 0.1, SUB = 1 / 120;
const LUNGE = { jab: 1.0, cross: 1.3, hook: 1.0, uppercut: 0.8, overhand: 1.6 };
const PUSHZ = { jab: 0.12, cross: 0.14, hook: 0.1, uppercut: 0.08, overhand: 0.16 };
// [wind-up ends, body coils back by, glove pulled back by, strike ends, hold ends]
// Jabs snap out fast and stay out a beat. Hooks and overhands charge the longest.
const WIND = {
  jab: [0.12, 0.35, 0.1, 0.44, 0.68],
  cross: [0.22, 0.45, 0.18, 0.52, 0.62],
  hook: [0.3, 0.6, 0.3, 0.52, 0.6],
  uppercut: [0.26, 0.5, 0.2, 0.52, 0.6],
  overhand: [0.38, 0.8, 0.4, 0.54, 0.62]
};
const _a = new V3(), _d = new V3(), _p = new V3(), _v = new V3(), _o = new V3(), _u = new V3();
const _l = new V3(), _f = new V3(), _h = new V3(), _g = new V3(), _k = new V3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

// ---- Active ragdoll skeleton -------------------------------------------------
// 16 joints (particles) joined by fixed-length bones, with gravity and floor contact.
// Muscles pull each joint toward the animated pose but are deliberately soft, so the body
// lags, sways and wobbles. A balance controller compares the real centre of mass with where
// it should be: a hard hit knocks the body off its feet, and the fighter has to step back
// and recover before attacking again. A knockout switches the muscles off in stages.
const PN = ['P', 'HL', 'HR', 'C', 'N', 'H', 'SL', 'SR', 'EL', 'ER', 'WL', 'WR', 'KL', 'KR', 'AL', 'AR'];
const I = {};
PN.forEach((n, i) => { I[n] = i; });
const PR = { P: 0.14, HL: 0.12, HR: 0.12, C: 0.2, N: 0.08, H: 0.13, SL: 0.1, SR: 0.1, EL: 0.06, ER: 0.06, WL: 0.08, WR: 0.08, KL: 0.08, KR: 0.08, AL: 0.06, AR: 0.06 };
const PS = { P: 36, HL: 40, HR: 40, C: 28, N: 30, H: 10, SL: 34, SR: 34, EL: 26, ER: 26, WL: 30, WR: 30, KL: 40, KR: 40, AL: 55, AR: 55 };
const IM = { P: 0.5, HL: 0.5, HR: 0.5, C: 0.4, N: 0.6, H: 1.2, SL: 0.5, SR: 0.5, EL: 1.2, ER: 1.2, WL: 1.4, WR: 1.4, KL: 1, KR: 1, AL: 0.8, AR: 0.8 };
const GRP = { P: 'torso', HL: 'torso', HR: 'torso', C: 'torso', SL: 'torso', SR: 'torso', N: 'head', H: 'head', EL: 'arms', ER: 'arms', WL: 'arms', WR: 'arms', KL: 'legs', KR: 'legs', AL: 'legs', AR: 'legs' };
const COM_W = { P: 3, C: 3, H: 1.2, N: 0.5, SL: 0.7, SR: 0.7, HL: 0.8, HR: 0.8 };
const COM_IDS = Object.keys(COM_W).map(n => [I[n], COM_W[n]]);
const REST = { P: [0, 0, 0], HL: [0.1, 0, 0], HR: [-0.1, 0, 0], C: [0, 0.49, 0], N: [0, 0.73, 0], SL: [0.28, 0.55, 0], SR: [-0.28, 0.55, 0] };
const LINKS = [];
(() => {
  const ids = Object.keys(REST);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      if ((a === 'HL' || a === 'HR') && b !== 'P' && b !== 'HL' && b !== 'HR') continue;
      if ((b === 'HL' || b === 'HR') && a !== 'P' && a !== 'HL' && a !== 'HR') continue;
      LINKS.push([I[a], I[b], Math.hypot(REST[a][0] - REST[b][0], REST[a][1] - REST[b][1], REST[a][2] - REST[b][2])]);
    }
  }
  [['N', 'H', 0.1404], ['SL', 'EL', ARM], ['EL', 'WL', ARM], ['SR', 'ER', ARM], ['ER', 'WR', ARM], ['HL', 'KL', LEG], ['KL', 'AL', LEG], ['HR', 'KR', LEG], ['KR', 'AR', LEG]]
    .forEach(([a, b, l]) => LINKS.push([I[a], I[b], l]));
})();
// Minimum distances: the head can never fold into the chest or shoulders
const MINL = [[I.H, I.C, 0.32], [I.H, I.SL, 0.25], [I.H, I.SR, 0.25]];

// Damped springs drive the animation targets (weight shift, twist, lean)
class Spring {
  constructor(k, d, x = 0) { this.k = k; this.d = d; this.x = x; this.v = 0; this.t = x; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (this.k * (this.t - this.x) - this.d * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
class VSpring {
  constructor(k, d, p) { this.k = k; this.d = d; this.p = p.clone(); this.v = new V3(); this.t = p.clone(); }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    for (let i = 0; i < n; i++) {
      _a.subVectors(this.t, this.p).multiplyScalar(this.k).addScaledVector(this.v, -this.d);
      this.v.addScaledVector(_a, h);
      this.p.addScaledVector(this.v, h);
    }
  }
}

const blob = (geo, mat, sx, sy, sz, x, y, z, ink = 1.12) => {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  if (ink) { const o = new THREE.Mesh(geo, INK); o.scale.setScalar(ink); m.add(o); }
  return m;
};
const taper = (mat, rStart, rEnd) => {
  const g = new THREE.CylinderGeometry(rEnd, rStart, 1, 16);
  const m = new THREE.Mesh(g, mat);
  const o = new THREE.Mesh(g, INK);
  o.scale.set(1.3, 1.01, 1.3);
  m.add(o);
  return m;
};
// Muscle bulge riding on a limb (y is a fraction of the limb length)
const bulge = (limb, mat, len, rx, ry, y) => {
  const m = new THREE.Mesh(SPH, mat);
  m.scale.set(rx, ry / len, rx);
  m.position.y = y;
  limb.add(m);
};

// Muscle definition painted on the torso: pec lines, abs, ribs, collarbones (multiplies the skin colour)
let TORSO_TEX = null;
function torsoTex() {
  if (TORSO_TEX) return TORSO_TEX;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(80,45,35,0.5)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  const line = (x1, y1, cx, cy, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke(); };
  line(128, 78, 128, 150, 128, 232);                       // centre line
  for (let i = 0; i < 4; i++) { const y = 128 + i * 26; line(100, y, 128, y + 7, 156, y); }   // abs
  line(96, 112, 112, 124, 126, 108);                       // pec undersides
  line(160, 112, 144, 124, 130, 108);
  for (let i = 0; i < 3; i++) { line(84, 150 + i * 18, 92, 156 + i * 18, 100, 160 + i * 18); line(172, 150 + i * 18, 164, 156 + i * 18, 156, 160 + i * 18); }   // ribs
  line(100, 62, 114, 58, 126, 64);                         // collarbones
  line(156, 62, 142, 58, 130, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.offset.x = 0.5;   // the front of the chest sits at the centre of the texture
  TORSO_TEX = t;
  return t;
}

function place(m, a, b) {
  _d.subVectors(b, a);
  const len = Math.max(_d.length(), 0.001);
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.quaternion.setFromUnitVectors(UP, _d.normalize());
  m.scale.set(1, len, 1);
}

// Two-bone joint (arm or leg): returns the middle joint and the reach-limited end point
function bend(s, t, l1, l2, pole) {
  const d = new V3().subVectors(t, s);
  const dist = clamp(d.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const dir = d.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { mid: s.clone().addScaledVector(dir, a).addScaledVector(p, h), end: s.clone().addScaledVector(dir, dist) };
}

// Glove-centre path for each punch (fighter space, forward = +Z). u goes 0 -> 1 on the way out.
// twist = how far the hips and shoulders rotate behind the punch.
function curve(type, side, u, f) {
  const e = 1 - (1 - u) * (1 - u), ox = f.lean * 0.3, oy = -f.crouch * 0.3;
  switch (type) {
    case 'jab': return { x: side * 0.1 + ox, y: 1.64 + oy, z: 0.3 + 0.6 * e, twist: -side * 0.45 };
    case 'cross': return { x: side * 0.03 + ox, y: 1.62 + oy, z: 0.24 + 0.68 * e, twist: -side * 0.9 };
    case 'hook': return { x: side * 0.5 * (1 - u) + ox, y: 1.6 + oy, z: 0.3 + 0.4 * Math.sin(u * Math.PI * 0.75), twist: -side * 1.05 };
    case 'uppercut': return { x: side * 0.1 + ox, y: 1.0 + 0.66 * e + oy, z: 0.3 + 0.36 * e, twist: -side * 0.55 };
    default: {
      // Overhand: a looping arc. The glove starts out by the ear, swings out and over the opponent's
      // guard (elbow high), then drops diagonally onto the side of the head - not straight up and down.
      const arc = Math.sin(Math.PI * (0.15 + 0.85 * u));
      return { x: side * 0.52 * Math.pow(1 - u, 1.2) + ox, y: 1.58 + 0.34 * arc + oy, z: 0.15 + 0.78 * e, twist: -side * 1.2 };
    }
  }
}

// A punch: the body charges up (coils back and drops), then releases fast, holds a beat at full
// extension, and recovers. Writes the glove target into out and returns the body twist.
function punchTarget(p, pr, rest, f, out) {
  const path = u => curve(p.type, p.side, u, f);
  const full = path(1);
  const [W, load, pull, E, Hh] = WIND[p.type];
  let tw;
  if (pr < W) {
    const t = smooth(pr / W), w = path(0);
    out.set(w.x + p.side * pull * 0.4, w.y - 0.03, w.z - pull).lerpVectors(rest, out, t);
    tw = -load * full.twist * t;
  } else if (pr < E) {
    const u = smooth((pr - W) / (E - W)), c = path(u);
    out.set(c.x, c.y, c.z);
    tw = mix(-load * full.twist, c.twist * u, u);
  } else if (pr < Hh) {
    out.set(full.x, full.y, full.z);
    tw = full.twist;
  } else {
    const t = smooth((pr - Hh) / (1 - Hh));
    out.set(full.x, full.y, full.z).lerp(rest, t);
    tw = full.twist * (1 - t);
  }
  return tw;
}

// pose = { l: {x,y,z}, r: {x,y,z} }; x = inward, y = drop, z = forward (0-100 each)
function poseHand(pose, side, f) {
  const q = side === 1 ? pose.l : pose.r;
  return new V3(side * (0.4 - q.x * 0.0035) + f.lean * 0.3, 1.72 - q.y * 0.0067 - f.crouch * 0.3, 0.18 + q.z * 0.0045);
}

export class Fighter {
  constructor({ skin = '#c68642', guard, accessories = [], stats, trunks = 0xd6372f, glove = 0xd6372f } = {}) {
    this.stats = stats || { power: 50, speed: 50, defense: 50, stamina: 50 };
    this.rest = clonePose(GUARD_PRESETS.standard.pose);
    this.guard = guard || clonePose(GUARD_PRESETS.standard.pose);
    this.hp = 100;
    this.stamina = 100;
    this.dir = 1;
    this.lean = 0; this.leanT = 0; this.crouch = 0; this.crouchT = 0;
    this.dodge = null;        // 'back' = Ali pull-back, 'roll' = Dempsey roll, null = none
    this.back = 0; this.roll = 0;
    this.counter = 0;         // counter-punch window after a clean dodge
    this.stagger = 0; this.clock = 0; this.dashCd = 0;
    this.vx = 0; this.desiredV = 0; this.lastX = 0; this.started = false;
    this.blocking = false;
    this.punch = null;
    this.lastPunch = null;
    this.down = false;
    this.tracked = false;
    this.kinematic = false;   // true = skip physics (used by the character preview)
    this.phys = false;
    this.str = 1;             // overall muscle strength 0..1
    this.limp = 0;            // temporary weakness after a hit
    this.err = 0;             // balance error along the fight axis (m)
    this.dT = 0;              // time since knockout
    this.rise = 1;            // 0..1 while getting back up
    this.grace = 0;           // brief protection after getting up
    this.downs = 0;           // knockdowns suffered
    this.headDmg = 0;         // damage taken to the head (drives cuts)
    this.cutN = 0;            // cuts showing on the face
    this.brainK = 0;          // brain wobble for the X-ray
    this.mus = { head: 1, torso: 1, arms: 1, legs: 1 };
    this.gpos = { l: new V3(), r: new V3() };
    this.gvel = { l: new V3(), r: new V3() };

    this.leanS = new Spring(170, 20);
    this.crouchS = new Spring(150, 20);
    this.dodgeBackS = new Spring(120, 16);
    this.dodgeRollS = new Spring(120, 16);
    this.twistS = new Spring(190, 20);   // shoulders
    this.hipS = new Spring(300, 28);     // hips fire first
    this.pitchS = new Spring(110, 9);
    this.rollS = new Spring(110, 9);
    this.ft = { l: { x: 0.12, z: 0.32, y: 0, t: 1, from: 0, to: 0 }, r: { x: -0.22, z: -0.22, y: 0, t: 1, from: 0, to: 0 } };

    this.P = PN.map(n => ({ x: new V3(), v: new V3(), pred: new V3(), tgt: new V3(), r: PR[n], s: PS[n], im: IM[n], g: GRP[n], ps: 1 }));
    this.tl = PN.map(() => new V3());
    this.loc = PN.map(() => new V3());
    this.invM = new THREE.Matrix4();

    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
    this.skinMat = std(skin, { roughness: 0.48 });
    this.torsoMat = std(skin, { roughness: 0.48, map: torsoTex() });
    const gloveMat = std(accessories.includes('goldgloves') ? 0xe0ad45 : glove, { roughness: 0.32, metalness: 0.05 });
    const dark = std(0x15110e), white = std(0xf1f2ee), shortsMat = std(trunks, { roughness: 0.4 }), lipMat = std(0x5a2a2a);

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const B = this.body;

    // Torso: V-taper barrel chest with painted muscle definition, pecs, deltoids, traps, neck, shorts
    const T = this.torso = new THREE.Group();
    const barrelGeo = new THREE.CylinderGeometry(0.235, 0.17, 0.64, 28);
    const barrel = new THREE.Mesh(barrelGeo, this.torsoMat);
    barrel.scale.z = 0.62; barrel.position.y = 0.3;
    const barrelInk = new THREE.Mesh(barrelGeo, INK);
    barrelInk.scale.set(1.07, 1.02, 1.07);
    barrel.add(barrelInk);
    T.add(
      barrel,
      blob(SPH, this.skinMat, 0.225, 0.19, 0.125, 0, 0.42, 0, 0),
      blob(SPH, this.skinMat, 0.125, 0.09, 0.075, 0.11, 0.44, 0.1, 0),
      blob(SPH, this.skinMat, 0.125, 0.09, 0.075, -0.11, 0.44, 0.1, 0),
      blob(SPH, this.skinMat, 0.095, 0.1, 0.095, 0.3, 0.47, 0),
      blob(SPH, this.skinMat, 0.095, 0.1, 0.095, -0.3, 0.47, 0),
      blob(SPH, this.skinMat, 0.11, 0.05, 0.07, 0.1, 0.6, -0.02, 0),
      blob(SPH, this.skinMat, 0.11, 0.05, 0.07, -0.1, 0.6, -0.02, 0)
    );
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 12), this.skinMat);
    neck.position.y = 0.6;
    const shortsGeo = new THREE.CylinderGeometry(0.2, 0.23, 0.28, 20);
    const shorts = new THREE.Mesh(shortsGeo, shortsMat);
    shorts.scale.z = 0.8; shorts.position.y = -0.05;
    const sInk = new THREE.Mesh(shortsGeo, INK);
    sInk.scale.set(1.08, 1.04, 1.08);
    shorts.add(sInk);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 20), white);
    band.scale.z = 0.8; band.position.y = 0.09;
    T.add(neck, shorts, band);
    if (accessories.includes('belt')) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.3), std(0xe0ad45, { metalness: 0.7, roughness: 0.25 }));
      belt.position.y = 0.11;
      T.add(belt);
    }

    // Head: skull, jaw, brow, eyes, nose, mouth, ears, hair
    const H = this.headG = new THREE.Group();
    H.position.y = 0.64;
    H.add(
      blob(SPH, this.skinMat, 0.115, 0.14, 0.125, 0, 0.14, 0.01),
      blob(SPH, this.skinMat, 0.09, 0.07, 0.1, 0, 0.06, 0.045),
      blob(SPH, this.skinMat, 0.1, 0.03, 0.05, 0, 0.19, 0.095, 0),
      blob(SPH, this.skinMat, 0.02, 0.03, 0.03, 0, 0.125, 0.135, 0),
      blob(SPH, white, 0.018, 0.013, 0.01, 0.045, 0.17, 0.118, 0),
      blob(SPH, white, 0.018, 0.013, 0.01, -0.045, 0.17, 0.118, 0),
      blob(SPH, dark, 0.008, 0.008, 0.008, 0.045, 0.17, 0.126, 0),
      blob(SPH, dark, 0.008, 0.008, 0.008, -0.045, 0.17, 0.126, 0),
      blob(SPH, dark, 0.03, 0.007, 0.012, 0.045, 0.195, 0.115, 0),
      blob(SPH, dark, 0.03, 0.007, 0.012, -0.045, 0.195, 0.115, 0),
      blob(SPH, lipMat, 0.035, 0.007, 0.01, 0, 0.078, 0.126, 0),
      blob(SPH, this.skinMat, 0.02, 0.035, 0.025, 0.12, 0.14, 0, 0),
      blob(SPH, this.skinMat, 0.02, 0.035, 0.025, -0.12, 0.14, 0, 0)
    );
    const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    hair.scale.set(0.122, 0.15, 0.135);
    hair.position.set(0, 0.15, 0.005);
    H.add(hair);
    if (accessories.includes('headband')) {
      const hb = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 8, 20), white);
      hb.rotation.x = Math.PI / 2;
      hb.position.set(0, 0.2, 0.01);
      H.add(hb);
    }
    if (accessories.includes('mouthguard')) H.add(blob(SPH, white, 0.04, 0.012, 0.02, 0, 0.068, 0.118, 0));

    // Cuts that open on the face as head damage builds up
    const cutMat = new THREE.MeshBasicMaterial({ color: 0xa01010 });
    this.cuts = [
      blob(SPH, cutMat, 0.03, 0.007, 0.01, 0.05, 0.2, 0.106, 0),
      blob(SPH, cutMat, 0.026, 0.006, 0.01, -0.075, 0.12, 0.098, 0),
      blob(SPH, cutMat, 0.032, 0.008, 0.01, 0, 0.074, 0.13, 0)
    ];
    this.cuts.forEach(c => { c.visible = false; H.add(c); });

    // X-ray: skull, jaw, teeth, brain, spine and ribs, shown only during the hit cutscene
    const bone = new THREE.MeshBasicMaterial({ color: 0xe8f1ff });
    const boneDark = new THREE.MeshBasicMaterial({ color: 0x0a0e18 });
    const brainMat = new THREE.MeshBasicMaterial({ color: 0xff7aa8 });
    const xr = this.xray = new THREE.Group();
    xr.visible = false;
    xr.add(
      blob(SPH, bone, 0.1, 0.125, 0.108, 0, 0.15, 0.01, 0),
      blob(SPH, bone, 0.066, 0.036, 0.075, 0, 0.045, 0.04, 0),
      blob(SPH, boneDark, 0.026, 0.026, 0.02, 0.042, 0.16, 0.1, 0),
      blob(SPH, boneDark, 0.026, 0.026, 0.02, -0.042, 0.16, 0.1, 0),
      blob(SPH, boneDark, 0.012, 0.02, 0.01, 0, 0.115, 0.11, 0)
    );
    for (let i = -2; i <= 2; i++) xr.add(blob(SPH, bone, 0.008, 0.01, 0.006, i * 0.014, 0.062, 0.108, 0));
    this.brain = blob(SPH, brainMat, 0.082, 0.062, 0.088, 0, 0.2, 0, 0);
    xr.add(this.brain);
    // Fracture lines that spread across the skull on a critical hit
    const crackG = this.crackG = new THREE.Group();
    crackG.visible = false;
    crackG.position.set(0.03, 0.2, 0.1);
    [[0, 0.07], [0.9, 0.06], [-0.8, 0.07], [1.9, 0.05], [-1.9, 0.05], [2.6, 0.045]].forEach(([rz, len]) => {
      const cr = new THREE.Mesh(new THREE.BoxGeometry(0.005, len, 0.005), boneDark);
      cr.rotation.z = rz;
      cr.position.set(Math.sin(rz) * -len * 0.5, Math.cos(rz) * len * 0.5, 0);
      crackG.add(cr);
    });
    xr.add(crackG);
    H.add(xr);
    const xrT = this.xrayT = new THREE.Group();
    xrT.visible = false;
    for (let i = 0; i < 12; i++) xrT.add(blob(SPH, bone, 0.028, 0.02, 0.024, 0, 0.02 + i * 0.052, -0.05, 0));
    for (let i = 0; i < 5; i++) xrT.add(blob(SPH, bone, 0.2, 0.012, 0.09, 0, 0.3 + i * 0.06, 0, 0));
    xrT.add(blob(SPH, bone, 0.02, 0.12, 0.015, 0, 0.42, 0.09, 0), blob(SPH, bone, 0.16, 0.07, 0.09, 0, -0.02, 0, 0));
    T.add(xrT);
    T.add(H);
    B.add(T);

    const pt = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    this.pts = { head: pt(H, 0, 0.14, 0.01), chest: pt(T, 0, 0.4, 0), abs: pt(T, 0, 0.14, 0) };

    // Arms and gloves
    this.seg = { lu: taper(this.skinMat, 0.064, 0.054), lf: taper(this.skinMat, 0.054, 0.044), ru: taper(this.skinMat, 0.064, 0.054), rf: taper(this.skinMat, 0.054, 0.044) };
    ['lu', 'ru'].forEach(k => bulge(this.seg[k], this.skinMat, 0.34, 0.07, 0.12, -0.1));
    ['lf', 'rf'].forEach(k => bulge(this.seg[k], this.skinMat, 0.34, 0.054, 0.1, -0.15));
    this.elb = { l: blob(SPH, this.skinMat, 0.056, 0.056, 0.056, 0, 0, 0), r: blob(SPH, this.skinMat, 0.056, 0.056, 0.056, 0, 0, 0) };
    const makeGlove = () => {
      const g = new THREE.Group();
      g.add(blob(SPH, gloveMat, 0.115, 0.14, 0.13, 0, 0.1, 0, 1.1), blob(SPH, gloveMat, 0.045, 0.075, 0.055, 0, 0.07, 0.1, 0));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.09, 14), white));
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 6, 16), white);
      strap.rotation.x = Math.PI / 2; strap.position.y = 0.06;
      g.add(strap);
      return g;
    };
    this.glv = { l: makeGlove(), r: makeGlove() };
    this.gc = { l: pt(this.glv.l, 0, GC, 0), r: pt(this.glv.r, 0, GC, 0) };

    // Legs with quads, calves and boxing boots
    this.leg = { lu: taper(this.skinMat, 0.105, 0.075), lf: taper(this.skinMat, 0.075, 0.05), ru: taper(this.skinMat, 0.105, 0.075), rf: taper(this.skinMat, 0.075, 0.05) };
    ['lu', 'ru'].forEach(k => bulge(this.leg[k], this.skinMat, 0.46, 0.105, 0.18, -0.12));
    ['lf', 'rf'].forEach(k => bulge(this.leg[k], this.skinMat, 0.46, 0.075, 0.12, -0.2));
    this.knee = { l: blob(SPH, this.skinMat, 0.075, 0.075, 0.075, 0, 0, 0), r: blob(SPH, this.skinMat, 0.075, 0.075, 0.075, 0, 0, 0) };
    const makeBoot = () => {
      const g = new THREE.Group();
      g.add(blob(SPH, dark, 0.08, 0.06, 0.17, 0, 0, 0, 1.1), blob(SPH, dark, 0.066, 0.075, 0.066, 0, 0.06, -0.03, 1.1));
      return g;
    };
    this.foot = { l: makeBoot(), r: makeBoot() };

    [...Object.values(this.seg), ...Object.values(this.elb), ...Object.values(this.glv), ...Object.values(this.leg), ...Object.values(this.knee), ...Object.values(this.foot)].forEach(m => B.add(m));

    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.015;
    this.root.add(this.shadow);

    this.handS = { l: new VSpring(260, 26, poseHand(this.rest, 1, this)), r: new VSpring(260, 26, poseHand(this.rest, -1, this)) };
  }

  startPunch(type, side, dur) {
    const w = WIND[type];
    this.punch = { type, side, D: dur, W: w[0], E: w[3], H: w[4], t: 0, hit: false, canNext: false, lunged: false, minDist: Infinity, contact: null };
  }

  pelvisY() { return this.P[I.P].x.y; }

  addCut() { if (this.cutN < this.cuts.length) this.cuts[this.cutN++].visible = true; }

  setSkin(c) { this.skinMat.color.set(c); this.torsoMat.color.set(c); }

  setCrack(k) { this.crackG.visible = k > 0.01; this.crackG.scale.setScalar(Math.max(0.01, k)); }

  setXray(on) {
    this.xray.visible = on;
    this.xrayT.visible = on;
    [this.skinMat, this.torsoMat].forEach(m => {
      m.transparent = on;
      m.opacity = on ? 0.2 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    });
    if (!on) this.setCrack(0);
  }

  // A real impact: shoves the joints away from the attacker, wobbles the whole body and weakens
  // the muscles. The balance controller then decides whether the fighter has to step back to stay up.
  hurt(power) {
    const k = Math.min(1.6, power / 8), dx = -this.dir, P = this.P;
    P[I.H].v.x += dx * 3.5 * k; P[I.H].v.y += 0.5 * k; P[I.H].v.z += (Math.random() - 0.5) * 3 * k;
    P[I.N].v.x += dx * 2.5 * k;
    P[I.C].v.x += dx * 2.2 * k;
    P[I.SL].v.x += dx * 1.6 * k; P[I.SR].v.x += dx * 1.6 * k;
    P[I.SL].v.z += (Math.random() - 0.5) * 2 * k; P[I.SR].v.z -= (Math.random() - 0.5) * 2 * k;
    P[I.EL].v.x += dx * 1.5 * k; P[I.ER].v.x += dx * 1.5 * k;
    P[I.P].v.x += dx * 0.9 * k;
    this.pitchS.v -= 2.5 * k;
    this.rollS.v += (Math.random() - 0.5) * 7 * k;
    this.twistS.v += (Math.random() - 0.5) * 6 * k;
    this.limp = Math.max(this.limp, clamp(power / 12, 0.2, 0.85));
    this.brainK = Math.max(this.brainK, k);
  }

  // Knockdown / knockout: the punch's force goes into the head first, the chest and hips follow it
  // back, the muscles drop out from the head down, and the knees buckle as the body topples.
  startFall(power = 1) {
    if (this.down) return;
    this.down = true;
    this.dT = 0;
    this.rise = 1;
    this.limp = 0;
    this.dodge = null;
    this.blocking = false;
    this.punch = null;
    const dx = -this.dir, P = this.P;
    P[I.H].v.x += dx * 6 * power; P[I.H].v.y += 1.5;
    P[I.N].v.x += dx * 4.5 * power;
    P[I.C].v.x += dx * 3.5 * power;
    P[I.SL].v.x += dx * 3 * power; P[I.SR].v.x += dx * 3 * power;
    P[I.EL].v.x += dx * 2.5 * power; P[I.ER].v.x += dx * 2.5 * power;
    P[I.P].v.x += dx * 2.2 * power; P[I.P].v.y += 1.0;
  }

  // Wake up: the muscles come back gradually and pull the body off the canvas
  getUp() {
    this.down = false;
    this.rise = 0;
    this.limp = 0.5;
    this.stagger = 1.4;
    this.grace = 1.6;
    this.blocking = false;
    this.root.position.x = clamp(this.P[I.P].x.x, -3.2, 3.2);
    this.lastX = this.root.position.x;
    this.vx = 0;
    this.ft.l.z = 0.32; this.ft.l.t = 1;
    this.ft.r.z = -0.22; this.ft.r.t = 1;
  }

  simulate(dt) {
    const n = 3, h = dt / n, P = this.P, mus = this.mus;
    const avg = this.down ? (mus.head + mus.torso + mus.arms + mus.legs) / 4 : this.str;
    const damp = 0.96 - 0.17 * avg;
    for (const p of P) p.ps = this.str * mus[p.g];
    for (let s = 0; s < n; s++) {
      for (const p of P) {
        p.v.y -= 9.8 * h;
        p.v.multiplyScalar(damp);
        p.pred.copy(p.x).addScaledVector(p.v, h);
        p.pred.lerp(p.tgt, 1 - Math.exp(-p.s * p.ps * h));
      }
      for (let it = 0; it < 4; it++) {
        for (const [a, b, len] of LINKS) {
          const A = P[a], B = P[b];
          _d.subVectors(B.pred, A.pred);
          const dist = _d.length();
          if (dist < 1e-6) continue;
          const diff = (dist - len) / dist, w = A.im + B.im;
          A.pred.addScaledVector(_d, diff * A.im / w);
          B.pred.addScaledVector(_d, -diff * B.im / w);
        }
        for (const [a, b, mn] of MINL) {
          const A = P[a], B = P[b];
          _d.subVectors(B.pred, A.pred);
          const dist = _d.length();
          if (dist >= mn || dist < 1e-6) continue;
          const diff = (dist - mn) / dist, w = A.im + B.im;
          A.pred.addScaledVector(_d, diff * A.im / w);
          B.pred.addScaledVector(_d, -diff * B.im / w);
        }
      }
      for (const p of P) {
        if (p.pred.y < p.r) {
          p.pred.y = p.r;
          if (p.ps < 0.35) { p.pred.x += (p.x.x - p.pred.x) * 0.4; p.pred.z += (p.x.z - p.pred.z) * 0.4; }
        }
        p.v.subVectors(p.pred, p.x).divideScalar(h);
        p.x.copy(p.pred);
        if (!(p.x.x === p.x.x && p.x.y === p.x.y && p.x.z === p.x.z)) { p.x.copy(p.tgt); p.v.set(0, 0, 0); }
      }
    }
  }

  // Dress the skeleton: bones, torso, head and gloves follow the simulated joints
  render() {
    const inv = this.invM.copy(this.root.matrixWorld).invert();
    const L = this.loc;
    for (let i = 0; i < this.P.length; i++) L[i].copy(this.P[i].x).applyMatrix4(inv);

    const T = this.torso;
    const up = _u.subVectors(L[I.N], L[I.P]).normalize();
    const lat = _l.subVectors(L[I.SL], L[I.SR]).normalize();
    const fwd = _f.crossVectors(lat, up).normalize();
    if (fwd.lengthSq() > 1e-6) {
      lat.crossVectors(up, fwd);
      _m.makeBasis(lat, up, fwd);
      T.quaternion.setFromRotationMatrix(_m);
      T.position.copy(L[I.P]).addScaledVector(up, 0.09);
      const hup = _h.subVectors(L[I.H], L[I.N]).normalize();
      const hf = _g.copy(fwd).addScaledVector(hup, -fwd.dot(hup)).normalize();
      if (hf.lengthSq() > 1e-6) {
        const hl = _k.crossVectors(hup, hf);
        _m.makeBasis(hl, hup, hf);
        _q.setFromRotationMatrix(_m);
        this.headG.quaternion.copy(T.quaternion).invert().multiply(_q);
      }
    }

    ['l', 'r'].forEach(h => {
      const S = h === 'l' ? I.SL : I.SR, E = h === 'l' ? I.EL : I.ER, W = h === 'l' ? I.WL : I.WR;
      const K = h === 'l' ? I.KL : I.KR, A = h === 'l' ? I.AL : I.AR, HP = h === 'l' ? I.HL : I.HR;
      place(this.seg[h + 'u'], L[S], L[E]);
      place(this.seg[h + 'f'], L[E], L[W]);
      this.elb[h].position.copy(L[E]);
      this.glv[h].position.copy(L[W]);
      this.glv[h].quaternion.setFromUnitVectors(UP, _v.subVectors(L[W], L[E]).normalize());
      place(this.leg[h + 'u'], L[HP], L[K]);
      place(this.leg[h + 'f'], L[K], L[A]);
      this.knee[h].position.copy(L[K]);
      this.foot[h].position.set(L[A].x, L[A].y - 0.04, L[A].z + 0.05);
    });
    this.shadow.position.set(L[I.P].x, 0.015, L[I.P].z);
  }

  update(dt) {
    dt = Math.max(0, Math.min(dt, 0.05));
    if (dt === 0) return;
    if (!this.started) { this.lastX = this.root.position.x; this.started = true; }
    this.clock += dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    this.stagger = Math.max(0, this.stagger - dt);
    this.limp = Math.max(0, this.limp - 2.2 * dt);
    this.grace = Math.max(0, this.grace - dt);
    this.counter = Math.max(0, this.counter - dt);
    this.brainK *= Math.exp(-3 * dt);
    this.brain.position.set(Math.sin(this.clock * 34) * 0.014 * this.brainK, 0.2 + Math.sin(this.clock * 28) * 0.01 * this.brainK, 0);

    // Balance: compare the real centre of mass with where the muscles want it
    let err = 0;
    if (this.phys && !this.kinematic && !this.down) {
      let cx = 0, tx = 0, mass = 0;
      for (const [k, w] of COM_IDS) { cx += this.P[k].x.x * w; tx += this.P[k].tgt.x * w; mass += w; }
      err = ((cx - tx) / mass) * this.dir + this.vx * this.dir * 0.05;
    }
    this.err += (err - this.err) * Math.min(1, dt * 20);
    let catchV = 0;
    if (!this.down && Math.abs(this.err) > 0.07) catchV = clamp(this.err * this.dir * 9, -3.5, 3.5);   // take a catching step
    if (this.err < -0.09 || this.err > 0.22) this.stagger = Math.max(this.stagger, 0.22);            // off balance: cannot attack

    const strT = this.down ? 1 : (1 - this.limp) * (0.7 + 0.3 * this.stamina / 100);
    this.str += (strT - this.str) * Math.min(1, dt * 14);
    if (this.down) {
      this.dT += dt;
      const t = this.dT, m = this.mus;
      m.head = clamp(1 - t / 0.05, 0, 1);
      m.arms = t < 0.05 ? 1 : clamp(1 - (t - 0.05) / 0.1, 0, 1);
      m.torso = t < 0.04 ? 1 : clamp(1 - (t - 0.04) / 0.2, 0, 1);
      m.legs = t < 0.12 ? 1 : clamp(1 - (t - 0.12) / 0.25, 0, 1);
    } else if (this.rise < 1) {
      this.rise = Math.min(1, this.rise + dt / 1.4);
      const r = smooth(this.rise), m = this.mus;
      m.head = r; m.arms = r; m.torso = r; m.legs = r;
    }

    // Movement with momentum: speed builds up and bleeds off; lunges and catching steps add real velocity
    const dz = (this.root.position.x - this.lastX) * this.dir;
    this.lastX = this.root.position.x;
    if (this.down) this.vx *= Math.exp(-3 * dt);
    else {
      const want = this.desiredV + catchV;
      const rate = Math.abs(this.vx) > 2.6 ? 9 : 14;
      this.vx += clamp(want - this.vx, -rate * dt, rate * dt);
    }
    this.root.position.x += this.vx * dt;
    const fv = this.vx * this.dir;

    // Footwork: feet stay planted on the canvas and step when the body gets ahead of them
    const F = this.ft;
    const look = clamp(fv * 0.08, -0.1, 0.2);
    const ideal = { l: 0.32 + look, r: -0.22 + look };
    ['l', 'r'].forEach(h => { if (F[h].t >= 1) F[h].z -= dz; });
    if (!this.down && F.l.t >= 1 && F.r.t >= 1) {
      const el = Math.abs(F.l.z - ideal.l), er = Math.abs(F.r.z - ideal.r);
      if (Math.max(el, er) > (catchV !== 0 ? 0.18 : 0.3)) {
        const h = el > er ? 'l' : 'r';
        F[h].from = F[h].z;
        F[h].to = ideal[h] + Math.sign(fv) * 0.1;
        F[h].t = 0;
      }
    }
    ['l', 'r'].forEach(h => {
      const f = F[h];
      if (f.t < 1) { f.t = Math.min(1, f.t + dt / 0.2); f.z = mix(f.from, f.to, smooth(f.t)); f.y = Math.sin(Math.PI * f.t) * 0.12; }
      else f.y = 0;
    });

    this.leanS.t = this.leanT; this.crouchS.t = this.crouchT;
    this.leanS.step(dt); this.crouchS.step(dt);
    this.lean = this.leanS.x;
    this.crouch = clamp(this.crouchS.x, -0.2, 1.2);
    // Ali pull-back and Dempsey roll: body leans back, or ducks low and forward
    this.dodgeBackS.t = this.dodge === 'back' ? 1 : 0;
    this.dodgeRollS.t = this.dodge === 'roll' ? 1 : 0;
    this.dodgeBackS.step(dt); this.dodgeRollS.step(dt);
    this.back = clamp(this.dodgeBackS.x, -0.2, 1.2);
    this.roll = clamp(this.dodgeRollS.x, -0.2, 1.2);

    // Punch timeline: the whole body throws the punch - it charges, hips fire, shoulders follow, weight drives forward
    const rest = this.blocking ? this.guard : this.rest;
    const targets = { l: poseHand(rest, 1, this), r: poseHand(rest, -1, this) };
    targets.l.y -= 0.12 * this.back; targets.r.y -= 0.12 * this.back;       // hands drop when leaning back
    targets.l.x -= 0.05 * this.roll; targets.r.x += 0.05 * this.roll;       // gloves tuck in during the roll
    let tw = 0, striking = false, dip = 0, drive = 0, pType = null, prNow = 0;
    const p = this.punch;
    if (p) {
      p.t += dt;
      const pr = p.t / p.D;
      if (pr >= 1) {
        this.lastPunch = p;
        this.punch = null;
      } else {
        if (!p.lunged && pr >= p.W) { p.lunged = true; this.vx += this.dir * LUNGE[p.type]; }
        p.canNext = pr > 0.75;
        const h = p.side === 1 ? 'l' : 'r';
        tw = punchTarget(p, pr, targets[h].clone(), this, targets[h]);
        striking = true;
        pType = p.type;
        prNow = pr;
        drive = pr < p.W ? -0.3 * smooth(pr / p.W) : pr < p.H ? mix(-0.3, 1, smooth((pr - p.W) / (p.E - p.W))) : Math.max(0, 1 - smooth((pr - p.H) / (1 - p.H)));
        if (p.type === 'uppercut') dip = Math.sin(pr * Math.PI) * 0.1;
        else if (p.type === 'hook' || p.type === 'overhand') dip = 0.08 * (pr < p.W ? smooth(pr / p.W) : Math.max(0, 1 - (pr - p.W) / 0.15));
      }
    }

    this.twistS.t = tw; this.twistS.step(dt);
    this.hipS.t = tw * 0.55; this.hipS.step(dt);
    const lunge = striking ? Math.max(0, drive) * (pType === 'jab' ? 0.12 : 0.18) : 0;
    this.pitchS.t = (this.down ? 0 : clamp(fv * 0.035, -0.12, 0.15)) + lunge - 0.55 * this.back + 0.5 * this.roll; this.pitchS.step(dt);
    this.rollS.t = 0; this.rollS.step(dt);
    const pz = (striking ? drive * PUSHZ[pType] : 0) - 0.12 * this.back + 0.1 * this.roll;

    // Animated pose = the targets the muscles pull toward
    const bounce = this.down ? 0 : Math.sin(this.clock * 7) * 0.012;
    const sway = this.down ? 0 : Math.sin(this.clock * 3.5) * 0.012;
    const hipY = 0.86 - (this.crouch * 0.3 + dip) + bounce;
    const T = this.torso, tl = this.tl;
    T.rotation.set(this.pitchS.x, STANCE + this.twistS.x, -this.lean * 0.45 + this.rollS.x);
    T.position.set(sway, hipY, pz).add(_o.set(0, 0.09, 0).applyQuaternion(T.quaternion));
    T.updateMatrix();
    const hipYaw = STANCE * 0.5 + this.hipS.x, hc = Math.cos(hipYaw) * 0.1, hz = Math.sin(hipYaw) * 0.1;
    tl[I.P].set(sway, hipY, pz);
    tl[I.HL].set(sway + hc, hipY, pz - hz);
    tl[I.HR].set(sway - hc, hipY, pz + hz);
    tl[I.C].set(0, 0.4, 0).applyMatrix4(T.matrix);
    tl[I.N].set(0, 0.64, 0).applyMatrix4(T.matrix);
    tl[I.H].set(0, 0.78, 0.01).applyMatrix4(T.matrix);
    tl[I.SL].set(0.28, 0.46, 0).applyMatrix4(T.matrix);
    tl[I.SR].set(-0.28, 0.46, 0).applyMatrix4(T.matrix);

    ['l', 'r'].forEach(h => {
      const side = h === 'l' ? 1 : -1;
      const S = h === 'l' ? I.SL : I.SR, E = h === 'l' ? I.EL : I.ER, W = h === 'l' ? I.WL : I.WR;
      const K = h === 'l' ? I.KL : I.KR, A = h === 'l' ? I.AL : I.AR, HP = h === 'l' ? I.HL : I.HR;
      const hs = this.handS[h];
      hs.t.copy(targets[h]);
      const hot = striking && p.side === side;
      hs.k = hot ? 900 : 260;
      hs.d = hot ? 50 : 26;
      this.P[W].s = hot ? 95 : 30;
      hs.step(dt);
      const dirS = _p.subVectors(hs.p, tl[S]).normalize();
      const wrist = hs.p.clone().addScaledVector(dirS, -GC);
      // Hooks and overhands throw the elbow out and up, so the arm swings like a lever instead of folding down
      const ek = hot && (pType === 'hook' || pType === 'overhand') ? smooth((prNow - 0.05) / 0.3) * (1 - smooth((prNow - p.H) / 0.25)) : 0;
      const arm = bend(tl[S], wrist, ARM, ARM, new V3(side * (0.6 + 0.5 * ek), -1 + 1.6 * ek, -0.3 + 0.15 * ek));
      tl[E].copy(arm.mid);
      tl[W].copy(arm.end);
      const f = F[h];
      const heel = h === 'r' && striking && pType !== 'jab' ? Math.max(0, drive) * 0.06 : 0;   // rear heel lifts as the hips turn
      const leg = bend(tl[HP], new V3(f.x, 0.09 + f.y + heel, f.z), LEG, LEG, new V3(side * 0.15, 0, 1));
      tl[K].copy(leg.mid);
      tl[A].copy(leg.end);
    });

    // Muscles pull the simulated skeleton toward that pose, then the model is dressed on the skeleton
    this.root.updateMatrixWorld(true);
    const mw = this.root.matrixWorld;
    for (let i = 0; i < this.P.length; i++) this.P[i].tgt.copy(tl[i]).applyMatrix4(mw);
    if (!this.phys || this.kinematic) {
      for (const q of this.P) { q.x.copy(q.tgt); q.v.set(0, 0, 0); }
      this.phys = true;
    } else {
      this.simulate(dt);
    }
    this.render();
  }

  pointWorld(name, out) { return this.pts[name].getWorldPosition(out); }

  // Call after the world matrices are up to date: measures real glove speed
  trackGloves(dt) {
    ['l', 'r'].forEach(h => {
      this.gc[h].getWorldPosition(_p);
      if (this.tracked) this.gvel[h].lerp(_v.subVectors(_p, this.gpos[h]).divideScalar(Math.max(dt, 0.001)), 0.6);
      this.gpos[h].copy(_p);
    });
    this.tracked = true;
  }

  snapshot() {
    const out = [];
    this.root.traverse(o => out.push(o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z));
    return new Float32Array(out);
  }

  restore(a) {
    let i = 0;
    this.root.traverse(o => {
      o.position.set(a[i], a[i + 1], a[i + 2]);
      o.quaternion.set(a[i + 3], a[i + 4], a[i + 5], a[i + 6]);
      o.scale.set(a[i + 7], a[i + 8], a[i + 9]);
      i += 10;
    });
  }
}
