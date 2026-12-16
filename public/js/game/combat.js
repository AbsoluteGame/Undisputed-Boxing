export const PUNCHES = {
  jab: { dur: 0.22, dmg: 4, cost: 4 },
  cross: { dur: 0.3, dmg: 8, cost: 8 },
  hook: { dur: 0.34, dmg: 9, cost: 8 },
  uppercut: { dur: 0.36, dmg: 11, cost: 9 },
  overhand: { dur: 0.38, dmg: 12, cost: 10 }
};
export const REACH = 1.4;

// Called when a punch reaches its peak. Applies damage and returns what happened.
export function resolve(att, def, p) {
  const dist = Math.abs(att.root.position.z - def.root.position.z);
  if (def.down || dist > REACH) return { result: 'miss' };
  const t = p.type;
  const leaned = Math.abs(def.lean) > 0.5 && t !== 'hook' && t !== 'uppercut';
  const ducked = def.crouch > 0.5 && t !== 'uppercut';
  if (leaned || ducked) return { result: 'dodge' };

  let dmg = PUNCHES[t].dmg * (0.6 + att.stats.power / 150) * (1 - def.stats.defense / 400);
  if (def.crouch > 0.5 && t === 'uppercut') dmg *= 1.3;
  if (def.blocking && !def.punch) {
    def.stamina = Math.max(0, def.stamina - dmg * 0.8);
    def.hp = Math.max(1, def.hp - dmg * 0.1);
    def.stagger = Math.max(def.stagger, 0.08);
    return { result: 'block' };
  }
  def.hp = Math.max(0, def.hp - dmg);
  def.stagger = 0.3;
  return { result: 'hit', dmg, ko: def.hp <= 0 };
}
