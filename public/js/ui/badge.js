import { RARITY } from '../data/items.js';

const TIERS = { bronze: ['#e8a56a', '#8b4f21'], silver: ['#f1f5fa', '#8995a6'], gold: ['#ffe680', '#c78a12'], diamond: ['#c4f6ff', '#4a6df0'] };
const GEMS = { bronze: 1, silver: 2, gold: 3, diamond: 5 };

// 24x24 glyphs, drawn with currentColor
export const ICONS = {
  flame: `<path d='M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3-1-3 0-6 1-9z'/>`,
  bolt: `<path d='M13 2 5 14h6l-1 8 9-13h-6z'/>`,
  fist: `<path d='M7 11V8a1.5 1.5 0 0 1 3 0V7a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v1.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-4a1.5 1.5 0 0 1 2.5-1.5z'/>`,
  crown: `<path d='M3 8l4 4 5-7 5 7 4-4-2 11H5z'/>`,
  shield: `<path d='M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z'/>`,
  wave: `<path d='M4 6l8 6-8 6V6zm9 0l8 6-8 6V6z'/>`,
  target: `<circle cx='12' cy='12' r='9' fill='none' stroke='currentColor' stroke-width='2'/><circle cx='12' cy='12' r='5' fill='none' stroke='currentColor' stroke-width='2'/><circle cx='12' cy='12' r='1.8'/>`,
  skull: `<path d='M12 2a8 8 0 0 0-8 8c0 3 1.5 5 3 6v3h2v-2h2v2h2v-2h2v2h2v-3c1.5-1 3-3 3-6a8 8 0 0 0-8-8z'/><circle cx='9' cy='11' r='2' fill='#000'/><circle cx='15' cy='11' r='2' fill='#000'/>`,
  drop: `<path d='M12 2c3 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11z'/>`,
  star: `<path d='M12 2l3 7 7 .8-5.3 4.7 1.6 7.2L12 18l-6.3 3.7 1.6-7.2L2 9.8 9 9z'/>`,
  box: `<path d='M3 7l9-4 9 4v10l-9 4-9-4z'/><path d='M3 7l9 4 9-4M12 11v10' fill='none' stroke='#000' stroke-opacity='.4' stroke-width='1.5'/>`,
  clock: `<circle cx='12' cy='12' r='9'/><path d='M12 6v6l4 2' fill='none' stroke='#000' stroke-width='2'/>`,
  trophy: `<path d='M7 3h10v4a5 5 0 0 1-10 0zM4 4h3v3a3 3 0 0 1-3-3zm16 0h-3v3a3 3 0 0 0 3-3zM11 12h2v4h3v3H8v-3h3z'/>`,
  medal: `<circle cx='12' cy='15' r='6'/><path d='M7 2h4l1 7-3 1zM17 2h-4l-1 7 3 1z'/>`,
  belt: `<path d='M2 8h20v8H2z'/><circle cx='12' cy='12' r='4.5' fill='#000' fill-opacity='.35'/><circle cx='12' cy='12' r='2.5'/>`,
  glove: `<path d='M7 10V6.5a2 2 0 0 1 4 0V5a2 2 0 0 1 4 0v5a5 5 0 0 1 3 4.5V19H7v-4.5A5 5 0 0 1 6 12z'/>`,
  band: `<rect x='2' y='9' width='20' height='6' rx='3'/>`,
  shades: `<path d='M2 9h20v3a4 4 0 0 1-8 0 2 2 0 0 0-4 0 4 4 0 0 1-8 0z'/>`,
  chain: `<circle cx='12' cy='12' r='8' fill='none' stroke='currentColor' stroke-width='2.5' stroke-dasharray='3 2'/>`,
  cape: `<path d='M6 3h12l3 18-9-3-9 3z'/>`,
  aura: `<circle cx='12' cy='12' r='9' fill='none' stroke='currentColor' stroke-width='2'/><circle cx='12' cy='12' r='5.5' fill='none' stroke='currentColor' stroke-width='2'/><circle cx='12' cy='12' r='2'/>`,
  wings: `<path d='M12 4C8 6 4 9 2 16c4-2 7-2 10 2 3-4 6-4 10-2-2-7-6-10-10-12z'/>`,
  halo: `<ellipse cx='12' cy='8' rx='8' ry='3' fill='none' stroke='currentColor' stroke-width='2.5'/><circle cx='12' cy='16' r='4'/>`,
  horns: `<path d='M3 4c2 6 4 8 6 9l1-3C8 9 6 7 3 4zm18 0c-2 6-4 8-6 9l-1-3c2-1 4-3 7-6zM8 14h8v6H8z'/>`,
  towel: `<path d='M4 5h16v6l-3 9H7L4 11z'/>`,
  spikes: `<path d='M4 18l3-12 3 12zm7 0l3-12 3 12z'/>`
};
const SLOT_GLYPH = { head: 'band', face: 'shades', neck: 'chain', chest: 'medal', back: 'cape', hands: 'glove', waist: 'belt', aura: 'aura' };
const ITEM_GLYPH = { crown: 'crown', halo: 'halo', horns: 'horns', wings: 'wings', spikes: 'spikes', towel: 'towel', skullchain: 'skull', legendband: 'crown' };

