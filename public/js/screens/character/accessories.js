import { shell, segmented } from '../../ui/common.js';
import { profile, toggleEquip } from '../../data/profile.js';
import { ITEMS, RARITY, ORDER, SLOTS } from '../../data/items.js';
import { itemSVG } from '../../ui/badge.js';

export const accessoriesScreen = {
  enter(root) {
    const body = shell(root, 'Accessories', 'character');
    let slot = 'all';
    const bar = segmented([['all', 'All'], ...SLOTS.map(s => [s, s[0].toUpperCase() + s.slice(1)])], slot, v => { slot = v; draw(); });
    const holder = document.createElement('div');
    holder.className = 'accgrid';
    body.append(bar, holder);

    function draw() {
      const owned = ITEMS.filter(i => profile.owned.includes(i.id) && (slot === 'all' || i.slot === slot))
        .sort((a, b) => ORDER.indexOf(b.rarity) - ORDER.indexOf(a.rarity));
      holder.innerHTML = owned.length ? owned.map(i => {
        const eq = profile.equipped.includes(i.id), r = RARITY[i.rarity];
        return `<div class='icard r-${i.rarity}'>${itemSVG(i)}<b>${i.name}</b><small style='color:${r.color}'>${r.label} &middot; ${i.slot}</small><button class='btn ${eq ? 'primary' : ''}' data-id='${i.id}'>${eq ? 'Unequip' : 'Equip'}</button></div>`;
      }).join('') : `<p class='empty'>Nothing here yet. Open crates or earn achievements to get items.</p>`;
      holder.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => { toggleEquip(b.dataset.id); draw(); }; });
    }
    draw();
  }
};
