import * as THREE from 'three';
import { GUARD_PRESETS, clonePose } from '../data/guardStyles.js';
import { limbGeo, buildTorso, buildHead, Soft, TORSO_DEFS, HEAD_DEFS } from './body.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const SPH = new THREE.SphereGeometry(1, 24, 16);
const clamp = THREE.MathUtils.clamp;
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a, b, t) => a + (b - a) * t;
const ARM = 0.34, LEG = 0.46, STANCE = -0.55, GC = 0.1, SUB = 1 / 120;
const LUNGE = { jab: 1.0, cross: 1.3, hook: 1.0, uppercut: 0.8, overhand: 1.6 };
const PUSHZ = { jab: 0.12, cross: 0.14, hook: 0.1, uppercut: 0.08, overhand: 0.16 };
// [wind-up ends, body coils back by, glove pulled back by, strike ends, hold ends] (all as a share of the punch time)
const WIND = {
  jab: [0.1, 0.3, 0.1, 0.36, 0.55],
  cross: [0.18, 0.45, 0.16, 0.44, 0.55],
  hook: [0.24, 0.6, 0.26, 0.46, 0.56],
  uppercut: [0.22, 0.5, 0.18, 0.46, 0.56],
  overhand: [0.32, 0.8, 0.36, 0.48, 0.58]
};
const _a = new V3(), _d = new V3(), _p = new V3(), _v = new V3(), _o = new V3(), _u = new V3();
const _l = new V3(), _f = new V3(), _h = new V3(), _g = new V3(), _k = new V3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

// ---- Active ragdoll skeleton -------------------------------------------------
// 16 joints (particles) joined by fixed-length bones, with gravity and floor contact. Soft muscles pull each
// joint toward the animated pose; a balance controller keeps the body over its feet. Joints have real limits:
// elbows and knees only bend the natural way, hips and shoulders only swing so far, the torso is one rigid
// piece and the neck only bends so much. Knockouts are driven falls (see startFall), not a limp flop.
const PN = ['P', 'HL', 'HR', 'C', 'N', 'H', 'SL', 'SR', 'EL', 'ER', 'WL', 'WR', 'KL', 'KR', 'AL', 'AR'];
const I = {};
PN.forEach((n, i) => { I[n] = i; });
export { I };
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
// minimum distances: the neck can only bend so far, elbows and knees can only fold so far
const MINL = [[I.H, I.C, 0.32], [I.H, I.SL, 0.25], [I.H, I.SR, 0.25], [I.SL, I.WL, 0.2], [I.SR, I.WR, 0.2], [I.HL, I.AL, 0.28], [I.HR, I.AR, 0.28]];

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

const blob = (geo, mat, sx, sy, sz, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
};

function place(m, a, b) {
  _d.subVectors(b, a);
  const len = Math.max(_d.length(), 0.001);
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.quaternion.setFromUnitVectors(UP, _d.normalize());
  m.scale.set(1, len, 1);
}

function bend(s, t, l1, l2, pole) {
  const d = new V3().subVectors(t, s);
  const dist = clamp(d.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const dir = d.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { mid: s.clone().addScaledVector(dir, a).addScaledVector(p, h), end: s.clone().addScaledVector(dir, dist) };
}

function curve(type, side, u, f) {
  const e = 1 - (1 - u) * (1 - u), ox = f.lean * 0.3, oy = -f.crouch * 0.3;
  switch (type) {
    case 'jab': return { x: side * 0.1 + ox, y: 1.64 + oy, z: 0.3 + 0.62 * e, twist: -side * 0.45 };
    case 'cross': return { x: side * 0.03 + ox, y: 1.62 + oy, z: 0.24 + 0.7 * e, twist: -side * 0.95 };
    case 'hook': return { x: side * 0.5 * (1 - u) + ox, y: 1.6 + oy, z: 0.3 + 0.42 * Math.sin(u * Math.PI * 0.75), twist: -side * 1.1 };
    case 'uppercut': return { x: side * 0.1 + ox, y: 1.0 + 0.68 * e + oy, z: 0.3 + 0.38 * e, twist: -side * 0.6 };
    default: {
      // Overhand: a looping arc out and over the guard, dropping diagonally onto the side of the head
      const arc = Math.sin(Math.PI * (0.15 + 0.85 * u));
      return { x: side * 0.52 * Math.pow(1 - u, 1.2) + ox, y: 1.58 + 0.34 * arc + oy, z: 0.15 + 0.8 * e, twist: -side * 1.25 };
    }
  }
}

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
    // snap back to guard quickly
    const t = smooth((pr - Hh) / (1 - Hh));
    out.set(full.x, full.y, full.z).lerp(rest, t);
    tw = full.twist * (1 - t);
  }
  return tw;
}

function poseHand(pose, side, f) {
  const q = side === 1 ? pose.l : pose.r;
  return new V3(side * (0.4 - q.x * 0.0035) + f.lean * 0.3, 1.72 - q.y * 0.0067 - f.crouch * 0.3, 0.18 + q.z * 0.0045);
}

