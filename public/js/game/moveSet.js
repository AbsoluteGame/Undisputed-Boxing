const BASE = {
  jabLeft: { side: 1, kind: 'jab' },
  jabRight: { side: -1, kind: 'jab' },
  hookLeft: { side: 1, kind: 'hook' },
  hookRight: { side: -1, kind: 'hook' }
};

// Right-pad button + held left-pad direction -> the move.
// Jab + FORWARD = cross. Hook + UP = overhand (slow, telegraphed, heavy). Hook + DOWN = uppercut (drive up from a crouch).
export function moveFor(button, dir) {
  const b = BASE[button];
  if (b.kind === 'jab') return { side: b.side, type: dir === 'forward' ? 'cross' : 'jab' };
  return { side: b.side, type: dir === 'up' ? 'overhand' : dir === 'down' ? 'uppercut' : 'hook' };
}
