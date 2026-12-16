import { shell, portrait } from '../../ui/common.js';
import { profile, saveProfile } from '../../data/profile.js';

const SKINS = ['#f6d7bd', '#f1c9a5', '#e0ac69', '#c68642', '#a8693a', '#8d5524', '#6b4423', '#4a2f1b'];

export const skinScreen = {
  enter(root) {
    const body = shell(root, 'Skin', 'character');
    body.innerHTML = `<div class='cols'><div class='prev' id='prev'></div><div class='ctrl'><div class='swatches' id='sw'></div></div></div>`;
    const prev = body.querySelector('#prev');
    const sw = body.querySelector('#sw');
    const drawPreview = () => { prev.innerHTML = portrait(profile.skin, profile.guard, 200); };

    SKINS.forEach(color => {
      const b = document.createElement('button');
      b.className = 'swatch' + (color === profile.skin ? ' on' : '');
      b.style.background = color;
      b.setAttribute('aria-label', 'Skin ' + color);
      b.onclick = () => {
        profile.skin = color;
        saveProfile();
        sw.querySelectorAll('.swatch').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        drawPreview();
      };
      sw.appendChild(b);
    });
    drawPreview();
  }
};
