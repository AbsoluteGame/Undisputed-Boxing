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

// Screens that use Three.js load on demand, so the menus still work if the 3D library fails to load
const lazy = (path, name) => {
  let mod;
  return {
    async enter(root, params) { mod = (await import(path))[name]; mod.enter(root, params); },
    exit() { mod && mod.exit && mod.exit(); }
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
