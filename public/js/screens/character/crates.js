import { shell } from '../../ui/common.js';
import { profile, saveProfile, toggleEquip } from '../../data/profile.js';
import { CRATES, RARITY, ORDER, DUP_COINS, rollCrate } from '../../data/items.js';
import { checkUnlocks } from '../../data/achievements.js';
import { itemSVG } from '../../ui/badge.js';
import { announce, confetti } from '../../ui/popups.js';
import { toast } from '../../core/stateMachine.js';
import { sfx } from '../../core/audio.js';

const crateSVG = c => `<svg class='crate' viewBox='0 0 120 110'><defs><linearGradient id='cg${c.id}' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${c.color}'/><stop offset='1' stop-color='#3a2410'/></linearGradient></defs><path d='M10 36 60 12 110 36V84L60 104 10 84Z' fill='url(#cg${c.id})' stroke='#14100a' stroke-width='3'/><path d='M10 36 60 60 110 36M60 60V104' fill='none' stroke='#14100a' stroke-width='3'/><path d='M44 24 60 32 76 24 60 16Z' fill='#ffe9a0'/><text x='60' y='88' text-anchor='middle' font-size='20' font-weight='900' fill='#14100a'>${c.level}</text></svg>`;

export const cratesScreen = {
  enter(root) {
    const body = shell(root, 'Crates', 'character');

    function draw() {
      body.innerHTML = `<p class='coins-line'>${profile.coins} coins &middot; Level ${profile.level}</p><div class='cgrid'>${CRATES.map((c, i) => {
        const lock = profile.level < c.level, poor = profile.coins < c.price;
        return `<div class='ccard' style='--i:${i};--glow:${c.color}'>${crateSVG(c)}<b>${c.name}</b><small>Unlocks at level ${c.level}</small>
          <ul class='odds'>${ORDER.filter(k => c.odds[k]).map(k => `<li style='color:${RARITY[k].color}'><span>${RARITY[k].label}</span><span>${c.odds[k]}%</span></li>`).join('')}</ul>
          <button class='btn primary' data-c='${c.id}' ${lock || poor ? 'disabled' : ''}>${lock ? 'Reach level ' + c.level : c.price + ' coins'}</button></div>`;
      }).join('')}</div>`;
      body.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => open(CRATES.find(c => c.id === b.dataset.c)); });
    }

    function open(c) {
      if (profile.level < c.level || profile.coins < c.price) return toast('Cannot open this crate yet');
      profile.coins -= c.price;
      const item = rollCrate(c);
      const dup = profile.owned.includes(item.id);
      if (dup) profile.coins += DUP_COINS[item.rarity]; else profile.owned.push(item.id);
      profile.st.crates++;
      saveProfile();
      const unlocks = checkUnlocks();
      const r = RARITY[item.rarity], god = item.rarity === 'godlike';

      const ov = document.createElement('div');
      ov.className = 'copen' + (god ? ' godlike' : '');
      ov.style.setProperty('--glow', r.color);
      ov.innerHTML = `<div class='cbox'>${crateSVG(c)}</div><div class='cname'>Opening...</div>`;
      document.body.appendChild(ov);
      sfx.crate();

      setTimeout(() => {
        sfx[god ? 'godlike' : 'achv']();
        ov.innerHTML = `<div class='beams'></div><div class='confetti'></div>
          <div class='reveal r-${item.rarity}'>
            <div class='rlabel' style='color:${r.color}'>${r.label}</div>
            <div class='ricon'>${itemSVG(item)}</div>
            <h2>${item.name}</h2><p>${item.desc}</p>
            ${dup ? `<p class='dup'>Duplicate! +${DUP_COINS[item.rarity]} coins</p>` : ''}
            <div class='uact'>${dup ? '' : `<button class='btn primary' id='cEq'>Equip</button>`}<button class='btn' id='cOk'>Close</button></div>
          </div>`;
        confetti(ov.querySelector('.confetti'), god ? 160 : 60, god ? ['#ff5a5a', '#ffd24a', '#7dff9a', '#5ac8fa', '#c77dff'] : [r.color, '#ffffff']);
        const eq = ov.querySelector('#cEq');
        if (eq) eq.onclick = () => { toggleEquip(item.id); eq.textContent = profile.equipped.includes(item.id) ? 'Equipped' : 'Equip'; };
        ov.querySelector('#cOk').onclick = () => { ov.remove(); draw(); announce(unlocks); };
      }, 1700);
    }
    draw();
  }
};
