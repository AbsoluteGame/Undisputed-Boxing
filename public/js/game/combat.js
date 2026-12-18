export const PUNCHES = {
  jab: { dur: 0.3, dmg: 6, cost: 4 },
  cross: { dur: 0.38, dmg: 12, cost: 8 },
  hook: { dur: 0.42, dmg: 13, cost: 8 },
  uppercut: { dur: 0.42, dmg: 14, cost: 9 },
  overhand: { dur: 0.46, dmg: 15, cost: 10 }
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Tired or slow fighters throw slower punches
export const punchDuration = (type, f) => PUNCHES[type].dur * (1.3 - f.stats.speed / 200) * (1 + (1 - f.stamina / 100) * 0.5);

// Where a glove can land: [point, radius, region]
const TARGETS = [['head', 0.33, 'head'], ['chest', 0.4, 'body'], ['abs', 0.34, 'body']];

// Tracks the glove against the opponent while the punch is in its strike phase and
// returns the contact at the closest approach (or null while still closing in / no hit)
export function checkContact(att, def, p, V3) {
  if (p.hit) return null;
  const h = p.side === 1 ? 'l' : 'r';
  const g = att.gpos[h], v = att.gvel[h];
  const pr = p.t / p.D;
  const tmp = checkContact.tmp || (checkContact.tmp = { a: new V3(), b: new V3(), n: new V3() });
  let best = null;
  if (pr >= 0.2 && pr < 0.62) {
    for (const [pt, r, region] of TARGETS) {
      def.pointWorld(pt, tmp.a);
      const d = g.distanceTo(tmp.a);
      if (pt === 'head') p.minDist = Math.min(p.minDist, d);
      if (d < r && (!best || d / r < best.k)) {
        tmp.n.copy(v).normalize();
        tmp.b.subVectors(tmp.a, g).normalize();
        best = { region, k: d / r, speed: v.length(), align: Math.max(0, tmp.n.dot(tmp.b)) };
      }
    }
  }
  const c = p.contact;
  if (best && pr < 0.58 && (!c || best.k <= c.k)) { p.contact = best; return null; }
  if (c) { p.hit = true; return c; }
  return null;
}

// Damage comes from how fast the glove was really moving, how squarely it landed, and where.
// The body then reacts physically (see Fighter.hurt), so hits shove the defender off balance.
export function applyHit(att, def, p, c) {
  const speedF = clamp(0.35 + c.speed / 6, 0.5, 1.6);
  const clean = 0.55 * c.align + 0.45 * (1 - c.k);
  const cleanF = 0.35 + 0.65 * clean;
  let dmg = PUNCHES[p.type].dmg * (0.7 + att.stats.power / 150) * speedF * cleanF * (1 - def.stats.defense / 400);
  if (c.region === 'body') { dmg *= 0.7; def.stamina = Math.max(0, def.stamina - dmg * 0.8); }

  if (def.blocking && !def.punch) {
    const g = def.guard;
    const ay = (g.l.y + g.r.y) / 2, ax = (g.l.x + g.r.x) / 2;
    let cov = c.region === 'head' ? 1 - ay / 110 : 0.35 + ay / 160;
    if (p.type === 'hook') cov *= 0.6 + ax / 250;
    else if (p.type === 'uppercut' || p.type === 'overhand') cov *= 0.8;
    cov = clamp(cov, 0.1, 0.95);
    const taken = dmg * (1 - cov);
    def.hp = Math.max(1, def.hp - taken);
    def.stamina = Math.max(0, def.stamina - dmg * cov * 0.9);
    def.stagger = Math.max(def.stagger, 0.08);
    def.hurt(dmg * 0.35);
    def.vx += att.dir * Math.min(0.5, dmg * 0.03);
    return { kind: cov > 0.6 ? 'block' : 'partial', dmg: taken, ko: false, speedF, clean };
  }

  def.hp = Math.max(0, def.hp - dmg);
  def.stagger = clamp(0.15 + dmg / 60, 0.2, 0.5);
  def.hurt(dmg);
  def.vx += att.dir * Math.min(0.8, dmg * 0.05);
  const crit = clean > 0.7 && speedF > 1.1 && dmg >= 9;
  const ko = def.hp <= 0 || (crit && c.region === 'head' && dmg >= 14 && def.hp <= 35);
  const kind = crit ? 'critical' : c.region === 'body' ? 'body' : clean > 0.5 ? 'clean' : 'glance';
  return { kind, dmg, ko, speedF, clean };
}
