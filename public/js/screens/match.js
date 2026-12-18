import * as THREE from 'three';
import { go } from '../core/stateMachine.js';
import { profile, saveProfile } from '../data/profile.js';
import { createWorld } from '../game/scene.js';
import { Fighter } from '../game/fighter.js';
import { Bot } from '../game/bot.js';
import { PUNCHES, punchDuration, checkContact, applyHit } from '../game/combat.js';
import { moveFor } from '../game/moveSet.js';
import { mountControls } from '../ui/touchControls.js';
import { sfx } from '../core/audio.js';

const BONUS = { easy: 0, medium: 20, hard: 50, pro: 100 };
const LABEL = { critical: 'Critical damage', clean: 'Clean hit', glance: 'Glancing blow', body: 'Body shot', block: 'Blocked', partial: 'Partial block', dodge: 'Dodged', miss: 'Miss' };
const CLS = { critical: 'crit', clean: 'hit', glance: 'glance', body: 'hit', block: 'block', partial: 'block', dodge: 'dodge', miss: 'miss' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

let raf, world, controls, timers = [];

export const match = {
  enter(root, params = {}) {
    const diff = params.difficulty || 'medium';
    const minutes = params.minutes || 2;
    const bd = params.bot;
    root.innerHTML = `<div class='match'><div class='stage'></div>
      <div class='hud'>
        <div class='hbar'><span class='nm'>${profile.name}</span><div class='bar'><i id='hpL'></i></div><div class='bar st'><i id='stL'></i></div></div>
        <div class='timer' id='timer'></div>
        <div class='hbar right'><span class='nm'>${bd.name}</span><div class='bar'><i id='hpR'></i></div></div>
      </div>
      <div class='feed left' id='feedL'></div><div class='feed right' id='feedR'></div>
      <div class='banner' id='banner'></div><div class='vig'></div><div class='bars'></div><div class='flash' id='flash'></div>
      <div class='replay' id='replay' hidden><span id='rlabel'></span><button class='btn' id='rskip'>Skip</button></div></div>`;
    const el = root.querySelector('.match');
    const $ = id => root.querySelector('#' + id);
    const feeds = { L: $('feedL'), R: $('feedR') };

    world = createWorld(root.querySelector('.stage'));
    const cam = world.camera;
    cam.fov = 36;
    cam.updateProjectionMatrix();
    cam.position.set(0, 1.6, 4.6);

    const lv = Math.min(profile.level, 20);
    const base = 45 + lv * 2;
    const player = new Fighter({ skin: profile.skin, guard: profile.guard, accessories: profile.equipped, stats: { power: base, speed: base, defense: base, stamina: base } });
    const foe = new Fighter({ skin: bd.skin, guard: bd.guard, stats: bd.stats, trunks: 0x2a6fd6, glove: 0x2a6fd6 });
    // Side view: you on the left facing right, the opponent on the right facing left
    player.dir = 1; player.root.rotation.y = Math.PI / 2; player.root.position.set(-1.4, 0, 0);
    foe.dir = -1; foe.root.rotation.y = -Math.PI / 2; foe.root.position.set(1.4, 0, 0);
    world.scene.add(player.root, foe.root);
    const bot = new Bot(foe, player);
    controls = mountControls(el);

    let state = 'countdown', remaining = minutes * 60, shake = 0, hitStop = 0, simT = 0, impactT = 0, failed = false;
    let koWinner = null, koLoser = null, koReal = 0, timeScale = 1, thudded = false;
    const frames = [];
    let rf = [], rIdx = 0, rT = 0, angle = 0;
    const camTarget = new THREE.Vector3(0, 1.6, 4.6), headV = new THREE.Vector3(), look = new THREE.Vector3(0, 1.2, 0), _v = new THREE.Vector3(), hitV = new THREE.Vector3(), pelV = new THREE.Vector3();

    // Impact sparks
    const sparks = [];
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      m.visible = false;
      m.userData = { v: new THREE.Vector3(), life: 0 };
      world.scene.add(m);
      sparks.push(m);
    }
    const burst = (pos, color, n) => {
      let k = 0;
      for (const s of sparks) {
        if (s.userData.life <= 0 && k < n) {
          s.position.copy(pos);
          s.userData.v.set((Math.random() - 0.5) * 3, Math.random() * 2.5 + 0.5, (Math.random() - 0.5) * 3);
          s.userData.life = 0.5;
          s.material.color.set(color);
          s.visible = true;
          k++;
        }
      }
    };
    const stepSparks = dt => {
      for (const s of sparks) {
        const u = s.userData;
        if (u.life > 0) {
          u.life -= dt;
          u.v.y -= 9 * dt;
          s.position.addScaledVector(u.v, dt);
          s.material.opacity = Math.max(0, u.life / 0.5);
          if (u.life <= 0) s.visible = false;
        }
      }
    };

    const banner = text => {
      const b = $('banner');
      b.textContent = text;
      b.classList.remove('show');
      void b.offsetWidth;
      b.classList.add('show');
    };
    const flash = () => {
      const f = $('flash');
      f.classList.remove('go');
      void f.offsetWidth;
      f.classList.add('go');
    };

    const popup = (side, kind, dmg) => {
      const feed = feeds[side];
      const d = document.createElement('div');
      d.className = 'pop ' + CLS[kind];
      d.innerHTML = `<b>${LABEL[kind]}</b>${dmg != null ? `<span>-${Math.round(dmg)}</span>` : ''}`;
      feed.appendChild(d);
      while (feed.children.length > 4) feed.firstChild.remove();
      timers.push(setTimeout(() => d.remove(), 1700));
    };

    const tryPunch = (f, type, side) => {
      const c = PUNCHES[type].cost;
      if (state !== 'fight' || f.down || f.stamina < c || f.stagger > 0.15) return false;
      if (f.punch && !f.punch.canNext) return false;
      f.stamina -= c;
      f.startPunch(type, side, punchDuration(type, f));
      f.blocking = false;
      sfx.whoosh();
      return true;
    };

    controls.onPunch = btn => {
      const m = moveFor(btn, controls.dir);
      tryPunch(player, m.type, m.side);
    };
    controls.onDash = dir => {
      if (state !== 'fight' || player.down || player.dashCd > 0 || player.stamina < 10) return;
      player.stamina -= 10;
      player.vx += (dir === 'forward' ? 7 : -7);
      player.dashCd = 0.8;
    };

    const constrain = () => {
      [player, foe].forEach(f => { f.root.position.x = clamp(f.root.position.x, -3.2, 3.2); });
      const gap = foe.root.position.x - player.root.position.x;
      if (gap < 0.75) {
        const push = (0.75 - gap) / 2;
        player.root.position.x -= push;
        foe.root.position.x += push;
        if (player.vx > 0) player.vx = 0;
        if (foe.vx < 0) foe.vx = 0;
      }
    };

    function onHit(att, def, p, c) {
      const r = applyHit(att, def, p, c);
      const side = def === player ? 'L' : 'R';
      popup(side, r.kind, r.dmg);
      def.pointWorld(c.region === 'head' ? 'head' : 'chest', hitV);
      if (r.kind === 'block' || r.kind === 'partial') {
        sfx.block();
        burst(hitV, 0x5ac8fa, 4);
      } else {
        sfx.hit(r.dmg / 8);
        burst(hitV, r.kind === 'critical' ? 0xff5a2a : 0xffffff, r.kind === 'critical' ? 14 : 7);
        shake = def === player ? 1.4 : 0.9;
        hitStop = r.kind === 'critical' ? 0.08 : 0.04;
      }
      if (r.ko) startKO(att, def, r.dmg);
    }

    // ---- Knockout sequence: freeze, slow-motion collapse with an orbiting camera, two replays, title ----
    function startKO(att, def, dmg) {
      state = 'ko';
      koWinner = att; koLoser = def;
      def.hp = 0;
      def.startFall(clamp(dmg / 10, 0.6, 2));
      att.blocking = false;
      hitStop = 0.4;
      koReal = 0; timeScale = 0.2; thudded = false;
      impactT = simT;
      shake = 2.2;
      el.classList.add('cine');
      $('replay').hidden = false;
      $('rlabel').textContent = 'SLOW MOTION';
      $('rskip').onclick = showTitle;
      flash();
      sfx.ko();
      sfx.drone();
    }

    function startReplay() {
      state = 'replay';
      rf = frames.filter(f => f.t >= impactT - 0.3);
      angle = 0; rIdx = 0; rT = rf[0].t;
      $('rlabel').textContent = 'REPLAY 1/2';
      cam.fov = 30;
      cam.updateProjectionMatrix();
      cam.position.set(0, 1.7, 3.0);
    }

    function stepReplay(dt) {
      rT += dt * 0.5;
      while (rIdx + 1 < rf.length && rf[rIdx + 1].t <= rT) rIdx++;
      const fr = rf[rIdx];
      player.restore(fr.s[0]);
      foe.restore(fr.s[1]);
      player.root.updateMatrixWorld(true);
      foe.root.updateMatrixWorld(true);
      koLoser.pointWorld('head', headV);
      const a = koWinner.dir;
      const span = Math.max(0.1, rf[rf.length - 1].t - rf[0].t), prog = clamp((rT - rf[0].t) / span, 0, 1);
      if (angle === 0) camTarget.set(headV.x - a * (0.8 + 0.5 * prog), headV.y + 0.1, 3.0 - 0.7 * prog);
      else camTarget.set(headV.x + a * (1.6 - 0.5 * prog), headV.y - 0.35 + 0.3 * prog, -2.6 + 0.4 * prog);
      cam.position.lerp(camTarget, 1 - Math.exp(-8 * dt));
      cam.lookAt(headV);
      if (rT > rf[rf.length - 1].t + 0.4) {
        if (angle === 0) {
          angle = 1; rIdx = 0; rT = rf[0].t;
          $('rlabel').textContent = 'REPLAY 2/2';
          koLoser.pointWorld('head', headV);
          cam.position.set(headV.x + koWinner.dir * 1.6, headV.y - 0.35, -2.6);
        } else {
          showTitle();
        }
      }
    }

    function showTitle() {
      if (state === 'title' || state === 'over') return;
      state = 'title';
      $('replay').hidden = true;
      const t = document.createElement('div');
      t.className = 'kotitle';
      t.innerHTML = `<div>KNOCKED OUT!<small>${koWinner === player ? profile.name : bd.name} wins</small></div>`;
      el.appendChild(t);
      sfx.bell();
      timers.push(setTimeout(() => { t.remove(); showResult('ko', koWinner); }, 2600));
    }

    function endMatch() {
      if (state !== 'fight') return;
      state = 'over';
      sfx.bell();
      banner('TIME');
      const w = player.hp > foe.hp ? player : foe.hp > player.hp ? foe : null;
      timers.push(setTimeout(() => showResult('time', w), 900));
    }

    function showResult(kind, winner) {
      state = 'over';
      el.classList.remove('cine');
      cam.fov = 36;
      cam.updateProjectionMatrix();
      const won = winner === player, draw = !winner;
      const koWin = won && kind === 'ko';
      const coins = draw ? 15 : won ? 40 + BONUS[diff] + (koWin ? 20 : 0) : 10;
      const xp = draw ? 20 : won ? 50 + BONUS[diff] / 2 : 15;
      if (won) { profile.wins++; if (koWin) profile.kos++; } else if (!draw) profile.losses++;
      profile.coins += coins;
      profile.xp += xp;
      let up = 0;
      while (profile.xp >= profile.level * 100) { profile.xp -= profile.level * 100; profile.level++; up++; }
      saveProfile();
      const box = document.createElement('div');
      box.className = 'result';
      box.innerHTML = `<div class='result-box'><h2>${draw ? 'Draw' : won ? 'Victory' : 'Defeat'}</h2><p>${kind === 'ko' ? 'Knockout' : 'Decision'}</p><p class='gold'>+${coins} coins &middot; +${xp} XP</p>${up ? `<p class='gold'>Level up! You are level ${profile.level}</p>` : ''}<div class='seg'><button class='btn' id='rMenu'>Menu</button><button class='btn primary' id='rAgain'>Rematch</button></div></div>`;
      el.appendChild(box);
      box.querySelector('#rMenu').onclick = () => go('mainMenu');
      box.querySelector('#rAgain').onclick = () => go('versusIntro', { difficulty: diff, minutes });
    }

    [['3', 600], ['2', 1600], ['1', 2600], ['FIGHT!', 3600]].forEach(([t, ms]) => timers.push(setTimeout(() => {
      banner(t);
      sfx.beep(t === 'FIGHT!');
      if (t === 'FIGHT!') { state = 'fight'; sfx.bell(); }
    }, ms)));

    function step(dt) {
      const fighting = state === 'fight';
      const sdt = state === 'ko' ? dt * timeScale : dt;
      let want = 0;
      if (fighting && !player.down) {
        const slow = player.punch || player.stagger > 0.15 ? 0.5 : 1;
        want = (controls.dir === 'forward' ? 1 : controls.dir === 'back' ? -1 : 0) * 2.2 * (0.8 + player.stats.speed / 250) * slow;
        player.crouchT = controls.dir === 'down' ? 1 : 0;
        player.leanT = controls.lean;
        player.blocking = controls.block && !player.punch;
      } else if (!player.down) {
        player.crouchT = 0; player.leanT = 0; player.blocking = false;
      }
      if (fighting) bot.update(dt, tryPunch);
      else bot.vx = 0;

      player.desiredV = want;
      foe.desiredV = bot.vx;
      player.update(sdt);
      foe.update(sdt);
      constrain();
      player.root.updateMatrixWorld(true);
      foe.root.updateMatrixWorld(true);
      player.trackGloves(sdt);
      foe.trackGloves(sdt);

      [[player, foe], [foe, player]].forEach(([att, def]) => {
        if (state === 'fight' && att.punch) {
          const c = checkContact(att, def, att.punch, THREE.Vector3);
          if (c) onHit(att, def, att.punch, c);
        }
        const lp = att.lastPunch;
        if (lp) {
          att.lastPunch = null;
          if (state === 'fight' && !lp.hit && lp.minDist < 0.7) {
            if (Math.abs(def.lean) > 0.4 || def.crouch > 0.4) popup(def === player ? 'L' : 'R', 'dodge');
            else if (att === player) popup('L', 'miss');
          }
        }
      });

      [player, foe].forEach(f => {
        if (!f.punch && !f.down) f.stamina = Math.min(100, f.stamina + (10 + f.stats.stamina * 0.12) * sdt);
      });

      if (state === 'fight') {
        remaining -= dt;
        if (remaining <= 0) { remaining = 0; endMatch(); }
      }
      if (state === 'ko') {
        koReal += dt;
        timeScale = koReal < 2.4 ? 0.2 : Math.min(1, 0.2 + ((koReal - 2.4) / 0.7) * 0.8);
        if (!thudded && koReal > 0.2 && koLoser.pelvisY() < 0.3) {
          thudded = true;
          sfx.thud();
          shake = 1.2;
        }
        if (koReal >= 3.4) startReplay();
      }
      const m = Math.floor(remaining / 60), s = Math.floor(remaining % 60);
      $('timer').textContent = m + ':' + String(s).padStart(2, '0');
      $('hpL').style.width = player.hp + '%';
      $('hpR').style.width = foe.hp + '%';
      $('stL').style.width = player.stamina + '%';

      if (state === 'fight' || state === 'ko') {
        simT += sdt;
        frames.push({ t: simT, s: [player.snapshot(), foe.snapshot()] });
        if (frames.length > 420) frames.shift();
      }

      if (state === 'ko') {
        // Cinematic camera: slow orbit and push-in on the fighter going down
        const prog = clamp(koReal / 3, 0, 1);
        koLoser.pointWorld('head', headV);
        koLoser.pointWorld('chest', pelV);
        const a = koWinner.dir, th = 0.15 + prog * 0.85, dist = mix(3.4, 2.0, smooth(prog));
        camTarget.set(pelV.x - a * Math.sin(th) * dist, 1.0 + 0.5 * (1 - prog), Math.cos(th) * dist);
        cam.position.lerp(camTarget, 1 - Math.exp(-4 * dt));
        look.lerp(_v.set(pelV.x, mix(pelV.y, headV.y, 0.5), pelV.z), 1 - Math.exp(-6 * dt));
        cam.fov = mix(36, 27, smooth(prog));
        cam.updateProjectionMatrix();
        cam.lookAt(look);
      } else {
        // Audience camera, panning and pulling back with the fighters
        const px = player.root.position.x, fx = foe.root.position.x;
        const mid = (px + fx) / 2, span = Math.abs(fx - px);
        camTarget.set(mid * 0.8, 1.6, 4.4 + Math.max(0, span - 2.2) * 0.55);
        cam.position.lerp(camTarget, 1 - Math.exp(-5 * dt));
        if (shake > 0) {
          cam.position.x += (Math.random() - 0.5) * shake * 0.1;
          cam.position.y += (Math.random() - 0.5) * shake * 0.1;
          shake = Math.max(0, shake - dt * 4);
        }
        look.lerp(_v.set(mid * 0.9, 1.2, 0), 1 - Math.exp(-6 * dt));
        cam.lookAt(look);
      }
    }

    let last = performance.now();
    const tick = now => {
      raf = requestAnimationFrame(tick);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      try {
        stepSparks(dt);
        if (state === 'replay') stepReplay(dt);
        else if (hitStop > 0) hitStop -= dt;
        else if (state !== 'title') step(dt);
      } catch (err) {
        if (!failed) { failed = true; (window.__err || console.error)('match: ' + (err && err.stack ? err.stack : err)); }
      }
      world.renderer.render(world.scene, cam);
    };
    raf = requestAnimationFrame(tick);
  },

  exit() {
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    timers = [];
    if (controls) controls.destroy();
    if (world) world.dispose();
    controls = null;
    world = null;
  }
};
