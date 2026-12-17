import { init, register, go } from './core/stateMachine.js';
import { startPlaytimeTimer } from './data/profile.js';
import { sfx } from './core/audio.js';
import { intro } from './screens/intro.js';
import { mainMenu } from './screens/mainMenu.js';
import { soloSetup } from './screens/soloSetup.js';
import { versusIntro } from './screens/versusIntro.js';
import { settingsScreen } from './screens/settingsScreen.js';
import { character } from './screens/character/hub.js';
import { accessoriesScreen } from './screens/character/accessories.js';

// Any script error shows in a red box at the top of the screen, so problems can be reported exactly
const showErr = msg => {
  let b = document.getElementById('err');
  if (!b) {
    b = document.createElement('pre');
    b.id = 'err';
    b.style.cssText = 'position:fixed;left:0;top:0;right:0;max-height:40vh;overflow:auto;margin:0;padding:6px;background:rgba(120,0,0,.9);color:#fff;font:11px monospace;z-index:99;pointer-events:none;white-space:pre-wrap';
    document.body.appendChild(b);
  }
  b.textContent += msg + '\n';
};
window.__err = showErr;
addEventListener('error', e => showErr(e.message + ' @' + String(e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', e => showErr('Promise: ' + ((e.reason && e.reason.message) || e.reason)));

// Screens that use Three.js load on demand, so the menus still work if the 3D library fails to load
const lazy = (path, name) => {
  let mod;
  return {
    async enter(root, params) {
      try { mod = (await import(path))[name]; } catch (e) { showErr('Could not load ' + path + ': ' + e.message); return; }
      mod.enter(root, params);
    },
    exit() { if (mod && mod.exit) mod.exit(); }
  };
};

init(document.getElementById('app'));
register('intro', intro);
register('mainMenu', mainMenu);
register('soloSetup', soloSetup);
register('versusIntro', versusIntro);
register('settings', settingsScreen);
register('character', character);
register('accessories', accessoriesScreen);
register('style', lazy('./screens/character/style.js', 'styleScreen'));
register('skin', lazy('./screens/character/skin.js', 'skinScreen'));
register('match', lazy('./screens/match.js', 'match'));
// Not built yet: training

document.addEventListener('pointerup', e => {
  sfx.unlock();
  if (e.target.closest && e.target.closest('button')) sfx.click();
});

startPlaytimeTimer();
go('intro');
