export const PUNCHES = {
  jab: { dur: 0.22, dmg: 7, cost: 4 },
  cross: { dur: 0.28, dmg: 12, cost: 8 },
  hook: { dur: 0.32, dmg: 13, cost: 8 },
  uppercut: { dur: 0.32, dmg: 14, cost: 9 },
  overhand: { dur: 0.46, dmg: 19, cost: 12 }
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const punchDuration = (type, f) => PUNCHES[type].dur * (1.3 - f.stats.speed / 200) * (1 + (1 - f.stamina / 100) * 0.6);

// Hit sensors: a punch registers when the glove actually reaches one of these on the defender
const SENS = [['head', 0.27, 'head'], ['chest', 0.34, 'body'], ['abs', 0.3, 'body']];

export function checkContact(att, def, p, V3) {
  if (p.hit) return null;
  const h = p.side === 1 ? 'l' : 'r';
  const g = att.gpos[h], v = att.gvel[h];
  const pr = p.t / p.D, spd = v.length();
  const tmp = checkContact.tmp || (checkContact.tmp = { a: new V3() });
  p.peak = Math.max(p.peak || 0, spd);   // the fastest the glove went on this punch
  let best = null;
  if (pr >= p.W && pr < p.H + 0.02) {
    for (const [pt, r, region] of SENS) {
      def.pointWorld(pt, tmp.a);
      const d = g.distanceTo(tmp.a);
      if (pt === 'head') p.minDist = Math.min(p.minDist, d);
      if (d < r && (!best || d / r < best.k)) best = { region, pt, k: d / r, speed: spd, off: new V3().subVectors(g, tmp.a), pos: g.clone() };
    }
  }
  const c = p.contact;
  if (best && pr < p.E + 0.08 && (!c || best.k <= c.k)) {
    best.speed = Math.max(best.speed, c ? c.speed : 0);
    p.contact = best;
    return null;
  }
  if (c) {
    p.hit = true;
    return c.speed < 1.4 ? null : c;   // a slow touch does not register
  }
  return null;
}

// Nothing here judges how "clean" a punch is. Damage comes from how fast the glove really was when it arrived
// and how much of its momentum was left: a punch that was slowed by an arm or glove (p.resisted) lands with
// little force, a punch that arrived at full speed with nothing in the way lands with all of it.
// A full-power punch to the chin rotates the head (lever x glove speed x power) and decides between a
// buzz, a stumble, a freeze or lights out. Heavy full-power body shots: liver shot or gut shot.
export function applyHit(att, def, p, c) {
  const speedF = clamp(0.35 + c.speed / 6, 0.5, 1.6);
  const retain = clamp(c.speed / Math.max(p.peak || c.speed, 1), 0, 1);
  const full = !p.resisted && retain > 0.8;
  const mom = full ? 1 : p.resisted ? 0.25 + 0.2 * retain : 0.3 + 0.7 * retain;
  const staF = 0.5 + 0.5 * att.stamina / 100;
  const head = c.region === 'head';
  const gv = att.gvel[p.side === 1 ? 'l' : 'r'];
  const vdir = gv.lengthSq() > 0.25 ? gv.clone().normalize() : att.fwd.clone();
  let dmg = PUNCHES[p.type].dmg * (0.7 + att.stats.power / 150) * speedF * mom * (1 - def.stats.defense / 400) * staF;
  if (p.type === 'overhand' && full) dmg *= 1.3;
  if (def.grace > 0) dmg *= 0.3;
  if (!head) dmg *= 0.7;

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
  if (full && def.grace <= 0 && !def.down && !def.rx) {
    if (head) {
      // chin leverage: low and off-centre hits spin the head fastest
      const rot = Math.min(2.2, Math.abs(lat) * 9 + Math.max(0, -off.y) * 7 + 0.35);
      S = rot * speedF * (0.7 + att.stats.power / 150) * staF * (1 + (100 - def.hp) / 160) * (1 + (100 - def.stamina) / 250);
      react = S >= 2.5 ? 'sleep' : S >= 1.9 ? 'freeze' : S >= 1.4 ? 'stumble' : S >= 0.9 ? 'buzz' : null;
    } else {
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
  const crit = full && speedF > 1.1 && dmg >= 8;
  const kind = crit || (head && (react === 'sleep' || react === 'freeze' || react === 'stumble')) ? 'critical' : head ? (full ? 'clean' : 'glance') : 'body';
  return { kind, dmg, ko, down, tko, react, S, power, speedF, full, retain, vdir };
}
