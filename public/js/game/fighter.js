import * as THREE from 'three';
import { GUARD_PRESETS, clonePose } from '../data/guardStyles.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const SPH = new THREE.SphereGeometry(1, 16, 12);
const ease = u => 1 - (1 - u) * (1 - u);
const ARM = 0.34, LEG = 0.46, STANCE = -0.55;
const _d = new V3(), _p = new V3(), _v = new V3();

const blob = (geo, mat, sx, sy, sz, x, y, z) => {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
};
const taper = (mat, rStart, rEnd) => new THREE.Mesh(new THREE.CylinderGeometry(rEnd, rStart, 1, 12), mat);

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
  const dist = THREE.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const dir = d.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { mid: s.clone().addScaledVector(dir, a).addScaledVector(p, h), end: s.clone().addScaledVector(dir, dist) };
}

// Glove-centre path for each punch (fighter space, forward = +Z). u goes 0 -> 1 on the way out.
function curve(type, side, u, f) {
  const e = ease(u), ox = f.lean * 0.3, oy = -f.crouch * 0.3;
  switch (type) {
    case 'jab': return { x: side * 0.1 + ox, y: 1.64 + oy, z: 0.3 + 0.6 * e, twist: -side * 0.12 * u };
    case 'cross': return { x: side * 0.03 + ox, y: 1.62 + oy, z: 0.24 + 0.68 * e, twist: -side * 0.55 * u };
    case 'hook': return { x: side * 0.5 * (1 - u) + ox, y: 1.6 + oy, z: 0.3 + 0.4 * Math.sin(u * Math.PI * 0.75), twist: -side * 0.6 * u };
    case 'uppercut': return { x: side * 0.1 + ox, y: 1.0 + 0.66 * e + oy, z: 0.3 + 0.36 * e, twist: -side * 0.4 * u };
    default: return { x: side * 0.45 * (1 - u) + ox, y: 1.98 - 0.4 * u + oy, z: 0.2 + 0.6 * e, twist: -side * 0.65 * u };
  }
}

// pose: x = inward, y = drop, z = forward (0-100 each)
function poseHand(pose, side, f) {
  return new V3(side * (0.4 - pose.x * 0.0035) + f.lean * 0.3, 1.72 - pose.y * 0.0067 - f.crouch * 0.3, 0.18 + pose.z * 0.0045);
}

