import { settings } from '../core/settings.js';

const rad = d => (d * Math.PI) / 180;
const pt = (a, r) => `${50 + r * Math.cos(rad(a))} ${50 + r * Math.sin(rad(a))}`;
const sector = (a1, a2, r0, r1) => `M ${pt(a1, r1)} A ${r1} ${r1} 0 0 1 ${pt(a2, r1)} L ${pt(a2, r0)} A ${r0} ${r0} 0 0 0 ${pt(a1, r0)} Z`;
const ARCS = { right: [-45, 45], bottom: [45, 135], left: [135, 225], top: [225, 315] };
const LABEL = { right: [76, 50], left: [24, 50], top: [50, 22], bottom: [50, 78] };

function makePad(cls, names, inner, centerText, change, analog) {
  const el = document.createElement('div');
  el.className = 'pad ' + cls;
  el.innerHTML = `<svg viewBox='0 0 100 100'>${Object.entries(ARCS).map(([k, [a, b]]) =>
    `<path data-k='${k}' d='${sector(a, b, inner, 48)}'/><text x='${LABEL[k][0]}' y='${LABEL[k][1]}'>${names[k]}</text>`).join('')}${
    centerText ? `<circle data-k='center' cx='50' cy='50' r='${inner - 2}'/><text x='50' y='51'>${centerText}</text>` : ''}</svg>`;
  let pid = null, cur = null;
  const pick = e => {
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (analog) analog(clampN(dx / (r.width / 2)), clampN(dy / (r.height / 2)));
    if (Math.hypot(dx, dy) / (r.width / 2) < inner / 50) return centerText ? 'center' : null;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
  };
  const set = key => {
    if (key === cur) return;
    const old = cur && el.querySelector(`[data-k='${cur}']`);
    if (old) old.classList.remove('on');
    cur = key;
    const now = cur && el.querySelector(`[data-k='${cur}']`);
    if (now) now.classList.add('on');
    change(cur);
  };
  el.onpointerdown = e => { if (pid !== null) return; pid = e.pointerId; el.setPointerCapture(pid); set(pick(e)); e.preventDefault(); };
  el.onpointermove = e => { if (e.pointerId === pid) set(pick(e)); };
  const end = e => { if (e.pointerId === pid) { pid = null; if (analog) analog(0, 0); set(null); } };
  el.onpointerup = end;
  el.onpointercancel = end;
  return el;
}
const clampN = v => Math.max(-1, Math.min(1, v));

export function mountControls(parent) {
  // mv: analog movement from the left pad (x = toward / away from the opponent, y = circle left / right)
  const input = { dir: null, mv: { x: 0, y: 0 }, lean: 0, block: false, onPunch() {}, onDash() {}, onPush() {} };
  const DIR = { right: 'forward', left: 'back' };
  const PUNCH = { top: 'hookRight', right: 'jabRight', bottom: 'hookLeft', left: 'jabLeft' };
  const last = {};

  // The left thumb walks the fighter anywhere. Pushing right out to the top or bottom edge also acts as UP / DOWN for punches.
  const analogL = (nx, ny) => {
    const r = Math.hypot(nx, ny);
    if (r < 0.28) { input.mv.x = 0; input.mv.y = 0; input.dir = null; return; }
    input.mv.x = nx; input.mv.y = ny;
    if (Math.abs(nx) > Math.abs(ny)) input.dir = nx > 0 ? 'forward' : 'back';
    else input.dir = r > 0.7 ? (ny > 0 ? 'down' : 'up') : null;
  };
  const leftPad = makePad('left', { right: 'FWD', left: 'BACK', top: 'LEFT', bottom: 'RIGHT' }, 14, '', key => {
    if (key === 'right' || key === 'left') {
      const n = performance.now();
      if (n - (last[key] || 0) < 260) input.onDash(DIR[key]);
      last[key] = n;
    }
  }, analogL);
  const rightPad = makePad('right', { top: 'R HOOK', right: 'R JAB', bottom: 'L HOOK', left: 'L JAB' }, 18, 'BLOCK', key => {
    input.block = key === 'center';
    if (PUNCH[key]) input.onPunch(PUNCH[key]);
  });

  const leanBtn = (cls, label, v) => {
    const b = document.createElement('div');
    b.className = 'lean ' + cls;
    b.innerHTML = label;
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); input.lean = v; b.classList.add('on'); e.preventDefault(); };
    const up = () => { if (input.lean === v) input.lean = 0; b.classList.remove('on'); };
    b.onpointerup = up;
    b.onpointercancel = up;
    return b;
  };
  const leanL = leanBtn('l', 'LEAN<br>BACK', 1);
  const leanR = leanBtn('r', 'ROLL', -1);

  const pushBtn = document.createElement('div');
  pushBtn.className = 'push';
  pushBtn.textContent = 'PUSH';
  pushBtn.onpointerdown = e => { pushBtn.classList.add('on'); input.onPush(); e.preventDefault(); };
  pushBtn.onpointerup = () => pushBtn.classList.remove('on');
  pushBtn.onpointercancel = () => pushBtn.classList.remove('on');

  const els = [leftPad, rightPad, leanL, leanR, pushBtn];
  els.forEach(el => parent.appendChild(el));

  // Keyboard (PC), using the keybinds from Settings
  const byCode = {};
  Object.entries(settings.keys).forEach(([action, code]) => { byCode[code] = action; });
  const held = new Set();
  const refresh = () => {
    input.dir = held.has('forward') ? 'forward' : held.has('back') ? 'back' : held.has('up') ? 'up' : held.has('down') ? 'down' : null;
    input.mv.x = held.has('forward') ? 1 : held.has('back') ? -1 : 0;
    input.mv.y = held.has('up') ? -1 : held.has('down') ? 1 : 0;
    input.block = held.has('block');
  };
  const onKeyDown = e => {
    const a = byCode[e.code];
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(a);
    if (a.startsWith('jab') || a.startsWith('hook')) input.onPunch(a);
    if (a === 'push') input.onPush();
    if (a === 'leanLeft') input.lean = 1;
    if (a === 'leanRight') input.lean = -1;
    if (a === 'forward' || a === 'back') {
      const n = performance.now();
      if (n - (last[a] || 0) < 260) input.onDash(a);
      last[a] = n;
    }
    refresh();
  };
  const onKeyUp = e => {
    const a = byCode[e.code];
    if (!a) return;
    held.delete(a);
    if (a === 'leanLeft' || a === 'leanRight') input.lean = 0;
    refresh();
  };
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);

  input.destroy = () => {
    removeEventListener('keydown', onKeyDown);
    removeEventListener('keyup', onKeyUp);
    els.forEach(el => el.remove());
  };
  return input;
}
