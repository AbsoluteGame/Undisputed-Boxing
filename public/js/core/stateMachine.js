const screens = {};
let root = null, current = null, busy = false;
const wait = ms => new Promise(r => setTimeout(r, ms));

export const init = el => { root = el; };
export const register = (name, screen) => { screens[name] = screen; };

export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 1600);
}

export async function go(name, params = {}) {
  if (busy) return;
  const next = screens[name];
  if (!next) { toast('Coming soon'); return; }
  busy = true;
  if (current) {
    root.classList.add('fade-out');
    await wait(250);
    current.exit?.();
    root.innerHTML = '';
  }
  current = next;
  next.enter(root, params);
  root.classList.remove('fade-out');
  busy = false;
}