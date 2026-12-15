import { go, toast } from '../core/stateMachine.js';
import { profile } from '../data/profile.js';
import { openProfile } from './profilePanel.js';

const OPTIONS = [
  ['Solo Play', 'soloSetup'],
  ['Multiplayer', null],
  ['Training', 'training'],
  ['Character', 'character'],
  ['Settings', 'settings'],
  ['Leave', 'leave']
];

function render(root) {
  root.innerHTML = `
    <div class="menu">
      <button class="profile-chip" id="profileBtn">
        <div><b>${profile.name}</b><small>Level ${profile.level}</small></div>
        <span class="coins">${profile.coins} coins</span>
      </button>
      <h1 class="menu-title">Undisputed<span>Boxing</span></h1>
      <nav class="menu-list">
        ${OPTIONS.map(([label, target]) =>
          `<button data-go="${target}" class="${target ? '' : 'locked'}">${label}${target ? '' : ' (locked)'}</button>`).join('')}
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