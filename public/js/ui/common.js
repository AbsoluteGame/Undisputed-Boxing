import { go } from '../core/stateMachine.js';

export function shell(root, title, back = 'mainMenu') {
  root.innerHTML = `<div class='screen'><header class='screen-head'><button class='back'>&lsaquo; Back</button><h2>${title}</h2></header><div class='screen-body'></div></div>`;
  root.querySelector('.back').onclick = () => go(back);
  return root.querySelector('.screen-body');
}

export function row(parent, label, control) {
  const r = document.createElement('div');
  r.className = 'row';
  r.innerHTML = `<span>${label}</span>`;
  r.appendChild(control);
  parent.appendChild(r);
}

export function segmented(options, value, onPick) {
  const wrap = document.createElement('div');
  wrap.className = 'seg';
  options.forEach(([val, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (val === value) b.classList.add('on');
    b.onclick = () => {
      wrap.querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      onPick(val);
    };
    wrap.appendChild(b);
  });
  return wrap;
}

// Front view of a boxer: head, shoulders and two gloves placed from the guard pose
export function portrait(skin, guard, size = 100) {
  const glove = (h, side) => {
    const cx = side === 'l' ? 18 + h.x * 0.34 : 82 - h.x * 0.34;
    const cy = 22 + h.y * 0.55;
    const r = 6 + h.z * 0.07;
    return `<circle cx='${cx}' cy='${cy}' r='${r}' fill='#d6372f' stroke='#7a1612' stroke-width='1.5'/>`;
  };
  return `<svg viewBox='0 0 100 100' width='${size}' height='${size}'><ellipse cx='50' cy='88' rx='27' ry='20' fill='${skin}'/><circle cx='50' cy='32' r='15' fill='${skin}'/>${glove(guard.l, 'l')}${glove(guard.r, 'r')}</svg>`;
}
