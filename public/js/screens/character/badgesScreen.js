import { shell } from '../../ui/common.js';
import { profile, saveProfile } from '../../data/profile.js';
import { BADGES, checkUnlocks } from '../../data/achievements.js';
import { badgeSVG } from '../../ui/badge.js';
import { announce } from '../../ui/popups.js';

export const badgesScreen = {
  enter(root) {
    const body = shell(root, 'Badges', 'character');

    function detail(b) {
      const got = !!profile.badges[b.id], [cur, max] = b.prog(profile);
      const m = document.createElement('div');
      m.className = 'modal';
      const show = profile.showcase.includes(b.id);
      m.innerHTML = `<div class='modal-box bd'><div class='bigbadge'>${badgeSVG(b, !got)}</div><h2>${b.name}</h2><p>${b.desc}</p>
        <div class='pbar'><i style='width:${Math.min(100, (cur / max) * 100)}%'></i></div><small>${Math.min(cur, max)} / ${max}${got ? ' &middot; Unlocked' : ''}</small>
        <div class='modal-actions'><button class='btn' id='bc'>Close</button>${got ? `<button class='btn primary' id='bs'>${show ? 'Remove from showcase' : 'Showcase'}</button>` : ''}</div></div>`;
      document.body.appendChild(m);
      m.querySelector('#bc').onclick = () => m.remove();
      m.addEventListener('pointerdown', e => { if (e.target === m) m.remove(); });
      const s = m.querySelector('#bs');
      if (s) s.onclick = () => {
        if (show) profile.showcase = profile.showcase.filter(x => x !== b.id);
        else profile.showcase = [...profile.showcase, b.id].slice(-3);
        saveProfile();
        m.remove();
      };
    }

    function draw() {
      body.innerHTML = `<p class='coins-line'>${BADGES.filter(b => profile.badges[b.id]).length} / ${BADGES.length} unlocked &middot; tap a badge for details</p><div class='bgrid'>${BADGES.map((b, i) => {
        const got = !!profile.badges[b.id];
        return `<button class='bcell ${got ? 'got' : ''}' data-id='${b.id}' style='--i:${i}'>${badgeSVG(b, !got)}<small>${got ? b.name : '???'}</small></button>`;
      }).join('')}</div>`;
      body.querySelectorAll('[data-id]').forEach(el => { el.onclick = () => detail(BADGES.find(x => x.id === el.dataset.id)); });
    }
    draw();
    const fresh = checkUnlocks();
    if (fresh.length) { announce(fresh); setTimeout(draw, 300); }
  }
};
