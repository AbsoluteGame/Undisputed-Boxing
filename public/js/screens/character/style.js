import { shell, portrait } from '../../ui/common.js';
import { profile, saveProfile } from '../../data/profile.js';
import { GUARD_PRESETS, clonePose } from '../../data/guardStyles.js';

const AXES = [['x', 'Inward'], ['y', 'Drop'], ['z', 'Forward']];

export const styleScreen = {
  enter(root) {
    const body = shell(root, 'Change Style', 'character');
    body.innerHTML = `<div class='cols'><div class='prev' id='prev'></div><div class='ctrl'><div class='seg' id='presets'></div><div id='sliders'></div></div></div>`;
    const prev = body.querySelector('#prev');
    const presets = body.querySelector('#presets');
    const sliders = body.querySelector('#sliders');

    const drawPreview = () => { prev.innerHTML = portrait(profile.skin, profile.guard, 200); };

    function drawSliders() {
      sliders.innerHTML = '';
      [['l', 'Left hand'], ['r', 'Right hand']].forEach(([hand, title]) => {
        const h = document.createElement('h3');
        h.textContent = title;
        sliders.appendChild(h);
        AXES.forEach(([axis, name]) => {
          const r = document.createElement('div');
          r.className = 'row';
          r.innerHTML = `<span>${name}</span>`;
          const inp = document.createElement('input');
          inp.type = 'range'; inp.min = 0; inp.max = 100; inp.value = profile.guard[hand][axis];
          inp.oninput = () => { profile.guard[hand][axis] = +inp.value; drawPreview(); };
          inp.onchange = saveProfile;
          r.appendChild(inp);
          sliders.appendChild(r);
        });
      });
    }

    Object.values(GUARD_PRESETS).forEach(p => {
      const b = document.createElement('button');
      b.textContent = p.label;
      b.onclick = () => { profile.guard = clonePose(p.pose); saveProfile(); drawPreview(); drawSliders(); };
      presets.appendChild(b);
    });

    drawPreview();
    drawSliders();
  }
};
