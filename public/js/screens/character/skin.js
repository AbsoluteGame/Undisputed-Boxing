import { shell } from '../../ui/common.js';
import { mountPreview } from '../../ui/preview3d.js';
import { profile, saveProfile } from '../../data/profile.js';

const SKINS = ['#f6d7bd', '#f1c9a5', '#e0ac69', '#c68642', '#a8693a', '#8d5524', '#6b4423', '#4a2f1b'];
let preview;

export const skinScreen = {
  enter(root) {
    const body = shell(root, 'Skin', 'character');
    body.innerHTML = `<div class='cols'><div class='prev threed' id='prev'></div><div class='ctrl'><div class='swatches' id='sw'></div></div></div>`;
    const sw = body.querySelector('#sw');
    preview = mountPreview(body.querySelector('#prev'), false);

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
      };
      sw.appendChild(b);
    });
  },
  exit() { if (preview) preview.destroy(); preview = null; }
};