export class Fighter {
  constructor({ skin = '#c68642', guard, accessories = [], stats, trunks = 0xd6372f, glove = 0xd6372f } = {}) {
    this.stats = stats || { power: 50, speed: 50, defense: 50, stamina: 50 };
    this.rest = clonePose(GUARD_PRESETS.standard.pose);
    this.guard = guard || clonePose(GUARD_PRESETS.standard.pose);
    this.hp = 100;
    this.stamina = 100;
    this.dir = 1;
    this.lean = this.leanT = this.crouch = this.crouchT = this.twist = this.stagger = this.walk = this.koT = this.clock = 0;
    this.blocking = false;
    this.punch = null;
    this.lastPunch = null;
    this.down = false;
    this.dashT = 0; this.dashV = 0; this.dashCd = 0;
    this.tracked = false;
    this.gpos = { l: new V3(), r: new V3() };
    this.gvel = { l: new V3(), r: new V3() };

    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, ...o });
    this.skinMat = std(skin);
    const gloveMat = std(accessories.includes('goldgloves') ? 0xe0ad45 : glove, { roughness: 0.4 });
    const dark = std(0x15110e), white = std(0xf1f2ee), shortsMat = std(trunks);

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const B = this.body;

    // Torso: abdomen, chest, shoulders, neck, shorts
    const T = this.torso = new THREE.Group();
    T.add(
      blob(SPH, this.skinMat, 0.19, 0.2, 0.14, 0, 0.14, 0),
      blob(SPH, this.skinMat, 0.27, 0.25, 0.17, 0, 0.4, 0),
      blob(SPH, this.skinMat, 0.1, 0.1, 0.1, 0.28, 0.46, 0),
      blob(SPH, this.skinMat, 0.1, 0.1, 0.1, -0.28, 0.46, 0)
    );
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 10), this.skinMat);
    neck.position.y = 0.6;
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.28, 14), shortsMat);
    shorts.scale.z = 0.8; shorts.position.y = -0.05;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 14), white);
    band.scale.z = 0.8; band.position.y = 0.09;
    T.add(neck, shorts, band);
    if (accessories.includes('belt')) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.3), std(0xe0ad45, { metalness: 0.6, roughness: 0.3 }));
      belt.position.y = 0.11;
      T.add(belt);
    }

    // Head: skull, jaw, nose, eyes, ears, hair
    const H = this.headG = new THREE.Group();
    H.position.y = 0.64;
    H.add(
      blob(SPH, this.skinMat, 0.115, 0.14, 0.125, 0, 0.14, 0.01),
      blob(SPH, this.skinMat, 0.09, 0.07, 0.1, 0, 0.06, 0.045),
      blob(SPH, this.skinMat, 0.02, 0.025, 0.03, 0, 0.12, 0.135),
      blob(SPH, dark, 0.014, 0.014, 0.014, 0.045, 0.17, 0.12),
      blob(SPH, dark, 0.014, 0.014, 0.014, -0.045, 0.17, 0.12),
      blob(SPH, this.skinMat, 0.02, 0.035, 0.025, 0.12, 0.14, 0),
      blob(SPH, this.skinMat, 0.02, 0.035, 0.025, -0.12, 0.14, 0)
    );
    const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    hair.scale.set(0.122, 0.15, 0.135);
    hair.position.set(0, 0.15, 0.005);
    H.add(hair);
    if (accessories.includes('headband')) {
      const hb = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 6, 16), white);
      hb.rotation.x = Math.PI / 2;
      hb.position.set(0, 0.2, 0.01);
      H.add(hb);
    }
    if (accessories.includes('mouthguard')) H.add(blob(SPH, white, 0.04, 0.012, 0.02, 0, 0.07, 0.11));
    T.add(H);
    B.add(T);

    // Points used for hit detection
    const pt = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    this.pts = { head: pt(H, 0, 0.14, 0.01), chest: pt(T, 0, 0.4, 0), abs: pt(T, 0, 0.14, 0) };

    // Arms
    this.seg = { lu: taper(this.skinMat, 0.058, 0.05), lf: taper(this.skinMat, 0.048, 0.04), ru: taper(this.skinMat, 0.058, 0.05), rf: taper(this.skinMat, 0.048, 0.04) };
    this.elb = { l: blob(SPH, this.skinMat, 0.05, 0.05, 0.05, 0, 0, 0), r: blob(SPH, this.skinMat, 0.05, 0.05, 0.05, 0, 0, 0) };
    const makeGlove = () => {
      const g = new THREE.Group();
      g.add(blob(SPH, gloveMat, 0.095, 0.12, 0.11, 0, 0.09, 0), blob(SPH, gloveMat, 0.04, 0.065, 0.05, 0, 0.06, 0.09));
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.08, 10), white);
      g.add(cuff);
      return g;
    };
    this.glv = { l: makeGlove(), r: makeGlove() };
    this.gc = { l: pt(this.glv.l, 0, 0.09, 0), r: pt(this.glv.r, 0, 0.09, 0) };

    // Legs
    this.leg = { lu: taper(this.skinMat, 0.095, 0.07), lf: taper(this.skinMat, 0.065, 0.048), ru: taper(this.skinMat, 0.095, 0.07), rf: taper(this.skinMat, 0.065, 0.048) };
    this.knee = { l: blob(SPH, this.skinMat, 0.065, 0.065, 0.065, 0, 0, 0), r: blob(SPH, this.skinMat, 0.065, 0.065, 0.065, 0, 0, 0) };
    this.foot = { l: new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.27), dark), r: new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.27), dark) };

    [...Object.values(this.seg), ...Object.values(this.elb), ...Object.values(this.glv), ...Object.values(this.leg), ...Object.values(this.knee), ...Object.values(this.foot)].forEach(m => B.add(m));

    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.015;
    this.root.add(this.shadow);

    this.hands = { l: poseHand(this.rest, 1, this), r: poseHand(this.rest, -1, this) };
  }

  startPunch(type, side, dur) {
    this.punch = { type, side, D: dur, t: 0, hit: false, canNext: false, minDist: Infinity, contact: null };
  }

  update(dt, fv = 0) {
    this.clock += dt;
    const k = 1 - Math.exp(-12 * dt);
    this.lean += (this.leanT - this.lean) * k;
    this.crouch += (this.crouchT - this.crouch) * k;
    this.stagger = Math.max(0, this.stagger - dt);
    if (this.dashCd > 0) this.dashCd -= dt;

    let strike = null, u = 0;
    const p = this.punch;
    if (p) {
      p.t += dt;
      const pr = p.t / p.D;
      if (pr >= 1) {
        this.lastPunch = p;
        this.punch = null;
      } else {
        u = pr < 0.5 ? pr * 2 : 2 - pr * 2;
        strike = curve(p.type, p.side, u, this);
        p.canNext = pr > 0.8;
      }
    }
    this.twist += ((strike ? strike.twist : 0) - this.twist) * (1 - Math.exp(-25 * dt));

    if (this.down) this.koT = Math.min(1, this.koT + dt * 1.1);
    const kk = ease(this.koT);
    this.body.rotation.x = -kk * 1.5;
    this.body.position.y = kk * 0.12;

    const bounce = this.down ? 0 : Math.sin(this.clock * 7) * 0.012;
    const sag = this.crouch * 0.3 + Math.min(1, this.koT * 3) * 0.35 + (p && p.type === 'uppercut' ? 0.1 * (1 - u) : 0);
    const hipY = 0.86 - sag + bounce;
    const s = this.stagger / 0.3;
    const T = this.torso;
    T.position.set(this.lean * 0.3, hipY + 0.09, -s * 0.1);
    T.rotation.set(-s * 0.35, STANCE + this.twist, -this.lean * 0.3);
    T.updateMatrix();
    this.headG.rotation.set(-s * 0.5 - Math.min(1, this.koT * 2) * 0.5, 0, -this.lean * 0.1);

    const sh = { l: new V3(0.28, 0.46, 0).applyMatrix4(T.matrix), r: new V3(-0.28, 0.46, 0).applyMatrix4(T.matrix) };
    const pose = this.blocking ? this.guard : this.rest;
    ['l', 'r'].forEach(h => {
      const side = h === 'l' ? 1 : -1;
      let target = poseHand(pose, side, this), kk2 = 14;
      if (this.down) { target = sh[h].clone().add(new V3(side * 0.32, -0.55, -0.2)); kk2 = 4; }
      else if (strike && p.side === side) { target.set(strike.x, strike.y, strike.z); kk2 = 45; }
      this.hands[h].lerp(target, 1 - Math.exp(-kk2 * dt));
      const gcp = this.hands[h];
      const dirS = _p.subVectors(gcp, sh[h]).normalize();
      const wrist = gcp.clone().addScaledVector(dirS, -0.09);
      const { mid, end } = bend(sh[h], wrist, ARM, ARM, new V3(side * 0.6, -1, -0.3));
      place(this.seg[h + 'u'], sh[h], mid);
      place(this.seg[h + 'f'], mid, end);
      this.elb[h].position.copy(mid);
      this.glv[h].position.copy(end);
      this.glv[h].quaternion.setFromUnitVectors(UP, _v.subVectors(end, mid).normalize());
    });

    const mv = Math.min(1, Math.abs(fv));
    this.walk += fv * dt * 6;
    const sw = Math.sin(this.walk) * 0.16 * mv;
    const lift = { l: Math.max(0, Math.cos(this.walk)) * 0.08 * mv, r: Math.max(0, -Math.cos(this.walk)) * 0.08 * mv };
    const ankle = { l: new V3(0.12, 0.09 + lift.l, 0.32 + sw), r: new V3(-0.22, 0.09 + lift.r, -0.22 - sw) };
    ['l', 'r'].forEach(h => {
      const side = h === 'l' ? 1 : -1;
      const hip = new V3(side * 0.1, hipY, 0);
      const { mid, end } = bend(hip, ankle[h], LEG, LEG, new V3(side * 0.15, 0, 1));
      place(this.leg[h + 'u'], hip, mid);
      place(this.leg[h + 'f'], mid, end);
      this.knee[h].position.copy(mid);
      this.foot[h].position.set(end.x, end.y - 0.05, end.z + 0.05);
    });
    this.shadow.position.x = this.lean * 0.3;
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
