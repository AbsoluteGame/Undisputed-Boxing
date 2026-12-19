import { go } from '../core/stateMachine.js';
import { icon } from '../ui/icons.js';

const OPTS = [
  ['Punching Bag', 'bag', 'A heavy bag that swings when you hit it.'],
  ['Dummy', 'dummy', 'A sparring dummy. Switch it Active at the top.'],
  ['Back', 'back', '']
];

const ART = `<svg viewBox='0 0 260 220'>
  <g class='tbag'><line x1='70' y1='0' x2='70' y2='40' stroke='#7a8494' stroke-width='4'/><rect x='46' y='40' width='48' height='120' rx='22' fill='#b02820' stroke='#14100a' stroke-width='4'/><rect x='46' y='72' width='48' height='8' fill='#14100a'/><rect x='46' y='120' width='48' height='8' fill='#14100a'/></g>
  <g class='tdummy'><circle cx='185' cy='62' r='20' fill='#9a8873' stroke='#14100a' stroke-width='4'/><rect x='160' y='86' width='50' height='70' rx='14' fill='#9a8873' stroke='#14100a' stroke-width='4'/><rect x='150' y='96' width='14' height='50' rx='7' fill='#d6372f' stroke='#14100a' stroke-width='3'/><rect x='206' y='96' width='14' height='50' rx='7' fill='#d6372f' stroke='#14100a' stroke-width='3'/><rect x='172' y='156' width='12' height='50' fill='#9a8873' stroke='#14100a' stroke-width='3'/><rect x='188' y='156' width='12' height='50' fill='#9a8873' stroke='#14100a' stroke-width='3'/></g>
</svg>`;

export const trainingMenu = {
  enter(root) {
    root.innerHTML = `<div class='menu trainmenu'>
      <h1 class='menu-title'>Training<span>Mode</span></h1>
      <nav class='menu-list'>${OPTS.map(([l, k, d], i) => `<button data-k='${k}' style='--i:${i}'>${icon(k === 'back' ? 'leave' : 'training')}${l}${d ? `<small>${d}</small>` : ''}</button>`).join('')}</nav>
      <div class='tm-art'>${ART}</div></div>`;
    root.querySelectorAll('[data-k]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.k;
        if (k === 'back') go('mainMenu');
        else go('match', { training: { target: k, active: false } });
      };
    });
  }
};
