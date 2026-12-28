import * as THREE from 'three';

// Anatomical body parts built from lofted cross-sections (not cylinders), plus the soft-tissue
// system that makes the face, belly, chest and flanks jiggle, swell and bruise.
const V3 = THREE.Vector3;
const mixf = (a, b, t) => a + (b - a) * t;
const gau = (d2, s) => Math.exp(-d2 / (s * s));
const clamp = THREE.MathUtils.clamp;
const bump = (t, c, w, a) => a * Math.exp(-(((t - c) / w) ** 2));

function table(t, tb) {
  for (let i = 0; i < tb.length - 1; i++) {
    if (t <= tb[i + 1][0]) {
      const u = (t - tb[i][0]) / (tb[i + 1][0] - tb[i][0]);
      return mixf(tb[i][1], tb[i + 1][1], u * u * (3 - 2 * u));
    }
  }
  return tb[tb.length - 1][1];
}

// A tube along Y in [-0.5, 0.5] with an elliptical cross-section that changes along its length
export function loft(fn, n = 16, m = 22) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const s = fn(i / n);
    for (let j = 0; j < m; j++) {
      const a = (j / m) * Math.PI * 2;
      pos.push((s.ox || 0) + s.rx * Math.sin(a), i / n - 0.5, (s.oz || 0) + s.rz * Math.cos(a));
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * m + j, b = i * m + (j + 1) % m, c = (i + 1) * m + j, d = (i + 1) * m + (j + 1) % m;
      idx.push(a, b, c, b, d, c);
    }
  }
  const s0 = fn(0), s1 = fn(1), c0 = pos.length / 3, c1 = c0 + 1;
  pos.push(s0.ox || 0, -0.5, s0.oz || 0, s1.ox || 0, 0.5, s1.oz || 0);
  for (let j = 0; j < m; j++) {
    const j2 = (j + 1) % m;
    idx.push(c0, j2, j, c1, n * m + j, n * m + j2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Limbs: deltoid-to-biceps, brachioradialis, quads and calves are real bulges in the profile
export const limbGeo = {
  upperArm: () => loft(t => { const r = mixf(0.066, 0.047, t) + bump(t, 0.4, 0.22, 0.016); return { rx: r, rz: r * 0.94 }; }, 14, 20),
  forearm: () => loft(t => { const r = mixf(0.052, 0.036, t) + bump(t, 0.22, 0.2, 0.011); return { rx: r, rz: r * 0.9 }; }, 14, 20),
  thigh: () => loft(t => { const r = mixf(0.106, 0.066, t) + bump(t, 0.4, 0.26, 0.018); return { rx: r, rz: r * 0.94 }; }, 16, 22),
  shin: () => loft(t => { const r = mixf(0.068, 0.04, t) + bump(t, 0.24, 0.2, 0.016); return { rx: r, rz: r * 0.92 }; }, 16, 20),
  neck: () => loft(t => ({ rx: mixf(0.07, 0.056, t), rz: mixf(0.064, 0.052, t) }), 6, 18)
};

// Soft-tissue regions: c = centre (geometry space), s = radius, k/c2 = spring stiffness and damping
export const TORSO_DEFS = [
  { name: 'belly', c: [0, 0.1, 0.11], s: 0.12, k: 240, c2: 8 },
  { name: 'chestL', c: [0.11, 0.43, 0.12], s: 0.1, k: 380, c2: 10 },
  { name: 'chestR', c: [-0.11, 0.43, 0.12], s: 0.1, k: 380, c2: 10 },
  { name: 'flankL', c: [0.19, 0.1, 0], s: 0.09, k: 300, c2: 9 },
  { name: 'flankR', c: [-0.19, 0.1, 0], s: 0.09, k: 300, c2: 9 },
  { name: 'liver', c: [-0.15, 0.14, 0.09], s: 0.08, k: 280, c2: 8 }
];
export const HEAD_DEFS = [
  { name: 'jaw', c: [0, -0.095, 0.08], s: 0.075, k: 360, c2: 9 },
  { name: 'cheekL', c: [0.065, -0.03, 0.095], s: 0.055, k: 520, c2: 12 },
  { name: 'cheekR', c: [-0.065, -0.03, 0.095], s: 0.055, k: 520, c2: 12 },
  { name: 'eyeL', c: [0.045, 0.035, 0.105], s: 0.04, k: 560, c2: 13 },
  { name: 'eyeR', c: [-0.045, 0.035, 0.105], s: 0.04, k: 560, c2: 13 },
  { name: 'nose', c: [0, -0.015, 0.125], s: 0.035, k: 600, c2: 14 }
];

// Torso from hips to neck base: V-taper, ribcage, pecs, abs, lats, spine, plus fat on the belly and flanks.
// Vertex colours carry baked shadow in the creases.
export function buildTorso(fat = 0.2) {
  const RX = [[0, 0.2], [0.14, 0.178], [0.3, 0.166 + fat * 0.04], [0.5, 0.19], [0.72, 0.245], [0.88, 0.27], [1, 0.13]];
  const RZ = [[0, 0.12], [0.14, 0.115], [0.3, 0.108 + fat * 0.03], [0.5, 0.12], [0.72, 0.135], [0.88, 0.112], [1, 0.09]];
  const geo = loft(t => ({ rx: table(t, RX), rz: table(t, RZ) }), 30, 40);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3).fill(1);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const y = -0.09 + (p.getY(i) + 0.5) * 0.71;
    const front = z > 0 ? 1 : 0, back = 1 - front, sx = x < 0 ? -1 : 1, ax = Math.abs(x);
    let dz = 0, dx = 0, groove = 0;
    dz += 0.022 * gau((ax - 0.11) ** 2 + (y - 0.43) ** 2, 0.075) * front;                                  // pecs
    groove += 0.006 * gau((y - 0.372) ** 2, 0.014) * (ax < 0.17 ? 1 : 0) * front;                          // pec line
    if (y < 0.31 && y > -0.03 && ax < 0.11) {                                                               // abs
      groove += 0.006 * gau(x * x, 0.012) * front;
      [0.045, 0.115, 0.185, 0.255].forEach(y0 => { groove += 0.005 * gau((y - y0) ** 2, 0.012) * front; });
    }
    dx += sx * 0.006 * Math.max(0, Math.sin(y * 150)) * gau((ax - 0.19) ** 2, 0.06) * gau((y - 0.32) ** 2, 0.1);   // ribs
    dx += sx * 0.022 * gau((y - 0.38) ** 2, 0.1) * back * gau((ax - 0.2) ** 2, 0.12);                       // lats
    const spine = 0.006 * gau(x * x, 0.012) * back;
    dz += fat * 0.04 * gau((y - 0.07) ** 2, 0.09) * gau(x * x, 0.15) * front;                               // belly
    dx += sx * fat * 0.03 * gau((y - 0.1) ** 2, 0.08);                                                      // love handles
    p.setXYZ(i, x + dx, y, z + dz - groove + spine);
    const ao = 1 - clamp((groove + spine) * 26, 0, 0.38);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

// Head centred on the origin (front = +Z): skull, brow ridge, cheekbones, nose, sockets, lips and chin
export function buildHead() {
  const geo = new THREE.SphereGeometry(1, 48, 32), p = geo.attributes.position;
  const col = new Float32Array(p.count * 3).fill(1);
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    let X = ux * 0.115, Y = uy * 0.14, Z = uz * 0.125;
    if (uy < -0.05) { const k = clamp(-uy - 0.05, 0, 1); X *= 1 - 0.3 * k; Y *= 1 + 0.08 * k; }
    const f = uz > 0 ? clamp(uz * 1.5, 0, 1) : 0;
    let dZ = 0;
    dZ += 0.018 * gau(X * X + (Y + 0.118) ** 2, 0.04);
    dZ += 0.009 * gau((Math.abs(X) - 0.066) ** 2 + Y * Y, 0.04);
    dZ += 0.013 * gau((Y - 0.058) ** 2, 0.026) * (Math.abs(X) < 0.095 ? 1 : 0.3);
    dZ += 0.032 * gau(X * X * 3 + (Y + 0.012) ** 2, 0.032);
    dZ += 0.012 * gau(X * X + (Y + 0.045) ** 2, 0.02);
    dZ += 0.005 * gau(X * X * 0.6 + (Y + 0.092) ** 2, 0.02);
    const sock = 0.009 * gau((Math.abs(X) - 0.043) ** 2 + (Y - 0.035) ** 2, 0.022);
    const mouth = 0.004 * gau((Y + 0.077) ** 2, 0.008) * (Math.abs(X) < 0.03 ? 1 : 0.4);
    Z += (dZ - sock - mouth) * f;
    p.setXYZ(i, X, Y, Z);
    const ao = 1 - clamp((sock + mouth) * 28 * f, 0, 0.4);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

// Spring-driven soft tissue on top of a mesh: each region wobbles, can swell, bruise and bleed
export class Soft {
  constructor(geo, defs) {
    this.geo = geo;
    this.defs = defs;
    const n = geo.attributes.position.count;
    this.n = n;
    this.base = new Float32Array(geo.attributes.position.array);
    this.nrm = new Float32Array(geo.attributes.normal.array);
    this.col0 = new Float32Array(geo.attributes.color.array);
    this.w = defs.map(d => {
      const w = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const dx = this.base[i * 3] - d.c[0], dy = this.base[i * 3 + 1] - d.c[1], dz = this.base[i * 3 + 2] - d.c[2];
        w[i] = gau(dx * dx + dy * dy + dz * dz, d.s);
      }
      return w;
    });
    this.x = defs.map(() => new V3());
    this.v = defs.map(() => new V3());
    this.swell = defs.map(() => 0);
    this.bruise = defs.map(() => 0);
    this.bleed = defs.map(() => 0);
    this.dirty = true;
  }

  weightAt(i, p) {
    const d = this.defs[i], dx = p.x - d.c[0], dy = p.y - d.c[1], dz = p.z - d.c[2];
    return gau(dx * dx + dy * dy + dz * dz, d.s);
  }

  step(dt, a) {
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (let r = 0; r < this.defs.length; r++) {
        const d = this.defs[r], x = this.x[r], v = this.v[r];
        v.x += (-d.k * x.x - d.c2 * v.x - 0.02 * a.x) * h;
        v.y += (-d.k * x.y - d.c2 * v.y - 0.02 * a.y) * h;
        v.z += (-d.k * x.z - d.c2 * v.z - 0.02 * a.z) * h;
        x.x += v.x * h; x.y += v.y * h; x.z += v.z * h;
        const m = Math.hypot(x.x, x.y, x.z);
        if (m > 0.05) x.multiplyScalar(0.05 / m);
      }
    }
  }

  injure(r, swell, bruise, bleed) {
    this.swell[r] = Math.min(0.03, this.swell[r] + swell);
    this.bruise[r] = Math.min(1, this.bruise[r] + bruise);
    this.bleed[r] = Math.min(1, this.bleed[r] + bleed);
    this.dirty = true;
  }

  apply() {
    const pos = this.geo.attributes.position.array, R = this.defs.length, n = this.n;
    for (let i = 0; i < n; i++) {
      let ox = 0, oy = 0, oz = 0, sw = 0;
      for (let r = 0; r < R; r++) {
        const w = this.w[r][i];
        if (w < 0.01) continue;
        const x = this.x[r];
        ox += w * x.x; oy += w * x.y; oz += w * x.z; sw += w * this.swell[r];
      }
      const k = i * 3;
      pos[k] = this.base[k] + ox + this.nrm[k] * sw;
      pos[k + 1] = this.base[k + 1] + oy + this.nrm[k + 1] * sw;
      pos[k + 2] = this.base[k + 2] + oz + this.nrm[k + 2] * sw;
    }
    this.geo.attributes.position.needsUpdate = true;
    if (this.dirty) {
      const c = this.geo.attributes.color.array;
      for (let i = 0; i < n; i++) {
        let b = 0, bl = 0;
        for (let r = 0; r < R; r++) { const w = this.w[r][i]; if (w < 0.01) continue; b += w * this.bruise[r]; bl += w * this.bleed[r]; }
        b = Math.min(1, b); bl = Math.min(1, bl);
        const a = this.col0[i * 3];
        c[i * 3] = a * (1 - 0.3 * b + 0.1 * bl);
        c[i * 3 + 1] = a * (1 - 0.55 * b - 0.55 * bl);
        c[i * 3 + 2] = a * (1 - 0.3 * b - 0.55 * bl);
      }
      this.geo.attributes.color.needsUpdate = true;
      this.dirty = false;
    }
  }

  getState(out) { for (let r = 0; r < this.defs.length; r++) out.push(this.x[r].x, this.x[r].y, this.x[r].z, this.v[r].x, this.v[r].y, this.v[r].z); }
  setState(a, o) { for (let r = 0; r < this.defs.length; r++) { this.x[r].set(a[o], a[o + 1], a[o + 2]); this.v[r].set(a[o + 3], a[o + 4], a[o + 5]); o += 6; } return o; }
  get size() { return this.defs.length * 6; }
}
