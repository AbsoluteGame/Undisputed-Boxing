import { go, toast } from '../core/stateMachine.js';
import { profile } from '../data/profile.js';
import { openProfile } from './profilePanel.js';
import { icon } from '../ui/icons.js';

const OPTIONS = [
  ['Solo Play', 'soloSetup', 'solo'],
  ['Multiplayer', null, 'multi'],
  ['Training', 'training', 'training'],
  ['Character', 'character', 'character'],
  ['Settings', 'settings', 'settings'],
  ['Leave', 'leave', 'leave']
];

function render(root) {
  root.innerHTML = `
    <div class="menu">
      <button class="profile-chip" id="profileBtn">
        <span class="lvl">${profile.level}</span>
        <span class="who"><b>${profile.name}</b><small>${profile.coins} coins</small></span>
      </button>
      <h1 class="menu-title">Undisputed<span>Boxing</span></h1>
      <nav class="menu-list">
        ${OPTIONS.map(([label, target, ic]) =>
          `<button data-go="${target}" class="${target ? '' : 'locked'}">${icon(ic)}${label}${target ? '' : ' (locked)'}</button>`).join('')}
      </nav>
    </div>`;
  root.querySelector('#profileBtn').onclick = () => openProfile(() => render(root));
  root.querySelectorAll('[data-go]').forEach(btn => {
    btn.onclick = () => {
      const target = btn.dataset.go;
      if (target === 'null') return toast('Multiplayer is locked for now');
      if (target === 'leave') { window.close(); return go('intro'); }
      go(target);
    };
  });
}

export const mainMenu = { enter: render };
