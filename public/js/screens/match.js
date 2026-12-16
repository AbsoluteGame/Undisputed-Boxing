import * as THREE from 'three';
import { go } from '../core/stateMachine.js';
import { profile, saveProfile } from '../data/profile.js';
import { createWorld } from '../game/scene.js';
import { Fighter } from '../game/fighter.js';
import { Bot } from '../game/bot.js';
import { PUNCHES, resolve } from '../game/combat.js';
import { moveFor } from '../game/moveSet.js';
import { mountControls } from '../ui/touchControls.js';
import { sfx } from '../core/audio.js';

const BONUS = { easy: 0, medium: 20, hard: 50, pro: 100 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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
      </div><div class='banner' id='banner'></div></div>`;
    const el = root.querySelector('.match');
    const $ = id => root.querySelector('#' + id);

    world = createWorld(root.querySelector('.stage'));
    const lv = Math.min(profile.level, 20);
    const base = 45 + lv * 2;
    const player = new Fighter({ skin: profile.skin, guard: profile.guard, accessories: profile.equipped, stats: { power: base, speed: base, defense: base, stamina: base } });
    const foe = new Fighter({ skin: bd.skin, guard: bd.guard, stats: bd.stats, trunks: 0x2a6fd6, glove: 0x2a6fd6 });
    player.root.position.set(0, 0, -1.5);
    foe.root.position.set(0, 0, 1.5);
    foe.root.rotation.y = Math.PI;
    world.scene.add(player.root, foe.root);
    const bot = new Bot(foe, player);
    controls = mountControls(el);

    let state = 'countdown', remaining = minutes * 60, shake = 0, resultTimer;
    const camPos = new THREE.Vector3();

    const banner = text => {
      const b = $('banner');
      b.textContent = text;
      b.classList.remove('show');
      void b.offsetWidth;
      b.classList.add('show');
    };

    const tryPunch = (f, type, side) => {
      const c = PUNCHES[type].cost;
      if (state !== 'fight' || f.down || f.stamina < c || f.stagger > 0.15) return false;
      if (f.punch && !f.punch.canNext) return false;
      f.stamina -= c;
      f.startPunch(type, side, PUNCHES[type].dur);
      f.blocking = false;
      sfx.whoosh();
      return true;
    };

    const peak = (att, def) => p => {
      const r = resolve(att, def, p);
      if (r.result === 'hit') {
        sfx.hit(r.dmg / 8);
        shake = def === player ? 1.4 : 0.8;
        if (r.ko) endMatch('ko', att);
      } else if (r.result === 'block') {
        sfx.block();
      }
    };
    player.onPeak = peak(player, foe);
    foe.onPeak = peak(foe, player);

    controls.onPunch = btn => {
      const m = moveFor(btn, controls.dir);
      tryPunch(player, m.type, m.side);
    };
    controls.onDash = dir => {
      if (state !== 'fight' || player.down || player.dashCd > 0 || player.stamina < 10) return;
      player.stamina -= 10;
      player.dashT = 0.18;
      player.dashV = dir === 'forward' ? 7 : -7;
      player.dashCd = 0.8;
    };

    const move = (f, other, vz, dt) => {
      let z = clamp(f.root.position.z + vz * dt, -3.5, 3.5);
      z = f === player ? Math.min(z, other.root.position.z - 0.95) : Math.max(z, other.root.position.z + 0.95);
      f.root.position.z = z;
    };

    function endMatch(kind, winner) {
      if (state === 'over') return;
      state = 'over';
      sfx.bell();
      let w = winner;
      if (kind === 'time') w = player.hp > foe.hp ? player : foe.hp > player.hp ? foe : null;
      if (kind === 'ko') { (w === player ? foe : player).down = true; sfx.ko(); banner('KO!'); }
      else banner('TIME');
      resultTimer = setTimeout(() => showResult(kind, w), kind === 'ko' ? 2000 : 900);
      timers.push(resultTimer);
    }

    function showResult(kind, winner) {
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
      let pv = 0;
      if (fighting && !player.down) {
        if (player.dashT > 0) { pv = player.dashV; player.dashT -= dt; }
        else {
          const slow = player.punch || player.stagger > 0.15 ? 0.5 : 1;
          pv = (controls.dir === 'forward' ? 1 : controls.dir === 'back' ? -1 : 0) * 1.8 * (0.8 + player.stats.speed / 250) * slow;
        }
        player.crouchT = controls.dir === 'down' ? 1 : 0;
        player.leanT = controls.lean;
        player.blocking = controls.block && !player.punch;
      } else if (!player.down) {
        player.crouchT = 0; player.leanT = 0; player.blocking = false;
      }
      if (fighting) bot.update(dt, tryPunch);
      else bot.vz = 0;

      move(player, foe, pv, dt);
      move(foe, player, bot.vz, dt);
      player.update(dt, pv);
      foe.update(dt, bot.vz);

      [player, foe].forEach(f => {
        if (!f.punch && !f.down) f.stamina = Math.min(100, f.stamina + (10 + f.stats.stamina * 0.12) * dt);
      });

      if (fighting) {
        remaining -= dt;
        if (remaining <= 0) { remaining = 0; endMatch('time'); }
      }
      const m = Math.floor(remaining / 60), s = Math.floor(remaining % 60);
      $('timer').textContent = m + ':' + String(s).padStart(2, '0');
      $('hpL').style.width = player.hp + '%';
      $('hpR').style.width = foe.hp + '%';
      $('stL').style.width = player.stamina + '%';

      const pz = player.root.position.z, fz = foe.root.position.z;
      camPos.set(0, 1.85, Math.max(pz - 3.0, -5.0));
      world.camera.position.lerp(camPos, 1 - Math.exp(-6 * dt));
      if (shake > 0) {
        world.camera.position.x += (Math.random() - 0.5) * shake * 0.1;
        world.camera.position.y += (Math.random() - 0.5) * shake * 0.1;
        shake = Math.max(0, shake - dt * 4);
      }
      world.camera.lookAt(0, 1.35, pz + (fz - pz) * 0.6);
    }

    let last = performance.now();
    const tick = now => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      world.renderer.render(world.scene, world.camera);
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
