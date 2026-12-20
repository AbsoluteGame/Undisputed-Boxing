import * as THREE from 'three';

// 3D versions of the accessories: glowing, animated gear that grows more insane with rarity.
// attachAccessories(fighter, ids) builds the meshes on the fighter and returns { update(dt), remove() }.
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide, ...o });
const add = (c, op = 0.5) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const solid = c => new THREE.MeshBasicMaterial({ color: c });
const gold = () => std(0xe0ad45, { metalness: 0.9, roughness: 0.2 });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const torus = (r, t, m, y = 0) => { const o = mesh(new THREE.TorusGeometry(r, t, 8, 32), m, 0, y, 0); o.rotation.x = Math.PI / 2; return o; };
const cone = (r, h, m, x = 0, y = 0, z = 0) => mesh(new THREE.ConeGeometry(r, h, 8), m, x, y, z);
const ball = (r, m, x = 0, y = 0, z = 0) => mesh(new THREE.SphereGeometry(r, 12, 8), m, x, y, z);
const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const tube = (r, h, m, y = 0) => mesh(new THREE.CylinderGeometry(r, r, h, 18, 1, true), m, 0, y, 0);
const grp = (...kids) => { const g = new THREE.Group(); kids.forEach(k => g.add(k)); return g; };
const WHITE = 0xf1f2ee;

function wingShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.2, 0.35, 0.55, 0.5, 0.9, 0.35);
  s.lineTo(0.8, 0.2); s.lineTo(0.88, 0.1); s.lineTo(0.7, 0.02); s.lineTo(0.72, -0.1);
  s.lineTo(0.5, -0.12); s.lineTo(0.45, -0.25); s.lineTo(0.25, -0.2);
  s.bezierCurveTo(0.12, -0.2, 0.05, -0.1, 0, 0);
  return new THREE.ShapeGeometry(s);
}

const medal = color => (f, u, put) => {
  const g = grp(mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 20), std(color, { metalness: 0.9, roughness: 0.25 })), box(0.05, 0.14, 0.006, std(0x2a6fd6), 0, 0.1, 0));
  g.children[0].rotation.x = Math.PI / 2;
  g.position.set(0, 0.4, 0.14);
  put(f.torso, g);
  u.push(t => { g.rotation.z = Math.sin(t * 2) * 0.05; });
};

const band = (color, glow) => (f, u, put) => {
  put(f.headG, torus(0.126, 0.017, std(color, { emissive: glow ? color : 0x000000, emissiveIntensity: 0.6 }), 0.2));
  if (glow) {
    const halo = torus(0.14, 0.03, add(color, 0.4), 0.2);
    put(f.headG, halo);
    u.push(t => { halo.material.opacity = 0.3 + 0.25 * Math.sin(t * 4); });
  }
};

