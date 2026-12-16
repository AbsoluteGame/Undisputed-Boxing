import { init, register, go } from './core/stateMachine.js';
import { startPlaytimeTimer } from './data/profile.js';
import { intro } from './screens/intro.js';
import { mainMenu } from './screens/mainMenu.js';
import { soloSetup } from './screens/soloSetup.js';
import { versusIntro } from './screens/versusIntro.js';
import { settingsScreen } from './screens/settingsScreen.js';
import { character } from './screens/character/hub.js';
import { accessoriesScreen } from './screens/character/accessories.js';
import { styleScreen } from './screens/character/style.js';
import { skinScreen } from './screens/character/skin.js';

init(document.getElementById('app'));
register('intro', intro);
register('mainMenu', mainMenu);
register('soloSetup', soloSetup);
register('versusIntro', versusIntro);
register('settings', settingsScreen);
register('character', character);
register('accessories', accessoriesScreen);
register('style', styleScreen);
register('skin', skinScreen);
// Not built yet: training, match

startPlaytimeTimer();
go('intro');
