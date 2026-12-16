// Hand positions: x = inward (0 wide, 100 across the face), y = drop (0 at the head, 100 at the belt), z = forward (0 close, 100 extended)
export const GUARD_PRESETS = {
  standard: { label: 'Standard', pose: { l: { x: 55, y: 35, z: 60 }, r: { x: 70, y: 35, z: 20 } } },
  phillyShell: { label: 'Philly Shell', pose: { l: { x: 40, y: 75, z: 80 }, r: { x: 80, y: 30, z: 20 } } },
  crossGuard: { label: 'Cross-Guard', pose: { l: { x: 90, y: 40, z: 60 }, r: { x: 90, y: 40, z: 30 } } },
  highGuard: { label: 'High Guard', pose: { l: { x: 85, y: 10, z: 20 }, r: { x: 85, y: 10, z: 20 } } }
};

export const clonePose = pose => JSON.parse(JSON.stringify(pose));
