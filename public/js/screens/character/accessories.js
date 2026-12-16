import { toast } from '../../core/stateMachine.js';
import { shell } from '../../ui/common.js';
import { profile, saveProfile } from '../../data/profile.js';
import { ACCESSORIES } from '../../data/accessories.js';

export const accessoriesScreen = {
  enter(root) {
    const body = shell(root, 'Accessories', 'character');

    const act = id => {
      const a = ACCESSORIES.find(x => x.id === id);
      if (profile.owned.includes(id)) {
        if (profile.equipped.includes(id)) {
          profile.equipped = profile.equipped.filter(x => x !== id);
        } else {
          profile.equipped = profile.equipped.filter(x => ACCESSORIES.find(y => y.id === x).slot !== a.slot);
          profile.equipped.push(id);
        }
      } else if (profile.level < a.level) {
        return toast('Reach level ' + a.level + ' to unlock');
      } else if (profile.coins < a.price) {
        return toast('Not enough coins');
      } else {
        profile.coins -= a.price;
        profile.owned.push(id);
      }
      saveProfile();
      draw();
    };

    const label = a => {
      if (profile.owned.includes(a.id)) return profile.equipped.includes(a.id) ? 'Unequip' : 'Equip';
      return profile.level < a.level ? 'Locked' : a.price + ' coins';
    };

    function draw() {
      body.innerHTML = `<p class='coins-line'>${profile.coins} coins &middot; Level ${profile.level}</p><div class='grid'>${ACCESSORIES.map(a => `<div class='acc'><b>${a.name}</b><small>${a.slot} &middot; Level ${a.level}</small><button class='btn ${profile.equipped.includes(a.id) ? 'primary' : ''}' data-id='${a.id}'>${label(a)}</button></div>`).join('')}</div>`;
      body.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => act(b.dataset.id); });
    }
    draw();
  }
};
