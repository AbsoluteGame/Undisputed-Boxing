import * as THREE from 'three';
import { I } from './fighter.js';

// Real-time contact between the two fighters' guards. Gloves, forearms and upper arms are solid:
// a punch that runs into an arm or glove is stopped, deflected and slowed by it, and that arm is shoved
// back too. Heads and bodies are sensors (see combat.js): a punch only registers on them if the glove
// actually gets there. So a stance is useful because its arms are physically in the way.
const V3 = THREE.Vector3;
const _g = new V3(), _c = new V3(), _n = new V3(), _s = new V3(), _d = new V3(), _ab = new V3(), _ap = new V3();
const GR = 0.11;   // glove radius
const ARMS = [[I.SL, I.EL, 0.062], [I.EL, I.WL, 0.056], [I.SR, I.ER, 0.062], [I.ER, I.WR, 0.056]];

function glove(f, h, out) {
  const W = f.P[h === 'l' ? I.WL : I.WR].x, E = f.P[h === 'l' ? I.EL : I.ER].x;
  return out.subVectors(W, E).normalize().multiplyScalar(0.1).add(W);
}

function closest(p, a, b, out) {
  _ab.subVectors(b, a);
  const l2 = _ab.lengthSq();
  let t = l2 > 1e-8 ? _ap.subVectors(p, a).dot(_ab) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.copy(a).addScaledVector(_ab, t);
  return t;
}

function contact(X, h, A, B, t, n, pen, Y, events, pos) {
  const W = X.P[h === 'l' ? I.WL : I.WR], E = X.P[h === 'l' ? I.EL : I.ER];
  // push apart: the glove gives a little more than the thing it hit
  W.x.addScaledVector(n, pen * 0.55);
  E.x.addScaledVector(n, pen * 0.2);
  A.x.addScaledVector(n, -pen * 0.45 * (1 - t));
  B.x.addScaledVector(n, -pen * 0.45 * t);
  // take the closing speed out of the glove (the arm absorbs some of it too)
  _s.copy(A.v).lerp(B.v, t);
  const closing = -_d.copy(W.v).sub(_s).dot(n);
  if (closing <= 0) return;
  W.v.addScaledVector(n, closing * 0.9);
  E.v.addScaledVector(n, closing * 0.4);
  A.v.addScaledVector(n, -closing * 0.35 * (1 - t));
  B.v.addScaledVector(n, -closing * 0.35 * t);
  if (closing > 1.2) {
    const p = X.punch;
    if (p && p.side === (h === 'l' ? 1 : -1)) p.resisted = true;   // this punch met resistance
    if (X.guardCd <= 0) {
      X.guardCd = 0.25;
      events.push({ att: X, def: Y, speed: closing, pos: pos.clone() });
    }
  }
}

function sweep(X, h, Y, gloves, events) {
  for (const [a, b, r] of ARMS) {
    const A = Y.P[a], B = Y.P[b];
    glove(X, h, _g);
    const t = closest(_g, A.x, B.x, _c);
    _n.subVectors(_g, _c);
    const d = _n.length(), min = GR + r;
    if (d < min && d > 1e-5) contact(X, h, A, B, t, _n.divideScalar(d), min - d, Y, events, _g);
  }
  if (!gloves) return;
  for (const hh of ['l', 'r']) {
    const Wy = Y.P[hh === 'l' ? I.WL : I.WR];
    glove(X, h, _g);
    glove(Y, hh, _s);
    _n.subVectors(_g, _s);
    const d = _n.length(), min = GR * 2;
    if (d < min && d > 1e-5) contact(X, h, Wy, Wy, 1, _n.divideScalar(d), min - d, Y, events, _g);
  }
}

export function collide(a, b) {
  const events = [];
  for (const h of ['l', 'r']) {
    sweep(a, h, b, true, events);
    sweep(b, h, a, false, events);
  }
  return events;
}
