import { badgeSVG, itemSVG } from './badge.js';
import { RARITY, itemById } from '../data/items.js';
import { profile, toggleEquip } from '../data/profile.js';
import { sfx } from '../core/audio.js';

const queue = [];
let busy = false;

export function confetti(host, n, colors) {
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i');
    b.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s;transform:rotate(${Math.random() * 360}deg)`;
    host.appendChild(b);
  }
}

// Achievement / badge unlock popups, shown one after another
export function announce(list) {
  list.forEach(e => queue.push(e));
  if (!busy) next();
}

function next() {
  const e = queue.shift();
  if (!e) { busy = false; return; }
  busy = true;
  const isAch = e.type === 'ach';
  const item = isAch ? itemById(e.def.reward) : null;
  const rar = item ? RARITY[item.rarity] : null;
  const box = document.createElement('div');
  box.className = 'unlock';
  box.innerHTML = `<div class='rays'></div><div class='confetti'></div>
    <div class='ucard ${item ? 'r-' + item.rarity : ''}'>
      <div class='ulabel'>${isAch ? 'Achievement unlocked' : 'Badge unlocked'}</div>
      <div class='uicon'>${badgeSVG(e.def)}</div>
      <h2>${e.def.name}</h2><p>${e.def.desc}</p>
      ${item ? `<div class='ureward'>${itemSVG(item)}<div><small>New item</small><b style='color:${rar.color}'>${item.name}</b><span>${rar.label} &middot; ${item.slot}</span></div></div>` : ''}
      <div class='uact'>${item ? `<button class='btn primary' id='uEq'>Equip</button>` : ''}<button class='btn' id='uOk'>Continue</button></div>
    </div>`;
  document.body.appendChild(box);
  confetti(box.querySelector('.confetti'), item && item.rarity === 'godlike' ? 150 : 80, ['#ffd24a', '#ffffff', '#ff5a4a', '#5ac8fa', '#7dff9a']);
  sfx.achv();
  const eq = box.querySelector('#uEq');
  if (eq) {
    eq.onclick = () => {
      toggleEquip(item.id);
      eq.textContent = profile.equipped.includes(item.id) ? 'Equipped' : 'Equip';
    };
  }
  box.querySelector('#uOk').onclick = () => { box.remove(); setTimeout(next, 150); };
}
