const BASE = {
  jabLeft: { side: 1, kind: 'jab' },
  jabRight: { side: -1, kind: 'jab' },
  hookLeft: { side: 1, kind: 'hook' },
  hookRight: { side: -1, kind: 'hook' }
};

// Right-pad button + held left-pad direction -> the move
export function moveFor(button, dir) {
  const b = BASE[button];
  if (b.kind === 'jab') return { side: b.side, type: dir === 'forward' ? 'cross' : 'jab' };
  return { side: b.side, type: dir === 'up' ? 'uppercut' : dir === 'down' ? 'overhand' : 'hook' };
}
