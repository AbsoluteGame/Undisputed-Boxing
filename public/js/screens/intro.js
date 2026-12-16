import { go } from '../core/stateMachine.js';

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
    root.innerHTML = '<div class="intro"><h1>Undisputed<span>Boxing</span></h1><p>Tap or press any key to start</p></div>';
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
