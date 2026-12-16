import { shell, row, segmented } from '../ui/common.js';
import { settings, saveSettings, KEY_LABELS, DEFAULT_KEYS } from '../core/settings.js';

const pretty = code => code.replace('Key', '').replace('Digit', '');

export const settingsScreen = {
  enter(root) {
    const body = shell(root, 'Settings');
    row(body, 'Resolution', segmented([['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], settings.resolution, v => { settings.resolution = v; saveSettings(); }));
    row(body, 'Motion blur', segmented([[false, 'Off'], [true, 'On']], settings.motionBlur, v => { settings.motionBlur = v; saveSettings(); }));
    const vol = document.createElement('input');
    vol.type = 'range'; vol.min = 0; vol.max = 100; vol.value = settings.volume;
    vol.oninput = () => { settings.volume = +vol.value; saveSettings(); };
    row(body, 'Volume', vol);

    const h = document.createElement('h3');
    h.textContent = 'Keybinds (PC)';
    body.appendChild(h);
    Object.entries(KEY_LABELS).forEach(([action, label]) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = pretty(settings.keys[action]);
      b.onclick = () => {
        b.textContent = 'Press a key...';
        addEventListener('keydown', e => {
          e.preventDefault();
          settings.keys[action] = e.code;
          saveSettings();
          b.textContent = pretty(e.code);
        }, { once: true });
      };
      row(body, label, b);
    });

    const reset = document.createElement('button');
    reset.className = 'btn start';
    reset.textContent = 'Reset keybinds';
    reset.onclick = () => { settings.keys = { ...DEFAULT_KEYS }; saveSettings(); settingsScreen.enter(root); };
    body.appendChild(reset);
  }
};
