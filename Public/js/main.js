import { init, register, go } from './core/stateMachine.js';
import { startPlaytimeTimer } from './data/profile.js';
import { intro } from './screens/intro.js';
import { mainMenu } from './screens/mainMenu.js';

init(document.getElementById('app'));
register('intro', intro);
register('mainMenu', mainMenu);

startPlaytimeTimer();
go('intro');