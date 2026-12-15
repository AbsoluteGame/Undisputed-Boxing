import { go } from '../core/stateMachine.js';

let handler;
export const intro = {
  enter(root) {
    root.innerHTML = '<div class="intro"><h1>Undisputed<span>Boxing</span></h1><p>Tap or press any key to start</p></div>';
        handler = () => {
      const el = document.documentElement;
      Promise.resolve(el.requestFullscreen?.())
        .then(() => screen.orientation?.lock?.('landscape'))
        .catch(() => {});
      go('mainMenu');
    };
  },
  exit() {
    removeEventListener('pointerdown', handler);
    removeEventListener('keydown', handler);
  }
};