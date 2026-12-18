import { load, save } from './storage.js';

const KEY = 'ub_settings';

export const KEY_LABELS = {
  forward: 'Move forward', back: 'Move back', up: 'Up (uppercut)', down: 'Down (crouch)',
  leanLeft: 'Lean left', leanRight: 'Lean right',
  jabLeft: 'Left jab', jabRight: 'Right jab', hookLeft: 'Left hook', hookRight: 'Right hook',
  block: 'Block', push: 'Push away'
};

export const DEFAULT_KEYS = {
  forward: 'KeyD', back: 'KeyA', up: 'KeyW', down: 'KeyS',
  leanLeft: 'KeyQ', leanRight: 'KeyE',
  jabLeft: 'KeyJ', jabRight: 'KeyL', hookLeft: 'KeyK', hookRight: 'KeyI',
  block: 'Space', push: 'KeyV'
};

export const settings = load(KEY, { resolution: 'high', motionBlur: false, volume: 70, keys: { ...DEFAULT_KEYS } });
settings.keys = { ...DEFAULT_KEYS, ...settings.keys };   // pick up newly added actions
export const saveSettings = () => save(KEY, settings);
export const resolutionScale = () => ({ low: 0.5, medium: 0.75, high: 1 }[settings.resolution] || 1);
