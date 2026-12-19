export const RARITY = {
  common: { label: 'Common', color: '#9aa4b2' },
  uncommon: { label: 'Uncommon', color: '#5be37d' },
  rare: { label: 'Rare', color: '#4aa3ff' },
  epic: { label: 'Epic', color: '#b565ff' },
  legendary: { label: 'Legendary', color: '#ffb02e' },
  mythic: { label: 'Mythic', color: '#ff3b4a' },
  godlike: { label: 'Godlike', color: '#ffe9ff' }
};
export const ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'godlike'];
export const SLOTS = ['head', 'face', 'neck', 'chest', 'back', 'hands', 'waist', 'aura'];

const it = (id, name, slot, rarity, src, desc) => ({ id, name, slot, rarity, src, desc });
export const ITEMS = [
  // Crate items
  it('headband', 'Fight Headband', 'head', 'common', 'crate', 'A plain white headband.'),
  it('sweatband', 'Sweatband', 'head', 'common', 'crate', 'Keeps the sweat out of your eyes.'),
  it('mouthguard', 'Mouthguard', 'face', 'common', 'crate', 'Protects the teeth.'),
  it('wristbands', 'Wristbands', 'hands', 'common', 'crate', 'Red training wristbands.'),
  it('towel', 'Corner Towel', 'chest', 'common', 'crate', 'Straight from the corner.'),
  it('bandana', 'Street Bandana', 'head', 'uncommon', 'crate', 'A red bandana with a knot.'),
  it('chain', 'Gold Chain', 'neck', 'uncommon', 'crate', 'A heavy gold chain.'),
  it('shades', 'Dark Shades', 'face', 'uncommon', 'crate', 'Too cool to bleed.'),
  it('belt', 'Champion Belt', 'waist', 'rare', 'crate', 'A title belt with a gold plate.'),
  it('spikes', 'Shoulder Spikes', 'chest', 'rare', 'crate', 'Steel spikes on both shoulders.'),
  it('flamegloves', 'Flame Gloves', 'hands', 'rare', 'crate', 'Fists wrapped in fire.'),
  it('neonband', 'Neon Band', 'head', 'rare', 'crate', 'A glowing cyan headband.'),
  it('goldgloves', 'Gold Gloves', 'hands', 'epic', 'crate', 'Solid gold gloves.'),
  it('wings', 'Violet Wings', 'back', 'epic', 'crate', 'Glowing wings that flap.'),
  it('stormgloves', 'Storm Gloves', 'hands', 'epic', 'crate', 'Crackling with lightning.'),
  it('visor', 'Cyber Visor', 'face', 'epic', 'crate', 'A glowing combat visor.'),
  it('halo', 'Golden Halo', 'head', 'legendary', 'crate', 'A holy ring floating above you.'),
  it('aura_gold', 'Golden Aura', 'aura', 'legendary', 'crate', 'Rings of gold energy orbit you.'),
  it('horns', 'Demon Horns', 'head', 'mythic', 'crate', 'Burning horns of a demon.'),
  it('inferno', 'Inferno Aura', 'aura', 'mythic', 'crate', 'You stand in a ring of fire.'),
  it('cosmos', 'Cosmic Ascension', 'aura', 'godlike', 'crate', 'Reality bends around you.'),
  // Achievement rewards
  it('wraps', 'Victory Wraps', 'hands', 'common', 'achievement', 'Green wraps for your first win.'),
  it('medalBronze', 'Bronze Medal', 'chest', 'uncommon', 'achievement', 'Awarded for 10 wins.'),
  it('medalSilver', 'Silver Medal', 'chest', 'rare', 'achievement', 'Awarded for 25 wins.'),
  it('medalGold', 'Gold Medal', 'chest', 'epic', 'achievement', 'Awarded for 50 wins.'),
  it('cape', 'Champion Cape', 'back', 'legendary', 'achievement', 'A crimson cape for a 100-win veteran.'),
  it('skullchain', 'Skull Chain', 'neck', 'epic', 'achievement', 'Only for those who win by T-KO.'),
  it('rookieband', 'Rookie Slayer Band', 'head', 'uncommon', 'achievement', 'Proof you beat Rookie mode.'),
  it('contenderband', 'Contender Crusher Band', 'head', 'rare', 'achievement', 'Proof you beat Contender mode.'),
  it('championband', 'Champion Breaker Band', 'head', 'epic', 'achievement', 'Proof you beat Champion mode.'),
  it('legendband', 'Legend Killer Band', 'head', 'legendary', 'achievement', 'Proof you beat Legend mode.'),
  it('blackbelt', 'Black & Gold Belt', 'waist', 'mythic', 'achievement', 'The secret belt of a 250-win legend.'),
  it('crown', 'Crown of the Undisputed', 'head', 'godlike', 'achievement', 'A glowing gold crown with its own aura.')
];
export const itemById = id => ITEMS.find(i => i.id === id);

// Crates unlock at a level and cost coins. Higher crates have better odds (percent).
export const CRATES = [
  { id: 'c5', name: 'Bronze Crate', level: 5, price: 150, color: '#c4803a', odds: { common: 60, uncommon: 28, rare: 10, epic: 2 } },
  { id: 'c15', name: 'Silver Crate', level: 15, price: 500, color: '#c9d3df', odds: { uncommon: 40, rare: 38, epic: 17, legendary: 5 } },
  { id: 'c30', name: 'Godly Crate', level: 30, price: 1500, color: '#ffd24a', odds: { rare: 40, epic: 35, legendary: 18, mythic: 6.95, godlike: 0.05 } }
];
export const DUP_COINS = { common: 20, uncommon: 50, rare: 120, epic: 300, legendary: 800, mythic: 2000, godlike: 10000 };

export function rollCrate(crate) {
  let r = Math.random() * 100;
  let pick = ORDER.find(k => crate.odds[k]);
  for (const k of ORDER) {
    const w = crate.odds[k] || 0;
    if (r < w) { pick = k; break; }
    r -= w;
  }
  const pool = ITEMS.filter(i => i.src === 'crate' && i.rarity === pick);
  return pool[Math.floor(Math.random() * pool.length)];
}
