export const DIFFICULTIES = {
  easy: { label: 'Rookie', level: [1, 3], stat: [20, 45], wins: [1, 6], losses: [3, 10] },
  medium: { label: 'Contender', level: [4, 8], stat: [40, 65], wins: [8, 20], losses: [5, 12] },
  hard: { label: 'Champion', level: [9, 15], stat: [60, 85], wins: [25, 50], losses: [3, 10] },
  pro: { label: 'Legend', level: [16, 25], stat: [80, 100], wins: [60, 120], losses: [0, 6] }
};

const NAMES = ['Iron Mike', 'Rocky Jr', 'The Hammer', 'Jab Master', 'Lightning', 'Steel Fist', 'Ghost', 'Big Left', 'Bulldog', 'Razor'];
const SKINS = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#6b4423'];
const rand = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = list => list[rand(0, list.length - 1)];

import { GUARD_PRESETS, clonePose } from './guardStyles.js';

export function makeBot(key) {
  const d = DIFFICULTIES[key];
  const wins = rand(...d.wins);
  return {
    name: pick(NAMES),
    level: rand(...d.level),
    wins,
    losses: rand(...d.losses),
    kos: rand(0, Math.floor(wins * 0.7)),
    skin: pick(SKINS),
    guard: clonePose(pick(Object.values(GUARD_PRESETS)).pose),
    stats: { power: rand(...d.stat), speed: rand(...d.stat), defense: rand(...d.stat), stamina: rand(...d.stat) }
  };
}
