import { go } from '../../core/stateMachine.js';
import { shell } from '../../ui/common.js';

export const character = {
  enter(root) {
    const body = shell(root, 'Locker');
    body.innerHTML = `<div class='tiles'>
      <button class='tile' data-go='accessories'>Accessories<small>Equip your gear</small></button>
      <button class='tile' data-go='crates'>Crates<small>Open for rare items</small></button>
      <button class='tile' data-go='achievements'>Achievements<small>Earn exclusive rewards</small></button>
      <button class='tile' data-go='badges'>Badges<small>Your trophy wall</small></button>
      <button class='tile' data-go='style'>Change Style<small>Hand position</small></button>
      <button class='tile' data-go='skin'>Skin<small>Skin color</small></button>
    </div>`;
    body.querySelectorAll('[data-go]').forEach((b, i) => { b.style.setProperty('--i', i); b.onclick = () => go(b.dataset.go); });
  }
};
