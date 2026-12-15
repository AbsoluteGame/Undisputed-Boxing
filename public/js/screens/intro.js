import { go } from '../core/stateMachine.js';

let handler;
export const intro = {
  enter(root) {
    root.innerHTML = '<div class="intro"><h1>Undisputed<span>Boxing</span></h1><p>Tap or press any key to start</p></div>';
    handler = () => go('mainMenu');
    addEventListener('pointerdown', handler, { once: true });
    addEventListener('keydown', handler, { once: true });
  },
  exit() {
    removeEventListener('pointerdown', handler);
    removeEventListener('keydown', handler);
  }
};