import { go } from '../core/stateMachine.js';
import { profile, rate } from '../data/profile.js';
import { makeBot, DIFFICULTIES } from '../data/difficulties.js';
import { portrait } from '../ui/common.js';

const card = (f, side) => `<div class='fcard ${side}'>${portrait(f.skin, f.guard, 120)}<h3>${f.name}</h3><div class='lv'>Level ${f.level}</div><div>W ${f.wins} (${f.kos} KO) &middot; L ${f.losses}</div><div class='wr'>${rate(f.wins, f.losses)}% win rate</div></div>`;

export const versusIntro = {
  enter(root, params = {}) {
    const diff = params.difficulty || 'medium';
    const minutes = params.minutes || 2;
    const bot = makeBot(diff);
    root.innerHTML = `<div class='versus'>${card(profile, 'left')}<div class='vs'>VS<small>${DIFFICULTIES[diff].label} &middot; ${minutes} min</small></div>${card(bot, 'right')}<div class='vs-actions'><button class='btn' id='vBack'>Back</button><button class='btn primary' id='vGo'>Fight</button></div></div>`;
    root.querySelector('#vBack').onclick = () => go('soloSetup');
    root.querySelector('#vGo').onclick = () => go('match', { difficulty: diff, minutes, bot });
  }
};