const BUILD = {
  sweatband: (f, u, put) => put(f.headG, torus(0.125, 0.017, std(0xd6372f), 0.2)),
  wristbands: (f, u, put) => ['l', 'r'].forEach(h => put(f.glv[h], tube(0.062, 0.05, std(0xd6372f), -0.06))),
  wraps: (f, u, put) => ['l', 'r'].forEach(h => { put(f.glv[h], tube(0.062, 0.05, std(0x39c46a), -0.06)); put(f.glv[h], tube(0.063, 0.014, std(WHITE), -0.04)); }),
  towel: (f, u, put) => put(f.torso, grp(box(0.64, 0.05, 0.22, std(WHITE), 0, 0.6, 0), box(0.14, 0.32, 0.03, std(WHITE), 0.12, 0.44, 0.12), box(0.14, 0.32, 0.03, std(WHITE), -0.12, 0.44, -0.12))),
  bandana(f, u, put) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0xc0262d));
    dome.scale.set(0.128, 0.1, 0.138); dome.position.set(0, 0.18, 0.005);
    put(f.headG, dome);
    put(f.headG, ball(0.03, std(0xc0262d), 0, 0.2, -0.14));
  },
  chain(f, u, put) { put(f.torso, grp(torus(0.1, 0.012, gold(), 0.58), ball(0.026, gold(), 0, 0.5, 0.12))); },
  skullchain(f, u, put) { put(f.torso, grp(torus(0.1, 0.012, std(0xaab2bf, { metalness: 0.9 }), 0.58), ball(0.034, std(WHITE), 0, 0.5, 0.12), ball(0.008, solid(0x000000), -0.012, 0.505, 0.15), ball(0.008, solid(0x000000), 0.012, 0.505, 0.15))); },
  shades(f, u, put) {
    const m = std(0x05070a, { roughness: 0.1, metalness: 0.6 });
    [-0.045, 0.045].forEach(x => { const l = ball(1, m, x, 0.17, 0.132); l.scale.set(0.04, 0.022, 0.012); put(f.headG, l); });
    put(f.headG, box(0.04, 0.008, 0.008, m, 0, 0.175, 0.134));
  },
  spikes(f, u, put) {
    const m = std(0xaab2bf, { metalness: 0.95, roughness: 0.2 });
    [-1, 1].forEach(s => [-0.06, 0, 0.06].forEach(z => { const c = cone(0.028, 0.14, m, s * 0.32, 0.58, z); c.rotation.z = -s * 0.5; put(f.torso, c); }));
  },
  flamegloves(f, u, put) {
    ['l', 'r'].forEach(h => {
      const shell = ball(1, add(0xff7a1a, 0.35), 0, 0.1, 0); shell.scale.set(0.135, 0.165, 0.15);
      const flames = [0, 1, 2, 3].map(i => { const c = cone(0.03, 0.12, add(i % 2 ? 0xffd24a : 0xff4a1a, 0.7), Math.cos(i * 1.57) * 0.06, 0.24, Math.sin(i * 1.57) * 0.06); return c; });
      put(f.glv[h], shell); flames.forEach(c => put(f.glv[h], c));
      u.push(t => { shell.material.opacity = 0.28 + 0.14 * Math.sin(t * 9 + (h === 'l' ? 0 : 2)); flames.forEach((c, i) => { c.scale.y = 1 + 0.6 * Math.sin(t * 14 + i * 2); }); });
    });
  },
  neonband: band(0x20e8ff, true),
  rookieband: band(0x39c46a, false),
  contenderband: band(0x2a9bff, false),
  championband: band(0xffc72c, false),
  legendband: band(0xffd24a, true),
  goldgloves: () => {},
  stormgloves(f, u, put) {
    ['l', 'r'].forEach(h => {
      const shell = ball(1, add(0x4aa8ff, 0.3), 0, 0.1, 0); shell.scale.set(0.135, 0.165, 0.15);
      const orbs = [0, 1, 2].map(() => ball(0.017, add(0xbfe6ff, 0.95)));
      put(f.glv[h], shell); orbs.forEach(o => put(f.glv[h], o));
      u.push(t => { shell.material.opacity = 0.2 + 0.2 * Math.abs(Math.sin(t * 17)); orbs.forEach((o, i) => { const a = t * 9 + i * 2.1; o.position.set(Math.cos(a) * 0.14, 0.1 + Math.sin(a * 1.6) * 0.1, Math.sin(a) * 0.14); }); });
    });
  },
  visor(f, u, put) {
    const v = box(0.21, 0.05, 0.02, solid(0x20e8ff), 0, 0.17, 0.138);
    const g = box(0.26, 0.09, 0.01, add(0x20e8ff, 0.4), 0, 0.17, 0.142);
    put(f.headG, v); put(f.headG, g);
    u.push(t => { g.material.opacity = 0.25 + 0.2 * Math.sin(t * 5); });
  },
  wings(f, u, put) {
    const geo = wingShape();
    const mk = s => {
      const w = grp(mesh(geo, add(0xa855ff, 0.55)), mesh(geo, add(0xe3b8ff, 0.5)));
      w.children[1].scale.setScalar(0.7);
      w.scale.set(s * 1.1, 1.1, 1.1);
      w.position.set(s * 0.08, 0.45, -0.14);
      put(f.torso, w);
      return w;
    };
    const l = mk(1), r = mk(-1);
    u.push(t => { const a = Math.sin(t * 2.4) * 0.28; l.rotation.y = 0.6 + a; r.rotation.y = -0.6 - a; });
  },
  halo(f, u, put) {
    const r = torus(0.16, 0.014, std(0xffd24a, { emissive: 0xffd24a, emissiveIntensity: 1.2 }), 0.46);
    const g = torus(0.16, 0.04, add(0xffd24a, 0.35), 0.46);
    put(f.headG, r); put(f.headG, g);
    u.push(t => { r.position.y = g.position.y = 0.46 + 0.015 * Math.sin(t * 2.2); r.rotation.z = g.rotation.z = t * 0.8; g.material.opacity = 0.25 + 0.15 * Math.sin(t * 3); });
  },
  aura_gold(f, u, put) {
    const g = grp();
    g.position.y = 0.3;
    const rings = [0.5, 0.42].map((r, i) => { const t = torus(r, 0.012, add(0xffd24a, 0.7), i * 0.4 - 0.1); g.add(t); return t; });
    g.add(mesh(new THREE.CylinderGeometry(0.52, 0.52, 1.9, 24, 1, true), add(0xffd24a, 0.1), 0, 0.2, 0));
    const sparks = Array.from({ length: 8 }, () => { const s = ball(0.02, add(0xfff2a0, 0.95)); g.add(s); return s; });
    put(f.torso, g);
    u.push((t, dt) => { rings.forEach((r, i) => { r.rotation.z += dt * (1 + i); }); sparks.forEach((s, i) => { const a = t * 1.5 + i * 0.8, y = ((t * 0.5 + i * 0.13) % 1) * 1.6 - 0.6; s.position.set(Math.cos(a) * 0.55, y, Math.sin(a) * 0.55); }); });
  },
  horns(f, u, put) {
    const m = std(0x4a0c10, { emissive: 0x500000, emissiveIntensity: 0.6, metalness: 0.5 });
    [-1, 1].forEach(s => {
      const c = cone(0.036, 0.22, m, s * 0.075, 0.33, -0.01);
      c.rotation.z = -s * 0.5; c.rotation.x = -0.25;
      const tip = ball(0.022, add(0xff7a1a, 0.9), s * 0.13, 0.43, -0.04);
      put(f.headG, c); put(f.headG, tip);
      u.push(t => { tip.scale.setScalar(1 + 0.5 * Math.sin(t * 8 + s)); });
    });
  },
  inferno(f, u, put) {
    const g = grp();
    g.position.y = 0.0;
    const flames = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const c = cone(0.07, 0.55, add(i % 2 ? 0xffb02e : 0xff3b1a, 0.55), Math.cos(a) * 0.4, 0.1, Math.sin(a) * 0.4); g.add(c); return c; });
    const ring = torus(0.45, 0.015, add(0xff6a1a, 0.8), -0.1);
    const embers = Array.from({ length: 10 }, () => { const s = ball(0.018, add(0xffd24a, 0.95)); g.add(s); return s; });
    g.add(ring);
    put(f.torso, g);
    u.push((t, dt) => { flames.forEach((c, i) => { c.scale.y = 0.8 + 0.7 * Math.abs(Math.sin(t * 7 + i * 1.7)); c.position.y = 0.1 + c.scale.y * 0.25; }); ring.rotation.z += dt * 2; embers.forEach((s, i) => { const a = t * 1.2 + i * 0.63, y = ((t * 0.7 + i * 0.1) % 1) * 1.6; s.position.set(Math.cos(a) * 0.45, y, Math.sin(a) * 0.45); }); });
  },
  cape(f, u, put) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.55, -0.15);
    pivot.add(box(0.5, 0.85, 0.012, std(0xa3121a, { roughness: 0.7 }), 0, -0.42, 0), box(0.5, 0.03, 0.014, gold(), 0, -0.85, 0));
    put(f.torso, pivot);
    u.push(t => { pivot.rotation.x = 0.08 + Math.sin(t * 2) * 0.06; });
  },
  medalBronze: medal(0xcd7f32),
  medalSilver: medal(0xc0c8d4),
  medalGold: medal(0xffd24a),
  belt(f, u, put) {},
  blackbelt(f, u, put) {
    const blk = std(0x0b0b0b, { roughness: 0.25, metalness: 0.6 });
    const strap = mesh(new THREE.CylinderGeometry(0.218, 0.218, 0.075, 28), blk, 0, 0.1, 0);
    strap.scale.z = 0.82;
    const r1 = torus(0.22, 0.008, gold(), 0.14), r2 = torus(0.22, 0.008, gold(), 0.06);
    r1.scale.y = r2.scale.y = 0.82;
    const plate = box(0.14, 0.11, 0.02, std(0xe0ad45, { metalness: 0.95, roughness: 0.15, emissive: 0xaa7a10, emissiveIntensity: 0.3 }), 0, 0.1, 0.185);
    const gem = box(0.05, 0.05, 0.022, std(0x0b0b0b, { metalness: 0.8 }), 0, 0.1, 0.19);
    gem.rotation.z = Math.PI / 4;
    put(f.torso, grp(strap, r1, r2, plate, gem));
    u.push(t => { plate.material.emissiveIntensity = 0.3 + 0.35 * Math.sin(t * 3); });
  },
  crown(f, u, put) {
    const g = grp(mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.06, 20, 1, true), std(0xffd24a, { metalness: 0.95, roughness: 0.15, emissive: 0xaa7a10, emissiveIntensity: 0.5 }), 0, 0, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(cone(0.02, 0.1, std(0xffd24a, { metalness: 0.95, roughness: 0.15, emissive: 0xaa7a10, emissiveIntensity: 0.5 }), Math.cos(a) * 0.115, 0.07, Math.sin(a) * 0.115));
      g.add(ball(0.014, add(i % 2 ? 0xff3b4a : 0x4aa3ff, 0.95), Math.cos(a) * 0.115, 0.13, Math.sin(a) * 0.115));
    }
    g.position.y = 0.3;
    const glow = ball(1, add(0xffd24a, 0.22), 0, 0.2, 0); glow.scale.setScalar(0.3);
    const rays = Array.from({ length: 8 }, (_, i) => { const p = box(0.012, 0.5, 0.001, add(0xfff2a0, 0.35), 0, 0.55, 0); p.rotation.z = (i / 8) * Math.PI * 2; return p; });
    const rg = grp(...rays); rg.position.y = 0.25;
    put(f.headG, g); put(f.headG, glow); put(f.headG, rg);
    const aura = grp();
    aura.position.y = 0.3;
    aura.add(mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.0, 24, 1, true), add(0xffd24a, 0.12), 0, 0.2, 0));
    const rings = [0.5, 0.45].map((r, i) => { const t = torus(r, 0.012, add(0xffe27a, 0.7), i * 0.5 - 0.2); aura.add(t); return t; });
    const sp = Array.from({ length: 10 }, () => { const s = ball(0.02, add(0xfff2a0, 0.95)); aura.add(s); return s; });
    put(f.torso, aura);
    u.push((t, dt) => {
      glow.scale.setScalar(0.28 + 0.04 * Math.sin(t * 3));
      rg.rotation.z += dt * 0.6;
      rings.forEach((r, i) => { r.rotation.z += dt * (1 + i); });
      sp.forEach((s, i) => { const a = t * 1.5 + i * 0.63, y = ((t * 0.5 + i * 0.1) % 1) * 1.7 - 0.6; s.position.set(Math.cos(a) * 0.55, y, Math.sin(a) * 0.55); });
    });
  },
  cosmos(f, u, put) {
    const g = grp();
    g.position.y = 0.3;
    const rings = [0.55, 0.7, 0.85].map((r, i) => { const t = torus(r, 0.013, add(0xffffff, 0.75), 0); t.rotation.x = 0.5 + i * 0.6; t.rotation.y = i; g.add(t); return t; });
    const stars = Array.from({ length: 12 }, () => { const s = ball(0.035, solid(0xffffff)); g.add(s); return s; });
    const shell = mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.2, 28, 1, true), add(0xffffff, 0.13), 0, 0.15, 0);
    const halo = torus(0.17, 0.016, add(0xffffff, 0.95), 0.78);
    const beam = mesh(new THREE.CylinderGeometry(0.05, 0.3, 3, 16, 1, true), add(0xffffff, 0.12), 0, 1.4, 0);
    g.add(shell, halo, beam);
    put(f.torso, g);
    u.push((t, dt) => {
      const h = (t * 0.25) % 1;
      rings.forEach((r, i) => { r.material.color.setHSL((h + i * 0.18) % 1, 1, 0.6); r.rotation.z += dt * (0.8 + i * 0.5); });
      stars.forEach((s, i) => { const a = t * 1.4 + i * 0.52; s.position.set(Math.cos(a) * 0.75, Math.sin(a * 1.7 + i) * 0.9, Math.sin(a) * 0.75); s.material.color.setHSL((h + i * 0.08) % 1, 1, 0.7); });
      shell.material.color.setHSL(h, 1, 0.55);
      beam.material.color.setHSL((h + 0.5) % 1, 1, 0.6);
      halo.material.color.setHSL(h, 1, 0.75);
      halo.position.y = 0.78 + 0.02 * Math.sin(t * 2);
      halo.rotation.z += dt;
    });
  }
};

export function attachAccessories(f, ids) {
  const ups = [], added = [];
  const put = (parent, obj) => { parent.add(obj); added.push(obj); };
  (ids || []).forEach(id => { const b = BUILD[id]; if (b) b(f, ups, put); });
  let t = 0;
  return {
    update(dt) { t += dt; ups.forEach(fn => fn(t, dt)); },
    remove() { added.forEach(o => o.parent && o.parent.remove(o)); }
  };
}
