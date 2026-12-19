import { profile, saveProfile } from './profile.js';

// tier: bronze / silver / gold / diamond. prog = [current, target]
export const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Win', desc: 'Win your first fight.', icon: 'trophy', tier: 'bronze', reward: 'wraps', test: p => p.wins >= 1, prog: p => [p.wins, 1] },
  { id: 'wins10', name: '10 Wins', desc: 'Win 10 fights.', icon: 'medal', tier: 'bronze', reward: 'medalBronze', test: p => p.wins >= 10, prog: p => [p.wins, 10] },
  { id: 'wins25', name: '25 Wins', desc: 'Win 25 fights.', icon: 'medal', tier: 'silver', reward: 'medalSilver', test: p => p.wins >= 25, prog: p => [p.wins, 25] },
  { id: 'wins50', name: '50 Wins', desc: 'Win 50 fights.', icon: 'medal', tier: 'gold', reward: 'medalGold', test: p => p.wins >= 50, prog: p => [p.wins, 50] },
  { id: 'wins100', name: '100 Wins', desc: 'Win 100 fights.', icon: 'trophy', tier: 'gold', reward: 'cape', test: p => p.wins >= 100, prog: p => [p.wins, 100] },
  { id: 'tko', name: 'Technical Knockout', desc: 'Win a fight by T-KO.', icon: 'skull', tier: 'silver', reward: 'skullchain', test: p => p.st.tkos >= 1, prog: p => [p.st.tkos, 1] },
  { id: 'beat_easy', name: 'Rookie Slayer', desc: 'Defeat Rookie mode.', icon: 'fist', tier: 'bronze', reward: 'rookieband', test: p => !!p.st.beat.easy, prog: p => [p.st.beat.easy ? 1 : 0, 1] },
  { id: 'beat_medium', name: 'Contender Crusher', desc: 'Defeat Contender mode.', icon: 'fist', tier: 'silver', reward: 'contenderband', test: p => !!p.st.beat.medium, prog: p => [p.st.beat.medium ? 1 : 0, 1] },
  { id: 'beat_hard', name: 'Champion Breaker', desc: 'Defeat Champion mode.', icon: 'fist', tier: 'gold', reward: 'championband', test: p => !!p.st.beat.hard, prog: p => [p.st.beat.hard ? 1 : 0, 1] },
  { id: 'beat_pro', name: 'Legend Killer', desc: 'Defeat Legend mode.', icon: 'crown', tier: 'diamond', reward: 'legendband', test: p => !!p.st.beat.pro, prog: p => [p.st.beat.pro ? 1 : 0, 1] },
  { id: 'wins250', name: 'Living Legend', desc: 'Win 250 fights.', icon: 'belt', tier: 'diamond', reward: 'blackbelt', secret: true, test: p => p.wins >= 250, prog: p => [p.wins, 250] },
  { id: 'wins500', name: 'Undisputed Champion', desc: 'Win 500 fights.', icon: 'crown', tier: 'diamond', reward: 'crown', test: p => p.wins >= 500, prog: p => [p.wins, 500] }
];

export const BADGES = [
  { id: 'streak5', name: 'On Fire', desc: 'Win 5 fights in a row.', icon: 'flame', tier: 'bronze', test: p => p.st.best >= 5, prog: p => [p.st.best, 5] },
  { id: 'unstoppable', name: 'Unstoppable', desc: 'Having a 25 win-streak.', icon: 'bolt', tier: 'diamond', test: p => p.st.best >= 25, prog: p => [p.st.best, 25] },
  { id: 'heavy', name: 'Heavy Hands', desc: 'Score 10 knockouts.', icon: 'fist', tier: 'silver', test: p => p.kos >= 10, prog: p => [p.kos, 10] },
  { id: 'kingko', name: 'Knockout King', desc: 'Score 50 knockouts.', icon: 'crown', tier: 'gold', test: p => p.kos >= 50, prog: p => [p.kos, 50] },
  { id: 'chin', name: 'Iron Chin', desc: 'Get back up from 5 knockdowns.', icon: 'shield', tier: 'silver', test: p => p.st.getups >= 5, prog: p => [p.st.getups, 5] },
  { id: 'slick', name: 'Slippery', desc: 'Dodge 100 punches.', icon: 'wave', tier: 'silver', test: p => p.st.dodges >= 100, prog: p => [p.st.dodges, 100] },
  { id: 'counter', name: 'Counter Puncher', desc: 'Land 25 counter punches.', icon: 'target', tier: 'gold', test: p => p.st.counters >= 25, prog: p => [p.st.counters, 25] },
  { id: 'skull', name: 'Skull Cracker', desc: 'Land 10 critical head shots.', icon: 'skull', tier: 'gold', test: p => p.st.crits >= 10, prog: p => [p.st.crits, 10] },
  { id: 'blood', name: 'Blood Sport', desc: 'Cut your opponent 25 times.', icon: 'drop', tier: 'bronze', test: p => p.st.cuts >= 25, prog: p => [p.st.cuts, 25] },
  { id: 'perfect', name: 'Perfectionist', desc: 'Win a fight without taking a single hit.', icon: 'star', tier: 'diamond', test: p => p.st.perfect >= 1, prog: p => [p.st.perfect, 1] },
  { id: 'crates', name: 'Crate Hunter', desc: 'Open 10 crates.', icon: 'box', tier: 'bronze', test: p => p.st.crates >= 10, prog: p => [p.st.crates, 10] },
  { id: 'marathon', name: 'Iron Man', desc: 'Play for 5 hours.', icon: 'clock', tier: 'silver', test: p => p.playtimeSec >= 18000, prog: p => [Math.floor(p.playtimeSec / 60), 300] }
];

// Unlocks anything newly earned: gives the reward items and returns the list to announce
export function checkUnlocks() {
  const out = [];
  ACHIEVEMENTS.forEach(a => {
    if (!profile.ach[a.id] && a.test(profile)) {
      profile.ach[a.id] = Date.now();
      if (!profile.owned.includes(a.reward)) profile.owned.push(a.reward);
      out.push({ type: 'ach', def: a });
    }
  });
  BADGES.forEach(b => {
    if (!profile.badges[b.id] && b.test(profile)) {
      profile.badges[b.id] = Date.now();
      out.push({ type: 'badge', def: b });
    }
  });
  if (out.length) saveProfile();
  return out;
}
