import { go } from '../../core/stateMachine.js';
import { shell } from '../../ui/common.js';
import { ICONS } from '../../ui/badge.js';

const TILES = [
  ['accessories', 'Accessories', 'Equip your gear', 'glove'],
  ['crates', 'Crates', 'Open for rare items', 'box'],
  ['achievements', 'Achievements', 'Earn exclusive rewards', 'trophy'],
  ['badges', 'Badges', 'Your trophy wall', 'shield'],
  ['style', 'Change Style', 'Hand position', 'fist'],
  ['skin', 'Skin', 'Skin color', 'aura']
];

export const character = {
  enter(root) {
    const body = shell(root, 'Locker');
    body.innerHTML = `<div class='tiles'>${TILES.map(([k, t, d, ic], i) =>
      `<button class='tile' data-go='${k}' style='--i:${i}'><span class='tico'><svg viewBox='0 0 24 24'>${ICONS[ic]}</svg></span>${t}<small>${d}</small></button>`).join('')}</div>`;
    body.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
  }
};