export class Fighter {
  constructor({ skin = '#c68642', guard, accessories = [], stats, trunks = 0xd6372f, glove = 0xd6372f, fat = 0.12, tattoo = 0 } = {}) {
    this.stats = stats || { power: 50, speed: 50, defense: 50, stamina: 50 };
    this.rest = clonePose(GUARD_PRESETS.standard.pose);
    this.guard = guard || clonePose(GUARD_PRESETS.standard.pose);
    this.fat = fat;
    this.hp = 100;
    this.stamina = 100;
    this.fwd = new V3(0, 0, 1);
    this.vel = new V3();
    this.want = new V3();
    this.lastX = 0; this.lastZ = 0;
    this.lean = 0; this.leanT = 0; this.crouch = 0; this.crouchT = 0;
    this.dodge = null;
    this.back = 0; this.roll = 0;
    this.counter = 0;
    this.stagger = 0; this.clock = 0; this.dashCd = 0; this.guardCd = 0;
    this.started = false;
    this.blocking = false;
    this.punch = null;
    this.lastPunch = null;
    this.down = false;
    this.tracked = false;
    this.kinematic = false;
    this.phys = false;
    this.str = 1;
    this.limp = 0;
    this.err = 0;
    this.dT = 0;
    this.rise = 1;
    this.grace = 0;
    this.downs = 0;
    this.headDmg = 0;
    this.cutN = 0;
    this.mus = { head: 1, torso: 1, arms: 1, legs: 1 };
    this.rx = null; this.buzzT = 0; this.frozenTl = null; this.fall = null; this.twitch = 0;
    this.kneelT = 0; this.gutT = 0; this.holdT = 0; this.holdMode = 'liver'; this.kneelSide = 1; this.kneel2 = false;
    this.hitK = 0; this.hitDir = new V3(); this.lastD = new V3();
    this.gpos = { l: new V3(), r: new V3() };
    this.gvel = { l: new V3(), r: new V3() };
    this.hvp = new V3(); this.cvp = new V3();

    this.leanS = new Spring(170, 20);
    this.crouchS = new Spring(150, 20);
    this.dodgeBackS = new Spring(120, 16);
    this.dodgeRollS = new Spring(120, 16);
    this.twistS = new Spring(190, 20);
    this.hipS = new Spring(300, 28);
    this.pitchS = new Spring(110, 9);
    this.rollS = new Spring(110, 9);
    this.kneelS = new Spring(90, 14);
    this.gutS = new Spring(90, 14);
    this.holdS = new Spring(120, 16);
    this.ft = {
      l: { x: 0.12, z: 0.32, y: 0, t: 1, from: 0.32, to: 0.32, fromx: 0.12, tox: 0.12 },
      r: { x: -0.22, z: -0.22, y: 0, t: 1, from: -0.22, to: -0.22, fromx: -0.22, tox: -0.22 }
    };

    this.P = PN.map(n => ({ x: new V3(), v: new V3(), pred: new V3(), tgt: new V3(), r: PR[n], s: PS[n], im: IM[n], g: GRP[n], ps: 1 }));
    this.tl = PN.map(() => new V3());
    this.loc = PN.map(() => new V3());
    this.invM = new THREE.Matrix4();

    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
    const phys = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.46, clearcoat: 0.18, clearcoatRoughness: 0.4, ...o });
    this.skinMat = phys(skin);
    this.softMat = phys(skin, { vertexColors: true });
    const gloveMat = std(accessories.includes('goldgloves') ? 0xe0ad45 : glove, { roughness: 0.32, metalness: 0.05 });
    const dark = std(0x15110e), white = std(0xf1f2ee), shortsMat = std(trunks, { roughness: 0.4 }), lipMat = std(0x5a2a2a);

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const B = this.body;

    const T = this.torso = new THREE.Group();
    const tGeo = buildTorso(fat);
    if (tattoo) {
      // ink on the ribs (and the chest) is painted into the skin colours
      const tp = tGeo.attributes.position, tc = tGeo.attributes.color;
      for (let i = 0; i < tp.count; i++) {
        const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i);
        let ink = Math.exp(-(((x + 0.17) ** 2) / 0.006 + ((y - 0.28) ** 2) / 0.03)) * (0.45 + 0.4 * Math.sin(y * 55 + x * 25) + 0.15 * Math.sin(z * 90));
        if (tattoo > 1) ink = Math.max(ink, Math.exp(-(((x - 0.09) ** 2) / 0.008 + ((y - 0.42) ** 2) / 0.006)) * (z > 0 ? 0.7 : 0) * (0.6 + 0.4 * Math.sin(x * 90 + y * 40)));
        ink = clamp(ink, 0, 1);
        if (ink > 0.02) { const a = tc.getX(i); tc.setXYZ(i, a * (1 - 0.55 * ink), a * (1 - 0.55 * ink), a * (1 - 0.35 * ink)); }
      }
    }
    this.torsoSoft = new Soft(tGeo, TORSO_DEFS);
    T.add(new THREE.Mesh(tGeo, this.softMat));
    const neck = new THREE.Mesh(limbGeo.neck(), this.skinMat);
    neck.scale.set(1, 0.16, 1); neck.position.y = 0.6;
    T.add(
      neck,
      blob(SPH, this.skinMat, 0.1, 0.105, 0.098, 0.31, 0.47, 0),
      blob(SPH, this.skinMat, 0.1, 0.105, 0.098, -0.31, 0.47, 0),
      blob(SPH, this.skinMat, 0.11, 0.05, 0.07, 0.1, 0.6, -0.02),
      blob(SPH, this.skinMat, 0.11, 0.05, 0.07, -0.1, 0.6, -0.02),
      blob(SPH, this.skinMat, 0.022, 0.03, 0.02, 0.07, 0.585, 0.07),
      blob(SPH, this.skinMat, 0.022, 0.03, 0.02, -0.07, 0.585, 0.07)
    );
    [-1, 1].forEach(s => {
      const c = blob(SPH, this.skinMat, 0.07, 0.009, 0.012, s * 0.09, 0.545, 0.1);
      c.rotation.z = -s * 0.16;
      T.add(c, blob(SPH, this.skinMat, 0.03, 0.02, 0.03, s * 0.17, -0.02, 0.04));
    });
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.225, 0.28, 24), shortsMat);
    shorts.scale.z = 0.68; shorts.position.y = -0.05;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 24), white);
    band.scale.z = 0.68; band.position.y = 0.09;
    T.add(shorts, band);
    [-1, 1].forEach(s => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.25, 0.14), white);
      stripe.position.set(s * 0.2, -0.05, 0);
      stripe.rotation.z = s * 0.16;
      T.add(stripe);
    });
    if (accessories.includes('belt')) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.26), std(0xe0ad45, { metalness: 0.7, roughness: 0.25 }));
      belt.position.y = 0.11;
      T.add(belt);
    }

    const H = this.headG = new THREE.Group();
    H.position.y = 0.64;
    const hGeo = buildHead();
    this.headSoft = new Soft(hGeo, HEAD_DEFS);
    const headMesh = new THREE.Mesh(hGeo, this.softMat);
    headMesh.position.set(0, 0.14, 0.01);
    H.add(headMesh);
    H.add(
      blob(SPH, white, 0.017, 0.012, 0.01, 0.043, 0.175, 0.128),
      blob(SPH, white, 0.017, 0.012, 0.01, -0.043, 0.175, 0.128),
      blob(SPH, dark, 0.008, 0.008, 0.008, 0.043, 0.175, 0.136),
      blob(SPH, dark, 0.008, 0.008, 0.008, -0.043, 0.175, 0.136),
      blob(SPH, dark, 0.03, 0.006, 0.012, 0.045, 0.205, 0.128),
      blob(SPH, dark, 0.03, 0.006, 0.012, -0.045, 0.205, 0.128),
      blob(SPH, lipMat, 0.03, 0.005, 0.008, 0, 0.063, 0.122),
      blob(SPH, this.skinMat, 0.02, 0.035, 0.025, 0.118, 0.14, 0.005),
      blob(SPH, this.skinMat, 0.02, 0.035, 0.025, -0.118, 0.14, 0.005)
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
    if (accessories.includes('mouthguard')) H.add(blob(SPH, white, 0.04, 0.012, 0.02, 0, 0.068, 0.116));

    const cutMat = new THREE.MeshBasicMaterial({ color: 0xa01010 });
    this.cuts = [
      blob(SPH, cutMat, 0.03, 0.007, 0.01, 0.05, 0.2, 0.122),
      blob(SPH, cutMat, 0.026, 0.006, 0.01, -0.075, 0.12, 0.108),
      blob(SPH, cutMat, 0.032, 0.008, 0.01, 0, 0.066, 0.125)
    ];
    this.cutRegion = [3, 2, 0];
    this.cuts.forEach(c => { c.visible = false; H.add(c); });
    T.add(H);
    B.add(T);

    const pt = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    this.pts = { head: pt(H, 0, 0.14, 0.01), chest: pt(T, 0, 0.4, 0), abs: pt(T, 0, 0.14, 0) };

    const limb = geo => new THREE.Mesh(geo, this.skinMat);
    this.seg = { lu: limb(limbGeo.upperArm()), lf: limb(limbGeo.forearm()), ru: limb(limbGeo.upperArm()), rf: limb(limbGeo.forearm()) };
    this.elb = { l: blob(SPH, this.skinMat, 0.048, 0.048, 0.052, 0, 0, 0), r: blob(SPH, this.skinMat, 0.048, 0.048, 0.052, 0, 0, 0) };
    const makeGlove = () => {
      const g = new THREE.Group();
      g.add(blob(SPH, gloveMat, 0.115, 0.14, 0.13, 0, 0.1, 0), blob(SPH, gloveMat, 0.045, 0.075, 0.055, 0, 0.07, 0.1));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.09, 14), white));
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 6, 16), white);
      strap.rotation.x = Math.PI / 2; strap.position.y = 0.06;
      g.add(strap);
      return g;
    };
    this.glv = { l: makeGlove(), r: makeGlove() };
    this.gc = { l: pt(this.glv.l, 0, GC, 0), r: pt(this.glv.r, 0, GC, 0) };

    this.leg = { lu: limb(limbGeo.thigh()), lf: limb(limbGeo.shin()), ru: limb(limbGeo.thigh()), rf: limb(limbGeo.shin()) };
    this.knee = { l: blob(SPH, this.skinMat, 0.066, 0.07, 0.064, 0, 0, 0), r: blob(SPH, this.skinMat, 0.066, 0.07, 0.064, 0, 0, 0) };
    const makeBoot = () => {
      const g = new THREE.Group();
      g.add(blob(SPH, dark, 0.08, 0.06, 0.17, 0, 0, 0), blob(SPH, dark, 0.066, 0.075, 0.066, 0, 0.06, -0.03));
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

  setYaw(y) {
    this.root.rotation.y = y;
    this.fwd.set(Math.sin(y), 0, Math.cos(y));
  }

  faceToward(x, z, dt) {
    if (this.down) return;
    const dx = x - this.root.position.x, dz = z - this.root.position.z;
    if (dx * dx + dz * dz < 1e-4) return;
    let d = Math.atan2(dx, dz) - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.setYaw(this.root.rotation.y + d * (1 - Math.exp(-12 * dt)));
  }

  startPunch(type, side, dur) {
    const w = WIND[type];
    this.punch = { type, side, D: dur, W: w[0], E: w[3], H: w[4], t: 0, hit: false, canNext: false, lunged: false, minDist: Infinity, contact: null, peak: 0, resisted: false };
  }

  pelvisY() { return this.P[I.P].x.y; }
  setSkin(c) { this.skinMat.color.set(c); this.softMat.color.set(c); }

  addCut() {
    if (this.cutN >= this.cuts.length) return;
    this.cuts[this.cutN].visible = true;
    this.headSoft.injure(this.cutRegion[this.cutN], 0, 0.15, 0.7);
    this.cutN++;
  }

  impact(pos, dirVec, dmg, c) {
    const head = c.region === 'head', soft = head ? this.headSoft : this.torsoSoft, obj = head ? this.headG : this.torso;
    obj.updateWorldMatrix(true, false);
    const lp = obj.worldToLocal(_v.copy(pos));
    if (head) { lp.y -= 0.14; lp.z -= 0.01; }
    obj.getWorldQuaternion(_q).invert();
    _u.copy(dirVec).applyQuaternion(_q);
    const mag = clamp(0.4 + dmg * 0.06, 0.4, 1.6) * (c.pt === 'abs' || c.pt === 'chest' ? 1.5 : 1);
    for (let r = 0; r < soft.defs.length; r++) {
      const w = soft.weightAt(r, lp);
      if (w < 0.05) continue;
      soft.v[r].addScaledVector(_u, mag * w);
      if (head) soft.injure(r, dmg * 0.0005 * w, dmg * 0.025 * w, 0);
      else soft.injure(r, 0, dmg * 0.012 * w, 0);
    }
  }

  // The hit pushes the head, neck, chest, shoulders and arms along the real direction of the punch
  hurt(power, vdir) {
    const k = Math.min(1.6, power / 8), P = this.P;
    const d = this.lastD;
    if (vdir && vdir.lengthSq() > 1e-6) d.copy(vdir).normalize(); else d.copy(this.fwd).negate();
    this.hitDir.copy(d);
    this.hitK = Math.max(this.hitK, Math.min(1.4, power / 9));
    P[I.H].v.addScaledVector(d, 3.5 * k); P[I.H].v.y += 0.5 * k;
    P[I.N].v.addScaledVector(d, 2.5 * k);
    P[I.C].v.addScaledVector(d, 2.2 * k);
    P[I.SL].v.addScaledVector(d, 1.6 * k); P[I.SR].v.addScaledVector(d, 1.6 * k);
    P[I.EL].v.addScaledVector(d, 1.5 * k); P[I.ER].v.addScaledVector(d, 1.5 * k);
    P[I.P].v.addScaledVector(d, 0.9 * k);
    const lat = d.x * this.fwd.z + d.z * -this.fwd.x, fr = d.x * this.fwd.x + d.z * this.fwd.z;
    this.twistS.v += lat * 5 * k + (Math.random() - 0.5) * 2 * k;
    this.rollS.v += (Math.random() - 0.5) * 4 * k + lat * 2 * k;
    this.pitchS.v += 2.5 * k * fr - d.y * 2 * k;
    this.limp = Math.max(this.limp, clamp(power / 12, 0.2, 0.85));
  }

  // The attacking arm and shoulder take a kick back when a punch lands
  recoil(d, power) {
    const k = Math.min(1.5, power / 10), P = this.P;
    [I.WL, I.WR, I.EL, I.ER].forEach(i => P[i].v.addScaledVector(d, -1.2 * k));
    P[I.C].v.addScaledVector(d, -0.4 * k);
  }

  react(type, power = 1) {
    if (this.down || this.rx) return;
    if (type === 'sleep') { this.startFall(power); return; }
    if (type === 'buzz') { this.buzzT = 2.5 + 2 * power; return; }
    if (type === 'freeze') {
      this.frozenTl = this.tl.map(v => v.clone());
      this.rx = { type, t: 0, dur: 0.55 + 0.35 * power, power };
    } else if (type === 'stumble') {
      this.rx = { type, t: 0, steps: 3 + (power > 1.4 ? 2 : 0) + Math.floor(Math.random() * 2), next: 0, power };
    } else if (type === 'liver') {
      this.rx = { type, t: 0, ready: false, power };
      this.kneelT = 1; this.kneel2 = Math.random() < 0.4; this.kneelSide = Math.random() < 0.5 ? 1 : -1;
      this.holdT = 1; this.holdMode = 'liver';
      this.stamina = Math.max(0, this.stamina - 30);
    } else if (type === 'gut') {
      this.rx = { type, t: 0, dur: 1.8 + 0.8 * power, power };
      this.gutT = 1; this.holdT = 1; this.holdMode = 'gut';
      this.stamina = Math.max(0, this.stamina - 18);
    }
  }

  // ready for the count: kneeling (liver shot) or the fall has finished
  reactReady() {
    const r = this.rx;
    if (r && r.type === 'liver') return r.ready;
    if (this.down) return !this.fall || this.fall.landed;
    return false;
  }

  tickReactions(dt) {
    const r = this.rx;
    if (r) {
      r.t += dt;
      if (r.type === 'freeze') {
        this.limp = Math.max(this.limp, 0.3); this.stagger = 1;
        // locked up solid, then he goes over like a tree
        if (r.t >= r.dur) { this.rx = null; this.frozenTl = null; this.startFall(r.power * 0.8, false); }
      } else if (r.type === 'stumble') {
        this.limp = Math.max(this.limp, 0.6); this.stagger = Math.max(this.stagger, 0.5);
        r.next -= dt;
        if (r.next <= 0) {
          if (r.steps <= 0) { this.rx = null; this.startFall(r.power * 0.7, true); }
          else {
            r.steps--; r.next = 0.3 + Math.random() * 0.1;
            this.vel.addScaledVector(this.fwd, -(0.9 + Math.random() * 0.8));
            const lat = (Math.random() - 0.5) * 2.6;
            this.vel.x += this.fwd.z * lat; this.vel.z += -this.fwd.x * lat;
            this.rollS.v += (Math.random() - 0.5) * 8;
            const f = this.ft[Math.random() < 0.5 ? 'l' : 'r'];
            f.from = f.z; f.fromx = f.x;
            f.to = f.z + (Math.random() - 0.5) * 0.5; f.tox = f.x + (Math.random() - 0.5) * 0.3;
            f.t = 0;
          }
        }
      } else if (r.type === 'liver') {
        r.ready = r.t > 0.6;
        this.limp = Math.max(this.limp, 0.45); this.stagger = Math.max(this.stagger, 0.6);
      } else if (r.type === 'gut') {
        this.limp = Math.max(this.limp, 0.35); this.stagger = Math.max(this.stagger, 0.5);
        if (r.t >= r.dur) { this.rx = null; this.gutT = 0; this.holdT = 0; }
      }
    }
    if (this.buzzT > 0) {
      this.buzzT -= dt;
      this.limp = Math.max(this.limp, 0.55); this.stagger = Math.max(this.stagger, 0.2);
      this.stamina = Math.max(0, this.stamina - 5 * dt);
    }
  }

  // Knockout: a driven fall, not a limp flop. The head snaps first; the body stays under muscle tone and
  // topples as one stiff piece around his feet in the direction the punch was travelling (arms up in the
  // fencing posture or hanging). He only goes slack when he hits the canvas. A stumble ends in a buckle:
  // the knees give way on the way down.
  startFall(power = 1, buckle = false) {
    if (this.down) return;
    this.down = true;
    this.rx = null; this.frozenTl = null;
    this.kneelT = 0; this.gutT = 0; this.holdT = 0;
    this.dT = 0;
    this.rise = 1;
    this.limp = 0;
    this.dodge = null;
    this.blocking = false;
    this.punch = null;
    this.twitch = 2.2;
    const P = this.P;
    const dd = new V3().copy(this.lastD);
    dd.y = 0;
    if (dd.lengthSq() < 1e-4) dd.copy(this.fwd).negate();
    dd.normalize();
    const p0 = new V3((P[I.AL].x.x + P[I.AR].x.x) / 2, 0, (P[I.AL].x.z + P[I.AR].x.z) / 2);
    this.fall = {
      ang: 0, w: (0.5 + 0.7 * power) * (buckle ? 0.6 : 1), d: dd, axis: new V3().crossVectors(UP, dd).normalize(),
      p0, pivot: p0.clone(), slide: 0.4 + 0.8 * power, t: 0, landed: false, land: 0, fence: Math.random() < 0.55, buckle
    };
    P[I.H].v.addScaledVector(dd, 5 * power); P[I.H].v.y += 1.2;
    P[I.N].v.addScaledVector(dd, 2.5 * power);
  }

  getUp() {
    this.down = false;
    this.rx = null; this.frozenTl = null; this.buzzT = 0; this.fall = null; this.twitch = 0;
    this.kneelT = 0; this.gutT = 0; this.holdT = 0;
    this.rise = 0;
    this.limp = 0.5;
    this.stagger = 1.4;
    this.grace = 1.6;
    this.blocking = false;
    this.root.position.x = clamp(this.P[I.P].x.x, -4.2, 4.2);
    this.root.position.z = clamp(this.P[I.P].x.z, -4.2, 4.2);
    this.lastX = this.root.position.x; this.lastZ = this.root.position.z;
    this.vel.set(0, 0, 0);
    this.ft.l.z = 0.32; this.ft.l.x = 0.12; this.ft.l.t = 1;
    this.ft.r.z = -0.22; this.ft.r.x = -0.22; this.ft.r.t = 1;
  }

  // Joint limits, applied to the predicted joint positions every sub-step
  limits() {
    const P = this.P;
    _l.subVectors(P[I.HL].pred, P[I.HR].pred).normalize();   // his left
    _u.subVectors(P[I.N].pred, P[I.P].pred).normalize();     // up the spine
    _f.crossVectors(_l, _u).normalize();                     // his front

    // Elbows and knees are hinges: they keep bending the way the animated pose bends them
    const hinge = (s, m, e) => {
      const S = P[s].pred, M = P[m].pred, E = P[e].pred;
      _d.subVectors(E, S);
      const L = _d.length();
      if (L < 1e-5) return;
      _d.divideScalar(L);
      _a.subVectors(M, S);
      _o.copy(S).addScaledVector(_d, _a.dot(_d));
      _a.subVectors(M, _o);
      _p.subVectors(P[e].tgt, P[s].tgt);
      const tl = _p.length();
      if (tl < 1e-5) return;
      _p.divideScalar(tl);
      _v.subVectors(P[m].tgt, P[s].tgt);
      _v.addScaledVector(_p, -_v.dot(_p));
      if (_v.lengthSq() < 9e-4) return;
      if (_a.dot(_v) < 0) { M.copy(_o).addScaledVector(_a, -1); P[m].x.copy(M); }
    };
    hinge(I.SL, I.EL, I.WL); hinge(I.SR, I.ER, I.WR);
    hinge(I.HL, I.KL, I.AL); hinge(I.HR, I.KR, I.AR);

    // Hips: the thigh swings between 35 degrees behind and about 115 degrees in front of straight down
    const hip = (hp, k) => {
      const H = P[hp].pred, K = P[k].pred;
      _d.subVectors(K, H);
      const L = _d.length();
      if (L < 1e-5) return;
      _d.divideScalar(L);
      const dx = _d.dot(_l), dy = _d.dot(_u), dz = _d.dot(_f);
      let th = Math.atan2(dz, -dy);
      if (th >= -0.6 && th <= 2.0) return;
      th = clamp(th, -0.6, 2.0);
      const hm = Math.hypot(dy, dz);
      _d.set(0, 0, 0).addScaledVector(_l, dx).addScaledVector(_u, -Math.cos(th) * hm).addScaledVector(_f, Math.sin(th) * hm);
      K.copy(H).addScaledVector(_d, L);
    };
    hip(I.HL, I.KL); hip(I.HR, I.KR);

    // Shoulders: the upper arm cannot go far behind the back
    const shoulder = (s, e) => {
      const S = P[s].pred, E = P[e].pred;
      _d.subVectors(E, S).divideScalar(ARM);
      const df = _d.dot(_f);
      if (df < -0.8) { _d.addScaledVector(_f, -0.8 - df).normalize(); E.copy(S).addScaledVector(_d, ARM); }
    };
    shoulder(I.SL, I.EL); shoulder(I.SR, I.ER);
  }

  simulate(dt) {
    const n = 3, h = dt / n, P = this.P, mus = this.mus;
    const avg = this.down ? (mus.head + mus.torso + mus.arms + mus.legs) / 4 : this.str;
    const frozen = this.rx && this.rx.type === 'freeze';
    const damp = frozen ? 0.5 : 0.96 - 0.17 * avg;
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
      this.limits();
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

  softStep(dt) {
    const H = this.P[I.H], C = this.P[I.C];
    const inv = _q.copy(this.root.quaternion).invert();
    _v.copy(H.v).sub(this.hvp).divideScalar(Math.max(dt, 0.001));
    this.hvp.copy(H.v);
    this.headSoft.step(dt, _v.applyQuaternion(inv));
    _v.copy(C.v).sub(this.cvp).divideScalar(Math.max(dt, 0.001));
    this.cvp.copy(C.v);
    this.torsoSoft.step(dt, _v.applyQuaternion(inv));
    this.headSoft.apply();
    this.torsoSoft.apply();
  }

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
    if (!this.started) { this.lastX = this.root.position.x; this.lastZ = this.root.position.z; this.started = true; }
    this.clock += dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.guardCd > 0) this.guardCd -= dt;
    this.stagger = Math.max(0, this.stagger - dt);
    this.limp = Math.max(0, this.limp - 2.2 * dt);
    this.grace = Math.max(0, this.grace - dt);
    this.counter = Math.max(0, this.counter - dt);
    this.tickReactions(dt);
    const busy = !!this.rx || this.kneelT > 0 || this.gutT > 0;
    const frozen = this.rx && this.rx.type === 'freeze';
    const fwd = this.fwd, leftX = fwd.z, leftZ = -fwd.x;

    let err = 0;
    if (this.phys && !this.kinematic && !this.down && !busy) {
      let cx = 0, cz = 0, tx = 0, tz = 0, mass = 0;
      for (const [k, w] of COM_IDS) { const q = this.P[k]; cx += q.x.x * w; cz += q.x.z * w; tx += q.tgt.x * w; tz += q.tgt.z * w; mass += w; }
      err = ((cx - tx) * fwd.x + (cz - tz) * fwd.z) / mass + (this.vel.x * fwd.x + this.vel.z * fwd.z) * 0.05;
    }
    this.err += (err - this.err) * Math.min(1, dt * 20);
    let catchV = 0;
    if (!this.down && !busy && Math.abs(this.err) > 0.07) catchV = clamp(this.err * 9, -3.5, 3.5);
    if (!busy && (this.err < -0.09 || this.err > 0.22)) this.stagger = Math.max(this.stagger, 0.22);

    const strT = this.down ? 1 : frozen ? 0.6 : (1 - this.limp) * (0.7 + 0.3 * this.stamina / 100);
    this.str += (strT - this.str) * Math.min(1, dt * 14);
    if (this.down) {
      this.dT += dt;
      const fl = this.fall, m = this.mus;
      if (fl) {
        fl.t += dt;
        if (!fl.landed) {
          // inverted pendulum about his feet, started by the punch
          fl.w += 10.9 * Math.sin(Math.max(fl.ang, 0.15)) * dt;
          fl.ang += fl.w * dt;
          fl.pivot.addScaledVector(fl.d, fl.slide * dt);
          fl.slide *= Math.exp(-2 * dt);
          const lowest = Math.min(this.P[I.H].x.y, this.P[I.C].x.y);
          if (fl.ang > 1.3 || (fl.ang > 0.5 && lowest < 0.3)) { fl.landed = true; fl.land = 0; }
        } else fl.land += dt;
        const fade = fl.landed ? clamp(1 - fl.land / 0.4, 0, 1) : 1;
        m.head = fade; m.arms = fade; m.torso = fade;
        m.legs = fl.landed ? clamp(1 - fl.land / 0.55, 0, 1) : 1;
        if (fl.landed && fl.land > 0.3 && this.twitch > 0) {
          this.twitch -= dt;
          if (Math.random() < dt * 3) {
            const q = this.P[[I.EL, I.ER, I.KL, I.KR, I.WL, I.WR][Math.floor(Math.random() * 6)]];
            q.v.x += (Math.random() - 0.5) * 1.2; q.v.y += Math.random() * 0.8; q.v.z += (Math.random() - 0.5) * 1.2;
          }
        }
      }
    } else if (this.rise < 1) {
      this.rise = Math.min(1, this.rise + dt / 1.4);
      const r = smooth(this.rise), m = this.mus;
      m.head = r; m.arms = r; m.torso = r; m.legs = r;
    }

    // Free movement on the ring floor, with momentum
    const px0 = this.root.position.x, pz0 = this.root.position.z;
    const dF = (px0 - this.lastX) * fwd.x + (pz0 - this.lastZ) * fwd.z;
    const dL = (px0 - this.lastX) * leftX + (pz0 - this.lastZ) * leftZ;
    this.lastX = px0; this.lastZ = pz0;
    if (this.down) this.vel.multiplyScalar(Math.exp(-3 * dt));
    else {
      const k = busy ? 0 : (this.buzzT > 0 ? 0.5 : 1);
      _a.set(this.want.x * k + fwd.x * catchV - this.vel.x, 0, this.want.z * k + fwd.z * catchV - this.vel.z);
      const rate = (Math.hypot(this.vel.x, this.vel.z) > 2.6 ? 9 : 14) * dt, len = _a.length();
      if (len > rate) _a.multiplyScalar(rate / len);
      this.vel.x += _a.x; this.vel.z += _a.z;
    }
    this.root.position.x += this.vel.x * dt;
    this.root.position.z += this.vel.z * dt;
    const fv = this.vel.x * fwd.x + this.vel.z * fwd.z, lv = this.vel.x * leftX + this.vel.z * leftZ;

    const F = this.ft;
    const ideal = { l: { x: 0.12 + clamp(lv * 0.08, -0.12, 0.12), z: 0.32 + clamp(fv * 0.08, -0.1, 0.2) }, r: { x: -0.22 + clamp(lv * 0.08, -0.12, 0.12), z: -0.22 + clamp(fv * 0.08, -0.1, 0.2) } };
    ['l', 'r'].forEach(h => { if (F[h].t >= 1) { F[h].z -= dF; F[h].x -= dL; } });
    if (!this.down && !busy && F.l.t >= 1 && F.r.t >= 1) {
      const el = Math.hypot(F.l.z - ideal.l.z, (F.l.x - ideal.l.x) * 0.9), er = Math.hypot(F.r.z - ideal.r.z, (F.r.x - ideal.r.x) * 0.9);
      if (Math.max(el, er) > (catchV !== 0 ? 0.18 : 0.3)) {
        const h = el > er ? 'l' : 'r', f = F[h];
        f.from = f.z; f.fromx = f.x;
        f.to = ideal[h].z + Math.sign(fv) * 0.1; f.tox = ideal[h].x + Math.sign(lv) * 0.06;
        f.t = 0;
      }
    }
    ['l', 'r'].forEach(h => {
      const f = F[h];
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / 0.2);
        const s = smooth(f.t);
        f.z = mix(f.from, f.to, s); f.x = mix(f.fromx, f.tox, s);
        f.y = Math.sin(Math.PI * f.t) * 0.12;
      } else f.y = 0;
    });

    this.leanS.t = this.leanT; this.crouchS.t = this.crouchT;
    this.leanS.step(dt); this.crouchS.step(dt);
    this.lean = this.leanS.x;
    this.crouch = clamp(this.crouchS.x, -0.2, 1.2);
    this.dodgeBackS.t = this.dodge === 'back' ? 1 : 0;
    this.dodgeRollS.t = this.dodge === 'roll' ? 1 : 0;
    this.dodgeBackS.step(dt); this.dodgeRollS.step(dt);
    this.back = clamp(this.dodgeBackS.x, -0.2, 1.2);
    this.roll = clamp(this.dodgeRollS.x, -0.2, 1.2);
    this.kneelS.t = this.kneelT; this.kneelS.step(dt);
    this.gutS.t = this.gutT; this.gutS.step(dt);
    this.holdS.t = this.holdT; this.holdS.step(dt);
    const kn = clamp(this.kneelS.x, 0, 1.1), gt = clamp(this.gutS.x, 0, 1.1), hd = clamp(this.holdS.x, 0, 1.1);

    const rest = this.blocking ? this.guard : this.rest;
    const targets = { l: poseHand(rest, 1, this), r: poseHand(rest, -1, this) };
    targets.l.y -= 0.12 * this.back; targets.r.y -= 0.12 * this.back;
    targets.l.x -= 0.05 * this.roll; targets.r.x += 0.05 * this.roll;
    if (hd > 0.01) {
      const hy = 0.86 - 0.38 * kn - 0.28 * gt + 0.28;
      const hold = this.holdMode === 'liver' ? { l: new V3(0.3, 0.12, 0.5), r: new V3(-0.17, hy, 0.22) } : { l: new V3(0.1, hy, 0.25), r: new V3(-0.1, hy, 0.25) };
      targets.l.lerp(hold.l, Math.min(1, hd)); targets.r.lerp(hold.r, Math.min(1, hd));
    }
    if (this.down && this.fall) {
      // arms go stiff and rise in the fencing posture, or hang
      const fe = this.fall.fence;
      targets.l.set(0.3, fe ? 1.62 : 0.95, fe ? 0.32 : 0.08);
      targets.r.set(-0.3, fe ? 1.62 : 0.95, fe ? 0.32 : 0.08);
    }
    let tw = 0, striking = false, dip = 0, drive = 0, pType = null, prNow = 0;
    const p = this.punch;
    if (p) {
      p.t += dt;
      const pr = p.t / p.D;
      if (pr >= 1) {
        this.lastPunch = p;
        this.punch = null;
      } else {
        if (!p.lunged && pr >= p.W) { p.lunged = true; this.vel.addScaledVector(fwd, LUNGE[p.type]); }
        p.canNext = pr > 0.72;
        const h = p.side === 1 ? 'l' : 'r';
        tw = punchTarget(p, pr, targets[h].clone(), this, targets[h]);
        striking = true;
        pType = p.type;
        prNow = pr;
        drive = pr < p.W ? -0.3 * smooth(pr / p.W) : pr < p.H ? mix(-0.3, 1, smooth((pr - p.W) / (p.E - p.W))) : Math.max(0, 1 - smooth((pr - p.H) / (1 - p.H)));
        if (p.type === 'uppercut') dip = Math.sin(pr * Math.PI) * 0.1;
        else if (p.type === 'hook' || p.type === 'overhand') dip = 0.08 * (pr < p.W ? smooth(pr / p.W) : Math.max(0, 1 - (pr - p.W) / 0.15));
        // the other hand tucks in tight by the chin and pulls back as the punch is thrown
        const oh = p.side === 1 ? 'r' : 'l';
        targets[oh].z -= 0.05 * Math.max(0, drive);
        targets[oh].y += 0.03 * Math.max(0, drive);
      }
    }

    this.twistS.t = tw; this.twistS.step(dt);
    this.hipS.t = tw * 0.55; this.hipS.step(dt);
    const lunge = striking ? Math.max(0, drive) * (pType === 'jab' ? 0.12 : 0.18) : 0;
    const buzzSway = this.buzzT > 0 ? Math.sin(this.clock * 3.3) * 0.08 : 0;
    this.pitchS.t = (this.down ? 0 : clamp(fv * 0.035, -0.12, 0.15)) + lunge - 0.55 * this.back + 0.5 * this.roll + 0.75 * kn + 0.55 * gt + buzzSway;
    this.pitchS.step(dt);
    this.rollS.t = this.buzzT > 0 ? Math.sin(this.clock * 5) * 0.14 : clamp(-lv * 0.03, -0.1, 0.1);
    this.rollS.step(dt);
    const pz = (striking ? drive * PUSHZ[pType] : 0) - 0.12 * this.back + 0.1 * this.roll;

    const bounce = this.down ? 0 : Math.sin(this.clock * 7) * 0.012;
    const sway = this.down ? 0 : Math.sin(this.clock * 3.5) * 0.012;
    const buckle = this.fall && this.fall.buckle ? 0.4 * smooth(this.fall.ang / 0.7) : 0;
    const hipY = 0.86 - (this.crouch * 0.3 + dip) - 0.38 * kn - 0.28 * gt - buckle + bounce;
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
      hs.k = hot ? 1300 : 260;
      hs.d = hot ? 70 : 26;
      this.P[W].s = hot ? 120 : 30;
      hs.step(dt);
      const dirS = _p.subVectors(hs.p, tl[S]).normalize();
      const wrist = hs.p.clone().addScaledVector(dirS, -GC);
      const ek = hot && (pType === 'hook' || pType === 'overhand') ? smooth((prNow - 0.05) / 0.3) * (1 - smooth((prNow - p.H) / 0.25)) : 0;
      const arm = bend(tl[S], wrist, ARM, ARM, new V3(side * (0.6 + 0.5 * ek), -1 + 1.6 * ek, -0.3 + 0.15 * ek));
      tl[E].copy(arm.mid);
      tl[W].copy(arm.end);
      const f = F[h];
      const heel = h === 'r' && striking && pType !== 'jab' ? Math.max(0, drive) * 0.06 : 0;
      let az = f.z, ay = 0.09 + f.y + heel;
      if (kn > 0.01) {
        const downLeg = side === this.kneelSide || this.kneel2, k1 = Math.min(1, kn);
        if (downLeg) { az = mix(az, -0.42, k1); ay = mix(ay, 0.08, k1); }
        else az = mix(az, 0.42, k1);
      }
      const leg = bend(tl[HP], new V3(f.x, ay, az), LEG, LEG, new V3(side * 0.15, 0, 1));
      tl[K].copy(leg.mid);
      tl[A].copy(leg.end);
    });

    // The hit drives the head, neck, chest and shoulders along the punch direction, then recovers
    this.hitK *= Math.exp(-6 * dt);
    if (this.hitK > 0.02 && !this.down) {
      const ld = _o.copy(this.hitDir).applyQuaternion(_q.copy(this.root.quaternion).invert()), k = this.hitK;
      tl[I.H].addScaledVector(ld, 0.13 * k);
      tl[I.N].addScaledVector(ld, 0.08 * k);
      tl[I.C].addScaledVector(ld, 0.05 * k);
      tl[I.SL].addScaledVector(ld, 0.03 * k);
      tl[I.SR].addScaledVector(ld, 0.03 * k);
    }

    if (this.frozenTl) for (let i = 0; i < tl.length; i++) tl[i].copy(this.frozenTl[i]);

    this.root.updateMatrixWorld(true);
    const mw = this.root.matrixWorld;
    for (let i = 0; i < this.P.length; i++) this.P[i].tgt.copy(tl[i]).applyMatrix4(mw);
    if (this.down && this.fall) {
      // the whole pose tips over about his feet
      const fl = this.fall;
      _q.setFromAxisAngle(fl.axis, Math.min(fl.ang, 1.5));
      for (const q of this.P) q.tgt.sub(fl.p0).applyQuaternion(_q).add(fl.pivot);
    }
    if (!this.phys || this.kinematic) {
      for (const q of this.P) { q.x.copy(q.tgt); q.v.set(0, 0, 0); }
      this.phys = true;
    } else {
      this.simulate(dt);
    }
    this.softStep(dt);
    this.render();
  }

  pointWorld(name, out) { return this.pts[name].getWorldPosition(out); }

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
    this.headSoft.getState(out);
    this.torsoSoft.getState(out);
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
    i = this.headSoft.setState(a, i);
    this.torsoSoft.setState(a, i);
    this.headSoft.apply();
    this.torsoSoft.apply();
  }
}
