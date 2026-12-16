import { go } from '../../core/stateMachine.js';
import { shell } from '../../ui/common.js';

export const character = {
  enter(root) {
    const body = shell(root, 'Character');
    body.innerHTML = `<div class='tiles'>
      <button class='tile' data-go='accessories'>Accessories<small>Buy with coins</small></button>
      <button class='tile' data-go='style'>Change Style<small>Hand position</small></button>
      <button class='tile' data-go='skin'>Skin<small>Skin color</small></button>
    </div>`;
    body.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go); });
  }
};
