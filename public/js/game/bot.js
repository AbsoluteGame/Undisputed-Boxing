const TYPES = ['jab', 'jab', 'jab', 'cross', 'hook', 'hook', 'uppercut', 'overhand'];

export class Bot {
  constructor(fighter, target) {
    this.f = fighter;
    this.t = target;
    this.s = fighter.stats;
    this.vz = 0;
    this.cool = 1;
    this.blockT = 0;
    this.leanT = 0;
    this.leanDir = 1;
    this.saw = false;
  }

  update(dt, tryPunch) {
    const f = this.f, t = this.t;
    const dist = Math.abs(f.root.position.z - t.root.position.z);
    const dir = Math.sign(t.root.position.z - f.root.position.z);
    this.cool -= dt; this.blockT -= dt; this.leanT -= dt;

    if (t.punch && !this.saw && dist < 1.7) {
      this.saw = true;
      const r = Math.random(), blockChance = this.s.defense / 140;
      if (r < blockChance) this.blockT = 0.55;
      else if (r < blockChance + 0.25) { this.leanT = 0.4; this.leanDir = Math.random() < 0.5 ? 1 : -1; }
    }
    if (!t.punch) this.saw = false;

    f.blocking = this.blockT > 0 && !f.punch;
    f.leanT = this.leanT > 0 ? this.leanDir : 0;
    f.crouchT = 0;

    const gap = dist - 1.15;
    this.vz = f.stagger > 0 || f.down ? 0 : (gap > 0.2 ? dir : gap < -0.2 ? -dir * 0.7 : 0) * (1.1 + this.s.speed / 120);
    if (f.blocking) this.vz *= 0.3;

    if (this.cool <= 0 && dist < 1.35 && !f.blocking && !f.down) {
      const aggr = 0.35 + this.s.speed / 200;
      if (Math.random() < aggr * dt * 3) {
        const type = TYPES[Math.floor(Math.random() * TYPES.length)];
        if (tryPunch(f, type, Math.random() < 0.5 ? 1 : -1)) this.cool = 0.3 + (1 - this.s.speed / 100) * 0.6;
      }
    }
  }
}
