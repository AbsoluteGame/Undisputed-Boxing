import { load, save } from '../core/storage.js';

const KEY = 'ub_profile';
const DEFAULT = { name: 'Fighter', level: 1, xp: 0, coins: 0, playtimeSec: 0, kos: 0, wins: 0, losses: 0 };
export const profile = load(KEY, DEFAULT);

export const saveProfile = () => save(KEY, profile);
export function winrate() {
  const games = profile.wins + profile.losses;
  return games ? Math.round((profile.wins / games) * 100) : 0;
}
export function rename(name) {
  const clean = name.trim().slice(0, 14);
  if (clean) { profile.name = clean; saveProfile(); }
}
export function formatPlaytime() {
  const m = Math.floor(profile.playtimeSec / 60);
  return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
}
export function startPlaytimeTimer() {
  setInterval(() => { profile.playtimeSec += 5; saveProfile(); }, 5000);
}