export const PUNCHES = {
  jab: { dur: 0.3, dmg: 7, cost: 4 },
  cross: { dur: 0.38, dmg: 12, cost: 8 },
  hook: { dur: 0.42, dmg: 13, cost: 8 },
  uppercut: { dur: 0.42, dmg: 14, cost: 9 },
  overhand: { dur: 0.6, dmg: 19, cost: 12 }
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const punchDuration = (type, f) => PUNCHES[type].dur * (1.3 - f.stats.speed / 200) * (1 + (1 - f.stamina / 100) * 0.6);

const TARGETS = [['head', 0.33, 'head'], ['chest', 0.4, 'body'], ['abs', 0.34, 'body']];

// Tracks the glove against the opponent through the strike and returns the contact at the closest approach.
export function checkContact(att, def, p, V3) {
  if (p.hit) return null;
  const h = p.side === 1 ? 'l' : 'r';
  const g = att.gpos[h], v = att.gvel[h];
  const pr = p.t / p.D;
  const tmp = checkContact.tmp || (checkContact.tmp = { a: new V3(), b: new V3(), n: new V3() });
  let best = null;
  if (pr >= p.W && pr < p.H + 0.02) {
    for (const [pt, r, region] of TARGETS) {
      def.pointWorld(pt, tmp.a);
      const d = g.distanceTo(tmp.a);
      if (pt === 'head') p.minDist = Math.min(p.minDist, d);
      if (d < r && (!best || d / r < best.k)) {
        tmp.n.copy(v).normalize();
        tmp.b.subVectors(tmp.a, g).normalize();
        best = { region, pt, k: d / r, speed: v.length(), align: Math.max(0, tmp.n.dot(tmp.b)), off: new V3().subVectors(g, tmp.a), pos: g.clone() };
      }
    }
  }
  const c = p.contact;
  if (best && pr < p.E + 0.06 && (!c || best.k <= c.k)) { p.contact = best; return null; }
  if (c) { p.hit = true; return c; }
  return null;
}

// Damage comes from real glove speed, how squarely it landed, where, and how fresh the attacker is.
// A clean, unblocked punch to the chin rotates the head: leverage x glove speed x power decides between
// a buzz, a stumble, a freeze or lights out. Heavy body shots: liver shot (right side under the ribs) or gut shot.
// Everything reacts along the real direction the glove was travelling.
export function applyHit(att, def, p, c) {
  const speedF = clamp(0.35 + c.speed / 6, 0.5, 1.6);
  const clean = 0.55 * c.align + 0.45 * (1 - c.k);
  const cleanF = 0.35 + 0.65 * clean;
  const staF = 0.5 + 0.5 * att.stamina / 100;
  const head = c.region === 'head';
  const gv = att.gvel[p.side === 1 ? 'l' : 'r'];
  const vdir = gv.lengthSq() > 0.25 ? gv.clone().normalize() : att.fwd.clone();
  let dmg = PUNCHES[p.type].dmg * (0.7 + att.stats.power / 150) * speedF * cleanF * (1 - def.stats.defense / 400) * staF;
  if (p.type === 'overhand' && clean > 0.65) dmg *= 1.3;
  if (def.grace > 0) dmg *= 0.3;
  if (!head) dmg *= 0.7;

  if (def.blocking && !def.punch) {
    const g = def.guard;
    const ay = (g.l.y + g.r.y) / 2, ax = (g.l.x + g.r.x) / 2;
    let cov = head ? 1 - ay / 110 : 0.35 + ay / 160;
    if (p.type === 'hook') cov *= 0.6 + ax / 250;
    else if (p.type === 'uppercut' || p.type === 'overhand') cov *= 0.8;
    cov = clamp(cov, 0.1, 0.95);
    const taken = dmg * (1 - cov);
    def.hp = Math.max(1, def.hp - taken);
    def.stamina = Math.max(0, def.stamina - dmg * cov * 0.9);
    def.stagger = Math.max(def.stagger, 0.08);
    def.hurt(dmg * 0.35, vdir);
    def.vel.addScaledVector(att.fwd, Math.min(0.5, dmg * 0.03));
    return { kind: cov > 0.6 ? 'block' : 'partial', dmg: taken, ko: false, down: false, tko: false, react: null, S: 0, power: 0, speedF, clean, vdir };
  }

  def.stamina = Math.max(0, def.stamina - dmg * (head ? 0.7 : 0.9));
  def.hp = Math.max(0, def.hp - dmg);
  if (head) def.headDmg += dmg;
  def.stagger = clamp(0.15 + dmg / 60, 0.2, 0.5);
  def.hurt(dmg, vdir);
  def.vel.addScaledVector(att.fwd, Math.min(0.8, dmg * 0.05));

  const power = dmg * speedF * (head ? 1.15 : 0.8);
  const off = c.off || { x: 0, y: 0, z: 0 };
  // sideways offset of the glove across the defender's body: + = his right side, - = his left
  const lat = off.x * -def.fwd.z + off.z * def.fwd.x;
  let react = null, S = 0;
  if (def.grace <= 0 && !def.down && !def.rx) {
    if (head && clean > 0.6) {
      const rot = Math.min(2.2, Math.abs(lat) * 9 + Math.max(0, -off.y) * 7 + 0.35);
      S = rot * speedF * (0.7 + att.stats.power / 150) * staF * (0.6 + 0.4 * cleanF) * (1 + (100 - def.hp) / 160) * (1 + (100 - def.stamina) / 250);
      react = S >= 2.5 ? 'sleep' : S >= 1.9 ? 'freeze' : S >= 1.4 ? 'stumble' : S >= 0.9 ? 'buzz' : null;
    } else if (!head && clean > 0.5) {
      const bp = dmg * speedF;
      if (c.pt === 'abs' && lat > 0.03 && off.y <= 0.06 && bp >= 7) react = 'liver';
      else if (bp >= 8) react = 'gut';
    }
  }
  let ko = def.hp <= 0, down = false, tko = false;
  if (!ko && react === 'sleep') ko = true;
  if (!ko && (react === 'freeze' || react === 'stumble' || react === 'liver')) {
    down = true;
    def.downs++;
    if (def.downs >= 3) { down = false; ko = true; tko = true; }
  }
  const crit = clean > 0.7 && speedF > 1.1 && dmg >= 8;
  const kind = crit || (head && (react === 'sleep' || react === 'freeze' || react === 'stumble')) ? 'critical' : head ? (clean > 0.5 ? 'clean' : 'glance') : 'body';
  return { kind, dmg, ko, down, tko, react, S, power, speedF, clean, vdir };
}
