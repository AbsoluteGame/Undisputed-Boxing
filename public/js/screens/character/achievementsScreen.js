import { shell } from '../../ui/common.js';
import { profile, toggleEquip } from '../../data/profile.js';
import { ACHIEVEMENTS, checkUnlocks } from '../../data/achievements.js';
import { itemById, RARITY } from '../../data/items.js';
import { badgeSVG } from '../../ui/badge.js';
import { announce } from '../../ui/popups.js';

export const achievementsScreen = {
  enter(root) {
    const body = shell(root, 'Achievements', 'character');
    const got = ACHIEVEMENTS.filter(a => profile.ach[a.id]).length;
    function draw() {
      body.innerHTML = `<p class='coins-line'>${ACHIEVEMENTS.filter(a => profile.ach[a.id]).length} / ${ACHIEVEMENTS.length} unlocked</p><div class='alist'>${ACHIEVEMENTS.map((a, i) => {
        const done = !!profile.ach[a.id], item = itemById(a.reward), [cur, max] = a.prog(profile);
        const hide = a.secret && !done;
        return `<div class='arow ${done ? 'done' : ''}' style='--i:${i}'>
          <div class='abadge'>${badgeSVG(hide ? { ...a, icon: 'star' } : a, !done)}</div>
          <div class='ainfo'><b>${hide ? '???' : a.name}</b><span>${hide ? 'A secret achievement. Keep winning.' : a.desc}</span>
            <div class='pbar'><i style='width:${Math.min(100, (cur / max) * 100)}%'></i></div>
            <small>${hide ? 'Reward: ???' : 'Reward: <b style="color:' + RARITY[item.rarity].color + '">' + item.name + '</b>'}</small></div>
          ${done ? `<button class='btn ${profile.equipped.includes(item.id) ? 'primary' : ''}' data-id='${item.id}'>${profile.equipped.includes(item.id) ? 'Unequip' : 'Equip'}</button>` : ''}
        </div>`;
      }).join('')}</div>`;
      body.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => { toggleEquip(b.dataset.id); draw(); }; });
    }
    draw();
    const fresh = checkUnlocks();
    if (fresh.length) { announce(fresh); setTimeout(draw, 300); }
    void got;
  }
};
