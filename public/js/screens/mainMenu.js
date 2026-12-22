import { go, toast } from '../core/stateMachine.js';
import { profile } from '../data/profile.js';
import { BADGES } from '../data/achievements.js';
import { badgeSVG } from '../ui/badge.js';
import { openProfile } from './profilePanel.js';
import { icon } from '../ui/icons.js';

const OPTIONS = [
  ['Solo Play', 'soloSetup', 'solo'],
  ['Multiplayer', null, 'multi'],
  ['Training', 'training', 'training'],
  ['Locker', 'character', 'character'],
  ['Settings', 'settings', 'settings'],
  ['Leave', 'leave', 'leave']
];
const RANKS = ['Rookie', 'Amateur', 'Contender', 'Pro', 'Champion', 'Legend'];

function render(root) {
  const p = Math.min(100, Math.round((profile.xp / (profile.level * 100)) * 100));
  const rank = RANKS[Math.min(RANKS.length - 1, Math.floor(profile.level / 5))];
  const show = profile.showcase.map(id => BADGES.find(b => b.id === id)).filter(Boolean);
  root.innerHTML = `
    <div class="menu">
      <button class="profile-chip" id="profileBtn">
        <span class="lvl" style="--p:${p}"><b>${profile.level}</b></span>
        <span class="who"><b>${profile.name}</b><small>${rank} &middot; <i class="coin"></i>${profile.coins}</small></span>
      </button>
      <h1 class="menu-title">Undisputed<span>Boxing</span></h1>
      <nav class="menu-list">
        ${OPTIONS.map(([label, target, ic], i) =>
          `<button data-go="${target}" style="--i:${i}" class="${target ? '' : 'locked'}">${icon(ic)}<span>${label}${target ? '' : ' (locked)'}</span></button>`).join('')}
      </nav>
      <div class="menu-card">
        <div class="mc-row"><span>Record</span><b>${profile.wins} - ${profile.losses}</b></div>
        <div class="mc-row"><span>Knockouts</span><b>${profile.kos}</b></div>
        <div class="mc-row"><span>Win streak</span><b>${profile.st.streak}</b></div>
        ${show.length ? `<div class="mc-badges">${show.map(b => `<div class="sbadge">${badgeSVG(b)}</div>`).join('')}</div>` : `<div class="mc-empty">Earn badges to show them here</div>`}
      </div>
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
