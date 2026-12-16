import * as THREE from 'three';
import { GUARD_PRESETS, clonePose } from '../data/guardStyles.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const ease = u => 1 - (1 - u) * (1 - u);
const L1 = 0.34, L2 = 0.34;
const _d = new V3();

function limb(mat, r) { const m = new THREE.Mesh(CYL, mat); m.userData.r = r; return m; }

function place(m, a, b) {
  _d.subVectors(b, a);
  const len = Math.max(_d.length(), 0.001);
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.quaternion.setFromUnitVectors(UP, _d.normalize());
  m.scale.set(m.userData.r, len, m.userData.r);
}

// Two-bone arm: returns the elbow and the (reach-limited) hand position
function arm(s, h, pole) {
  const d = new V3().subVectors(h, s);
  const dist = THREE.MathUtils.clamp(d.length(), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.01);
  const dir = d.normalize();
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const hgt = Math.sqrt(Math.max(L1 * L1 - a * a, 0));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { e: s.clone().addScaledVector(dir, a).addScaledVector(p, hgt), hand: s.clone().addScaledVector(dir, dist) };
}

// Hand path for each punch; u goes 0 -> 1 on the way out. Positions are in the fighter's own space (forward = +Z)
function curve(type, side, u, f) {
  const e = ease(u), ox = f.lean * 0.2, oy = -f.crouch * 0.28;
  switch (type) {
    case 'jab': return { x: side * 0.1 + ox, y: 1.62 + oy, z: 0.28 + 0.56 * e, twist: -side * 0.12 * u };
    case 'cross': return { x: side * 0.03 + ox, y: 1.6 + oy, z: 0.22 + 0.62 * e, twist: -side * 0.55 * u };
    case 'hook': return { x: side * 0.5 * (1 - u) + ox, y: 1.58 + oy, z: 0.3 + 0.34 * Math.sin(u * Math.PI * 0.75), twist: -side * 0.6 * u };
    case 'uppercut': return { x: side * 0.1 + ox, y: 1.0 + 0.62 * e + oy, z: 0.3 + 0.3 * e, twist: -side * 0.4 * u };
    default: return { x: side * 0.45 * (1 - u) + ox, y: 1.95 - 0.4 * u + oy, z: 0.2 + 0.5 * e, twist: -side * 0.65 * u };
  }
}

// pose: x = inward, y = drop, z = forward (0-100 each)
function poseHand(pose, side, f) {
  return new V3(side * (0.4 - pose.x * 0.0035) + f.lean * 0.2, 1.72 - pose.y * 0.0067 - f.crouch * 0.28, 0.18 + pose.z * 0.0045);
}

