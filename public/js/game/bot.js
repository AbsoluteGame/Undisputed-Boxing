const TYPES = ['jab', 'jab', 'jab', 'cross', 'hook', 'hook', 'uppercut', 'overhand'];

// The bot works on the whole ring floor: it closes the distance, backs off, circles and attacks
export class Bot {
  constructor(fighter, target) {
    this.f = fighter;
    this.t = target;
    this.s = fighter.stats;
    this.want = { x: 0, z: 0 };
    this.cool = 1;
    this.blockT = 0;
    this.leanT = 0;
    this.leanDir = 1;
    this.mode = 'back';
    this.saw = false;
    this.circleT = 0;
    this.circle = 0;
  }

  update(dt, tryPunch) {
    const f = this.f, t = this.t;
    const st = 0.55 + 0.45 * f.stamina / 100;
    const dx = t.root.position.x - f.root.position.x, dz = t.root.position.z - f.root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001, nx = dx / dist, nz = dz / dist;
    this.cool -= dt; this.blockT -= dt; this.leanT -= dt; this.circleT -= dt;

    if (t.punch && !this.saw && dist < 1.6) {
      this.saw = true;
      const r = Math.random(), blockChance = this.s.defense / 140;
      if (r < blockChance) this.blockT = 0.55;
      else if (r < blockChance + 0.25) {
        this.leanT = 0.45;
        this.mode = Math.random() < 0.5 ? 'back' : 'roll';
        this.leanDir = Math.random() < 0.5 ? 1 : -1;
      }
    }
    if (!t.punch) this.saw = false;

    f.blocking = this.blockT > 0 && !f.punch;
    if (this.leanT > 0 && !f.down) {
      f.dodge = this.mode;
      f.leanT = this.leanDir;
      f.crouchT = this.mode === 'roll' ? 0.55 : 0.1;
    } else {
      f.dodge = null;
      f.leanT = 0;
      f.crouchT = 0;
    }

    if (this.circleT <= 0) {
      this.circleT = 1 + Math.random() * 1.5;
      this.circle = Math.random() < 0.4 ? 0 : (Math.random() < 0.5 ? -1 : 1);
    }
    const gap = dist - 1.0, stun = f.stagger > 0 || f.down;
    let sp = stun ? 0 : (gap > 0.15 ? 1 : gap < -0.15 ? -0.7 : 0) * (1.1 + this.s.speed / 120) * st;
    let sc = stun ? 0 : this.circle * 0.9 * st;
    if (f.blocking) { sp *= 0.3; sc *= 0.3; }
    this.want.x = nx * sp + nz * sc;
    this.want.z = nz * sp - nx * sc;

    if (this.cool <= 0 && dist < 1.2 && !f.blocking && !f.down) {
      const aggr = 0.35 + this.s.speed / 200;
      if (Math.random() < aggr * dt * 3) {
        const type = TYPES[Math.floor(Math.random() * TYPES.length)];
        if (tryPunch(f, type, Math.random() < 0.5 ? 1 : -1)) this.cool = (0.3 + (1 - this.s.speed / 100) * 0.6) / st;
      }
    }
  }
}
