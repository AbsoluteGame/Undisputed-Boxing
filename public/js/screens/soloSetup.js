import { go } from '../core/stateMachine.js';
import { shell, row, segmented } from '../ui/common.js';
import { DIFFICULTIES } from '../data/difficulties.js';

export const soloSetup = {
  enter(root) {
    const body = shell(root, 'Solo Play');
    let difficulty = 'medium';
    let minutes = 2;
    row(body, 'Difficulty', segmented(Object.entries(DIFFICULTIES).map(([k, d]) => [k, d.label]), difficulty, v => { difficulty = v; }));
    row(body, 'Time limit', segmented([[1, '1 min'], [2, '2 min'], [3, '3 min'], [5, '5 min']], minutes, v => { minutes = v; }));
    const start = document.createElement('button');
    start.className = 'btn primary start';
    start.textContent = 'Find opponent';
    start.onclick = () => go('versusIntro', { difficulty, minutes });
    body.appendChild(start);
  }
};