export class Fighter {
  constructor({ skin = '#c68642', guard, accessories = [], stats, trunks = 0xd6372f, glove = 0xd6372f } = {}) {
    this.stats = stats || { power: 50, speed: 50, defense: 50, stamina: 50 };
    this.rest = clonePose(GUARD_PRESETS.standard.pose);
    this.guard = guard || clonePose(GUARD_PRESETS.standard.pose);
    this.hp = 100;
    this.stamina = 100;
    this.lean = this.leanT = this.crouch = this.crouchT = this.twist = this.stagger = this.walk = this.koT = 0;
    this.blocking = false;
    this.punch = null;
    this.down = false;
    this.dashT = 0; this.dashV = 0; this.dashCd = 0;
    this.onPeak = null;

    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.8, ...o });
    this.skinMat = std(skin);
    const gloveMat = std(accessories.includes('goldgloves') ? 0xe0ad45 : glove);
    const dark = std(0x1a1410);
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.torso = new THREE.Group();
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.35, 4, 8), this.skinMat);
    chest.scale.set(1.25, 1, 0.75);
    chest.position.y = 0.3;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), this.skinMat);
    head.position.set(0, 0.78, 0.02);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.147, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    hair.position.set(0, 0.79, 0.015);
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.28), std(trunks));
    shorts.position.y = -0.1;
    this.torso.add(chest, head, hair, shorts);
    if (accessories.includes('belt')) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.3), std(0xe0ad45, { metalness: 0.6 }));
      belt.position.y = 0.04;
      this.torso.add(belt);
    }
    if (accessories.includes('headband')) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 6, 14), std(0xf1f2ee));
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.83, 0.02);
      this.torso.add(band);
    }
    this.body.add(this.torso);

    this.seg = { lu: limb(this.skinMat, 0.055), lf: limb(this.skinMat, 0.05), ru: limb(this.skinMat, 0.055), rf: limb(this.skinMat, 0.05) };
    this.gl = { l: new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), gloveMat), r: new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), gloveMat) };
    this.legs = { l: limb(this.skinMat, 0.08), r: limb(this.skinMat, 0.08) };
    this.feet = { l: new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.26), dark), r: new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.26), dark) };
    [...Object.values(this.seg), ...Object.values(this.gl), ...Object.values(this.legs), ...Object.values(this.feet)].forEach(m => this.body.add(m));

    this.hands = { l: poseHand(this.rest, 1, this), r: poseHand(this.rest, -1, this) };
  }

  startPunch(type, side, dur) { this.punch = { type, side, D: dur, t: 0, hit: false, canNext: false }; }

  update(dt, vz = 0) {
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
        this.punch = null;
      } else {
        u = pr < 0.5 ? pr * 2 : 2 - pr * 2;
        strike = curve(p.type, p.side, u, this);
        p.canNext = pr > 0.8;
        if (!p.hit && pr >= 0.5) { p.hit = true; if (this.onPeak) this.onPeak(p); }
      }
    }
    this.twist += ((strike ? strike.twist : 0) - this.twist) * (1 - Math.exp(-25 * dt));
    if (this.down) {
      this.koT = Math.min(1, this.koT + dt * 2);
      this.body.rotation.x = -this.koT * 1.45;
      this.body.position.y = this.koT * 0.12;
    }

    const s = this.stagger / 0.3;
    const sag = this.crouch * 0.28 + (p && p.type === 'uppercut' ? 0.1 * (1 - u) : 0);
    const T = this.torso;
    T.position.set(this.lean * 0.2, 1.12 - sag, -s * 0.1);
    T.rotation.set(-s * 0.35, this.twist, -this.lean * 0.25);
    T.updateMatrix();
    const sh = { l: new V3(0.24, 0.42, 0).applyMatrix4(T.matrix), r: new V3(-0.24, 0.42, 0).applyMatrix4(T.matrix) };

    const pose = this.blocking ? this.guard : this.rest;
    ['l', 'r'].forEach(h => {
      const side = h === 'l' ? 1 : -1;
      const target = poseHand(pose, side, this);
      let kk = 14;
      if (strike && p.side === side) { target.set(strike.x, strike.y, strike.z); kk = 45; }
      this.hands[h].lerp(target, 1 - Math.exp(-kk * dt));
      const { e, hand } = arm(sh[h], this.hands[h], new V3(side * 0.6, -1, -0.3));
      place(this.seg[h + 'u'], sh[h], e);
      place(this.seg[h + 'f'], e, hand);
      this.gl[h].position.copy(hand);
    });

    this.walk += vz * dt * 5;
    const sw = Math.sin(this.walk) * 0.12 * Math.min(1, Math.abs(vz));
    const hipY = 0.98 - this.crouch * 0.25;
    const fl = new V3(0.17, 0.04, 0.28 + sw), fr = new V3(-0.19, 0.04, -0.22 - sw);
    place(this.legs.l, new V3(0.12, hipY, 0), new V3(fl.x, 0.1, fl.z));
    place(this.legs.r, new V3(-0.12, hipY, 0), new V3(fr.x, 0.1, fr.z));
    this.feet.l.position.copy(fl);
    this.feet.r.position.copy(fr);
  }
}
