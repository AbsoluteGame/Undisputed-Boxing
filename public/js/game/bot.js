const TYPES = ['jab', 'jab', 'jab', 'cross', 'hook', 'hook', 'uppercut', 'overhand'];

export class Bot {
  constructor(fighter, target) {
    this.f = fighter;
    this.t = target;
    this.s = fighter.stats;
    this.vx = 0;
    this.cool = 1;
    this.blockT = 0;
    this.leanT = 0;
    this.leanDir = 1;
    this.mode = 'back';
    this.saw = false;
  }

  update(dt, tryPunch) {
    const f = this.f, t = this.t;
    const st = 0.55 + 0.45 * f.stamina / 100;   // a tired bot moves and punches slower
    const dist = Math.abs(f.root.position.x - t.root.position.x);
    const toward = Math.sign(t.root.position.x - f.root.position.x);
    this.cool -= dt; this.blockT -= dt; this.leanT -= dt;

    if (t.punch && !this.saw && dist < 1.6) {
      this.saw = true;
      const r = Math.random(), blockChance = this.s.defense / 140;
      if (r < blockChance) this.blockT = 0.55;
      else if (r < blockChance + 0.25) {
        // Ali-style evasion: lean back, or roll under with a weave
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

    const gap = dist - 1.0;
    this.vx = f.stagger > 0 || f.down ? 0 : (gap > 0.15 ? toward : gap < -0.15 ? -toward * 0.7 : 0) * (1.1 + this.s.speed / 120) * st;
    if (f.blocking) this.vx *= 0.3;

    if (this.cool <= 0 && dist < 1.2 && !f.blocking && !f.down) {
      const aggr = 0.35 + this.s.speed / 200;
      if (Math.random() < aggr * dt * 3) {
        const type = TYPES[Math.floor(Math.random() * TYPES.length)];
        if (tryPunch(f, type, Math.random() < 0.5 ? 1 : -1)) this.cool = (0.3 + (1 - this.s.speed / 100) * 0.6) / st;
      }
    }
  }
}
