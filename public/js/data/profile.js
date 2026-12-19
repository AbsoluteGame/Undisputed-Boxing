import { load, save } from '../core/storage.js';
import { GUARD_PRESETS, clonePose } from './guardStyles.js';
import { itemById } from './items.js';

const KEY = 'ub_profile';
const DEFAULT = {
  name: 'Fighter', level: 1, xp: 0, coins: 0, playtimeSec: 0, kos: 0, wins: 0, losses: 0,
  skin: '#c68642', guard: clonePose(GUARD_PRESETS.standard.pose), owned: [], equipped: [],
  ach: {}, badges: {}, showcase: [],
  st: { tkos: 0, streak: 0, best: 0, dodges: 0, counters: 0, crits: 0, cuts: 0, getups: 0, crates: 0, perfect: 0, beat: {} }
};
export const profile = load(KEY, DEFAULT);
// Older saves: add the new fields and drop items that no longer exist
profile.st = { ...DEFAULT.st, ...(profile.st || {}), beat: { ...((profile.st && profile.st.beat) || {}) } };
profile.ach = profile.ach || {};
profile.badges = profile.badges || {};
profile.showcase = profile.showcase || [];
profile.owned = (profile.owned || []).filter(id => itemById(id));
profile.equipped = (profile.equipped || []).filter(id => itemById(id));

export const saveProfile = () => save(KEY, profile);
export const rate = (w, l) => (w + l ? Math.round((w / (w + l)) * 100) : 0);
export const winrate = () => rate(profile.wins, profile.losses);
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

// Equip or unequip an owned item. Only one item fits in each slot.
export function toggleEquip(id) {
  const item = itemById(id);
  if (!item || !profile.owned.includes(id)) return false;
  if (profile.equipped.includes(id)) profile.equipped = profile.equipped.filter(x => x !== id);
  else {
    profile.equipped = profile.equipped.filter(x => { const o = itemById(x); return o && o.slot !== item.slot; });
    profile.equipped.push(id);
  }
  saveProfile();
  return true;
}
