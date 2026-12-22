import { go } from '../core/stateMachine.js';
import { icon } from '../ui/icons.js';

let handler;

function goFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  Promise.resolve(el.requestFullscreen())
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
}

export const intro = {
  enter(root) {
    root.innerHTML = `<div class="intro"><div class="logo-glove">${icon('solo')}</div><h1>Undisputed<span>Boxing</span></h1><p>Tap or press any key to start</p><div class="intro-ver">Beta</div></div>`;
    handler = () => {
      goFullscreen();
      go('mainMenu');
    };
    // pointerup (not pointerdown) so Chrome allows fullscreen on touch
    addEventListener('pointerup', handler, { once: true });
    addEventListener('keydown', handler, { once: true });
  },
  exit() {
    removeEventListener('pointerup', handler);
    removeEventListener('keydown', handler);
  }
};