let uid = 0;

// A shield badge: tier-coloured metal rim, dark face, glowing icon, tier gems and a light sweep
export function badgeSVG(def, locked = false) {
  const [c1, c2] = TIERS[def.tier] || TIERS.bronze, id = 'bg' + (uid++);
  const icon = ICONS[def.icon] || ICONS.star;
  const n = GEMS[def.tier] || 1;
  const gems = Array.from({ length: n }, (_, i) => `<circle cx='${50 + (i - (n - 1) / 2) * 9}' cy='95' r='2.6' fill='${c1}' stroke='#000' stroke-opacity='.5' stroke-width='.8'/>`).join('');
  return `<svg class='badge t-${def.tier}${locked ? ' locked' : ''}' viewBox='0 0 100 112'>
    <defs>
      <linearGradient id='${id}a' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient>
      <linearGradient id='${id}b' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#2c3647'/><stop offset='1' stop-color='#0e121a'/></linearGradient>
      <clipPath id='${id}c'><path d='M50 8 L88 24 V58 C88 80 70 94 50 102 C30 94 12 80 12 58 V24 Z'/></clipPath>
    </defs>
    <path d='M50 2 L96 21 V58 C96 85 75 102 50 110 C25 102 4 85 4 58 V21 Z' fill='url(#${id}a)' stroke='#1a1208' stroke-width='3'/>
    <path d='M50 8 L88 24 V58 C88 80 70 94 50 102 C30 94 12 80 12 58 V24 Z' fill='url(#${id}b)'/>
    <path d='M50 14 L82 27 V57 C82 76 67 88 50 95 C33 88 18 76 18 57 V27 Z' fill='none' stroke='${c1}' stroke-opacity='.45' stroke-width='1.2'/>
    <g clip-path='url(#${id}c)'><rect class='shine' x='-40' y='0' width='22' height='120' fill='#fff' opacity='.28'/></g>
    <g transform='translate(26 26) scale(2)' fill='${c1}' color='${c1}' class='bicon'>${icon}</g>
    ${gems}
  </svg>`;
}

// Hexagon frame for items, coloured by rarity
export function itemSVG(item) {
  const r = RARITY[item.rarity], g = ICONS[ITEM_GLYPH[item.id] || SLOT_GLYPH[item.slot]] || ICONS.star;
  return `<svg class='itemico r-${item.rarity}' viewBox='0 0 64 64'>
    <polygon points='32,3 58,18 58,46 32,61 6,46 6,18' fill='#141a24' stroke='${r.color}' stroke-width='3'/>
    <polygon points='32,9 52,21 52,43 32,55 12,43 12,21' fill='none' stroke='${r.color}' stroke-opacity='.35' stroke-width='1'/>
    <g transform='translate(16 16) scale(1.33)' fill='${r.color}' color='${r.color}'>${g}</g>
  </svg>`;
}
