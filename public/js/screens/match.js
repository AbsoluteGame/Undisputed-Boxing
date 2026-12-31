import * as THREE from 'three';
import { go } from '../core/stateMachine.js';
import { profile, saveProfile } from '../data/profile.js';
import { GUARD_PRESETS, clonePose } from '../data/guardStyles.js';
import { createWorld } from '../game/scene.js';
import { Fighter } from '../game/fighter.js';
import { attachAccessories } from '../game/accessories3d.js';
import { Bot } from '../game/bot.js';
import { PUNCHES, punchDuration, checkContact, applyHit } from '../game/combat.js';
import { collide } from '../game/collide.js';
import { moveFor } from '../game/moveSet.js';
import { mountControls } from '../ui/touchControls.js';
import { checkUnlocks } from '../data/achievements.js';
import { announce } from '../ui/popups.js';
import { sfx } from '../core/audio.js';

const BONUS = { easy: 0, medium: 20, hard: 50, pro: 100 };
const BOT_ACC = { easy: [], medium: ['sweatband'], hard: ['bandana', 'spikes'], pro: ['halo', 'aura_gold'] };
const BOT_FAT = { easy: 0.45, medium: 0.25, hard: 0.1, pro: 0.04 };
const BOT_TAT = { easy: 0, medium: 1, hard: 2, pro: 2 };
const LABEL = { critical: 'Critical damage', clean: 'Full power', glance: 'Weak hit', body: 'Body shot', block: 'Guard', partial: 'Partial block', dodge: 'Dodged', miss: 'Miss', push: 'Pushed back' };
const CLS = { critical: 'crit', clean: 'hit', glance: 'glance', body: 'hit', block: 'block', partial: 'block', dodge: 'dodge', miss: 'miss', push: 'block' };
const REACT_TXT = { buzz: 'Buzzed', freeze: 'Frozen', stumble: 'Stumbling', sleep: 'Lights out', liver: 'Liver shot', gut: 'Gut shot' };
const BIG = ['sleep', 'freeze', 'stumble', 'liver'];
const UPV = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

const SPARK = { spread: 3, up: 2.5, dx: 0, dy: 0.5, dz: 0, life: 0.5, size: 0.03, color: 0xffffff, blood: false };
const SWEAT = { spread: 2.5, up: 1.5, dx: 0, dy: 0.3, dz: 0, life: 0.9, size: 0.018, color: 0xa8d8ff, blood: false };
const SPIT = { spread: 1, up: 0.6, dx: 2.5, dy: 0.2, dz: 0, life: 0.9, size: 0.024, color: 0xf4f1d8, blood: false };
const BLOOD = { spread: 2.5, up: 2, dx: 1.5, dy: 0.3, dz: 0, life: 1.1, size: 0.022, color: 0xb00d0d, blood: true };

let raf, world, controls, timers = [], keyHandler = null;

export const match = {
  enter(root, params = {}) {
    const training = params.training || null;
    const diff = params.difficulty || 'medium';
    const minutes = params.minutes || 2;
    const bd = training ? { name: 'Training Dummy', skin: '#9a8873', guard: clonePose(GUARD_PRESETS.standard.pose), stats: { power: 45, speed: 45, defense: 45, stamina: 100 } } : params.bot;
    root.innerHTML = `<div class='match${training ? ' training' : ''}'><div class='stage'></div>
      <div class='hud'>
        <div class='hbar'><span class='nm'>${profile.name}</span><div class='bar'><i id='hpL'></i></div><div class='bar st'><i id='stL'></i></div></div>
        <div class='timer' id='timer'></div>
        <div class='hbar right'><span class='nm'>${bd.name}</span><div class='bar'><i id='hpR'></i></div><div class='bar st right'><i id='stR'></i></div></div>
      </div>
      ${training ? `<div class='trainbar'><button data-tt='bag'>Punching Bag</button><button data-tt='dummy'>Dummy</button><span class='tsep'></span><button data-ta='1'>Active</button><button data-ta='0'>Inactive</button><span class='tstat' id='tstat'></span><button id='texit'>Exit</button></div>` : ''}
      <div class='feed left' id='feedL'></div><div class='feed right' id='feedR'></div>
      <div class='banner' id='banner'></div><div class='vig'></div><div class='bars'></div><div class='flash' id='flash'></div>
      <div class='wakeui' id='wakeui' hidden><div class='wk-t' id='wkT'></div><div class='wk-b'><i id='wkBar'></i></div><div class='wk-n' id='wkN'></div></div>
      <button class='wake' id='wake' hidden>WAKE UP!</button>
      <div class='replay' id='replay' hidden><span id='rlabel'></span><button class='btn' id='rskip'>Skip</button></div></div>`;
    const el = root.querySelector('.match');
    const $ = id => root.querySelector('#' + id);
    const feeds = { L: $('feedL'), R: $('feedR') };

    world = createWorld(root.querySelector('.stage'));
    const cam = world.camera;
    const baseFov = 50;
    cam.fov = baseFov;
    cam.updateProjectionMatrix();
    cam.position.set(-4, 1.9, 0.65);

    const lv = Math.min(profile.level, 20);
    const base = 45 + lv * 2;
    const player = new Fighter({ skin: profile.skin, guard: profile.guard, accessories: profile.equipped, fat: 0.1, tattoo: 1, stats: { power: base, speed: base, defense: base, stamina: base } });
    const foe = new Fighter({ skin: bd.skin, guard: bd.guard, fat: training ? 0.25 : (BOT_FAT[diff] || 0.25), tattoo: training ? 0 : (BOT_TAT[diff] || 0), stats: bd.stats, trunks: training ? 0x666666 : 0x2a6fd6, glove: training ? 0x888888 : 0x2a6fd6 });
    player.setYaw(Math.PI / 2); player.root.position.set(-1.4, 0, 0);
    foe.setYaw(-Math.PI / 2); foe.root.position.set(1.4, 0, 0);
    world.scene.add(player.root, foe.root);
    const pAcc = attachAccessories(player, profile.equipped);
    const fAcc = attachAccessories(foe, training ? [] : (BOT_ACC[diff] || []));
    const dim = () => world.scene.traverse(o => { if (o.material && (o.material.isMeshStandardMaterial || o.material.isMeshPhysicalMaterial)) o.material.envMapIntensity = 0.45; });
    dim();
    timers.push(setTimeout(dim, 800));
    const bot = new Bot(foe, player);
    controls = mountControls(el);

    let state = training ? 'fight' : 'countdown', remaining = minutes * 60, shake = 0, hitStop = 0, simT = 0, impactT = 0, failed = false;
    let lastCut = -99, daze = 0, fovKick = 0, pushCd = 0, decalN = 0, tookHit = false;
    let koWinner = null, koLoser = null, koReal = 0, timeScale = 1, thudded = false, koTitle = 'KNOCKED OUT!';
    let cutd = null, cutScale = 0.12, downInfo = null, getupT = 0, getupF = null, reactInfo = null;
    const frames = [];
    let rf = [], rIdx = 0, rT = 0, angle = 0;
    const V3 = THREE.Vector3;
    const camTarget = new V3(-4, 1.9, 0.65), headV = new V3(), look = new V3(0, 1.35, 0), _v = new V3(), hitV = new V3(), pelV = new V3();
    const _s = new V3(), _to = new V3(), _off = new V3();
    const side = (f, out) => out.set(-f.z, 0, f.x);
    const planar = (a, b) => Math.hypot(a.root.position.x - b.root.position.x, a.root.position.z - b.root.position.z);

    // ---- Moveable camera: drag anywhere on the arena to orbit; it drifts back behind you when you let go ----
    let camYawO = 0, camPitchO = 0, camIdle = 99, dragId = null, dragX = 0, dragY = 0;
    const stageEl = root.querySelector('.stage');
    stageEl.style.touchAction = 'none';
    stageEl.addEventListener('pointerdown', e => {
      if (dragId !== null) return;
      dragId = e.pointerId; dragX = e.clientX; dragY = e.clientY;
      try { stageEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    stageEl.addEventListener('pointermove', e => {
      if (e.pointerId !== dragId) return;
      camYawO -= (e.clientX - dragX) * 0.008;
      camPitchO = clamp(camPitchO + (e.clientY - dragY) * 0.004, -0.5, 0.8);
      dragX = e.clientX; dragY = e.clientY; camIdle = 0;
    });
    const endDrag = e => { if (e.pointerId === dragId) dragId = null; };
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);

    // ---- Training: a punching bag and an optionally active dummy ----
    let tTarget = training ? training.target : 'dummy', tActive = training ? !!training.active : false, tHits = 0, tMax = 0;
    const bag = { th: 0, w: 0, t: 0 }, bagU = new V3(1, 0, 0);
    const bagG = new THREE.Group();
    bagG.visible = false;
    bagG.rotation.order = 'YZX';
    bagG.position.set(1.0, 3.4, 0);
    {
      const leather = new THREE.MeshStandardMaterial({ color: 0xa8231c, roughness: 0.5 });
      const metal = new THREE.MeshStandardMaterial({ color: 0x8a94a3, metalness: 0.8, roughness: 0.3 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.95, 8, 20), leather);
      body.position.y = -1.9;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), metal);
      chain.position.y = -0.6;
      bagG.add(body, chain);
      [-0.5, 0, 0.5].forEach(y => {
        const s = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.018, 6, 20), new THREE.MeshStandardMaterial({ color: 0x14100a }));
        s.rotation.x = Math.PI / 2; s.position.y = -1.9 + y;
        bagG.add(s);
      });
      world.scene.add(bagG);
    }
    const bagDef = {
      isBag: true, fwd: new V3(-1, 0, 0), vel: new V3(), hp: 100, stamina: 100, stats: { power: 40, speed: 40, defense: 0, stamina: 100 }, grace: 0, headDmg: 0, cutN: 0, downs: 0, stagger: 0,
      blocking: false, punch: null, rx: null, guard: clonePose(GUARD_PRESETS.standard.pose), lean: 0, crouch: 0, back: 0, counter: 0, down: false, root: { position: bagG.position },
      pointWorld(name, out) { const d = name === 'head' ? 1.55 : name === 'chest' ? 1.9 : 2.25; return out.set(bagG.position.x + bagU.x * Math.sin(bag.th) * d, bagG.position.y - Math.cos(bag.th) * d, bagG.position.z + bagU.z * Math.sin(bag.th) * d); },
      hurt() {}, addCut() {}, startFall() {}, impact() {}, react() {}, reactReady() { return false; }
    };
    const setTarget = t => {
      tTarget = t;
      const isBag = t === 'bag';
      foe.root.visible = !isBag;
      bagG.visible = isBag;
      if (isBag) { foe.root.position.set(5, 0, 5); foe.vel.set(0, 0, 0); bag.th = 0; bag.w = 0; }
      else { foe.root.position.set(1.4, 0, 0); foe.vel.set(0, 0, 0); }
      el.querySelectorAll('[data-tt]').forEach(b => b.classList.toggle('on', b.dataset.tt === t));
    };
    const setActive = a => {
      tActive = a;
      el.querySelectorAll('[data-ta]').forEach(b => b.classList.toggle('on', (b.dataset.ta === '1') === a));
    };
    if (training) {
      el.querySelectorAll('[data-tt]').forEach(b => { b.onclick = () => setTarget(b.dataset.tt); });
      el.querySelectorAll('[data-ta]').forEach(b => { b.onclick = () => setActive(b.dataset.ta === '1'); });
      $('texit').onclick = () => go('training');
      setTarget(tTarget);
      setActive(tActive);
    }

    // ---- Effects: sparks, sweat, spit, blood, blood stains and expanding impact rings ----
    const fx = [];
    for (let i = 0; i < 110; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      m.visible = false;
      m.userData = { v: new V3(), life: 0, max: 1, blood: false };
      world.scene.add(m);
      fx.push(m);
    }
    const decals = [];
    for (let i = 0; i < 30; i++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(1, 10), new THREE.MeshBasicMaterial({ color: 0x6a0a0a, transparent: true, opacity: 0.85, depthWrite: false }));
      d.rotation.x = -Math.PI / 2;
      d.position.y = 0.012;
      d.visible = false;
      world.scene.add(d);
      decals.push(d);
    }
    const rings = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.085, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false;
      m.userData = { t: 0, max: 0.25, big: 1 };
      world.scene.add(m);
      rings.push(m);
    }
    const ringAt = (pos, big) => {
      const m = rings.find(r => !r.visible) || rings[0];
      m.position.copy(pos);
      m.userData.t = m.userData.max = big ? 0.32 : 0.22;
      m.userData.big = big ? 1.6 : 1;
      m.visible = true;
    };
    const emit = (pos, n, o) => {
      let k = 0;
      for (const s of fx) {
        if (k >= n) break;
        const u = s.userData;
        if (u.life > 0) continue;
        s.position.copy(pos);
        u.v.set((Math.random() - 0.5) * o.spread + o.dx, Math.random() * o.up + o.dy, (Math.random() - 0.5) * o.spread + o.dz);
        u.life = u.max = o.life * (0.7 + Math.random() * 0.6);
        u.blood = o.blood;
        s.scale.setScalar(o.size * (0.7 + Math.random() * 0.6));
        s.material.color.set(o.color);
        s.material.opacity = 1;
        s.visible = true;
        k++;
      }
    };
    const stepFx = dt => {
      if (dt <= 0) return;
      for (const s of fx) {
        const u = s.userData;
        if (u.life <= 0) continue;
        u.life -= dt;
        u.v.y -= 9 * dt;
        s.position.addScaledVector(u.v, dt);
        s.material.opacity = clamp((u.life / u.max) * 1.5, 0, 1);
        if (u.blood && s.position.y < 0.02) {
          const d = decals[decalN++ % decals.length];
          d.position.set(s.position.x, 0.012, s.position.z);
          d.scale.setScalar(0.04 + Math.random() * 0.1);
          d.visible = true;
          u.life = 0;
        }
        if (u.life <= 0 || s.position.y < -0.2) { u.life = 0; s.visible = false; }
      }
      for (const m of rings) {
        if (!m.visible) continue;
        const u = m.userData;
        u.t -= dt;
        if (u.t <= 0) { m.visible = false; continue; }
        m.scale.setScalar(1 + (1 - u.t / u.max) * 7 * u.big);
        m.material.opacity = (u.t / u.max) * 0.9;
        m.lookAt(cam.position);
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

    const popup = (sideKey, kind, dmg, extra) => {
      const feed = feeds[sideKey];
      const d = document.createElement('div');
      d.className = 'pop ' + CLS[kind];
      d.innerHTML = `<b>${LABEL[kind]}</b>${dmg != null ? `<span>-${Math.round(dmg)}</span>` : ''}${extra ? `<em>${extra}</em>` : ''}`;
      feed.appendChild(d);
      while (feed.children.length > 4) feed.firstChild.remove();
      timers.push(setTimeout(() => d.remove(), 1700));
    };

    const tryPunch = (f, type, sideN) => {
      const c = PUNCHES[type].cost;
      if (state !== 'fight' || f.down || f.stamina < c || f.stagger > 0.15) return false;
      if (f.punch && !f.punch.canNext) return false;
      f.stamina -= c;
      f.startPunch(type, sideN, punchDuration(type, f) * (f.counter > 0 ? 0.8 : 1));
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
      player.vel.addScaledVector(player.fwd, dir === 'forward' ? 7 : -7);
      player.dashCd = 0.8;
    };
    controls.onPush = () => {
      if (state !== 'fight' || player.down || player.stamina < 6 || pushCd > 0) return;
      if (tTarget === 'bag' || planar(player, foe) > 1.4) return;
      pushCd = 1.2;
      player.stamina -= 6;
      foe.hurt(5, player.fwd);
      foe.vel.addScaledVector(player.fwd, 3.2);
      foe.stagger = Math.max(foe.stagger, 0.4);
      player.vel.addScaledVector(player.fwd, -1.2);
      popup('R', 'push');
      sfx.block();
    };

    // Mash to wake up. The bar is allowed to reach 1 before it decays (the old order made it fall just short, so it never completed).
    const wakeTap = () => {
      if (state === 'down' && downInfo && downInfo.f === player) downInfo.bar = Math.min(1.2, downInfo.bar + 1 / downInfo.N);
    };
    $('wake').onpointerdown = e => { wakeTap(); e.preventDefault(); };
    keyHandler = e => { if (!e.repeat) wakeTap(); };
    addEventListener('keydown', keyHandler);

    const constrain = () => {
      [player, foe].forEach(f => {
        f.root.position.x = clamp(f.root.position.x, -4.3, 4.3);
        f.root.position.z = clamp(f.root.position.z, -4.3, 4.3);
      });
      if (tTarget === 'bag' && training) return;
      const dx = foe.root.position.x - player.root.position.x, dz = foe.root.position.z - player.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 1e-4) {
        const push = (0.75 - d) / 2, nx = dx / d, nz = dz / d;
        player.root.position.x -= nx * push; player.root.position.z -= nz * push;
        foe.root.position.x += nx * push; foe.root.position.z += nz * push;
        const pp = player.vel.x * nx + player.vel.z * nz;
        if (pp > 0) { player.vel.x -= nx * pp; player.vel.z -= nz * pp; }
        const fp = foe.vel.x * nx + foe.vel.z * nz;
        if (fp < 0) { foe.vel.x -= nx * fp; foe.vel.z -= nz * fp; }
      }
    };

    function startDaze() {
      daze = 4;
      el.classList.add('dazed');
      player.stamina = Math.min(player.stamina, 22);
      sfx.ring();
    }

    // A glove ran into the other fighter's arms or gloves: that is blocked by real contact, not a block roll
    function onGuard(evs) {
      for (const ev of evs) {
        if (state !== 'fight') continue;
        popup(ev.def === player ? 'L' : 'R', 'block');
        sfx.block();
        emit(ev.pos, 5, { ...SPARK, color: 0x5ac8fa });
        ringAt(ev.pos, false);
        ev.def.stamina = Math.max(0, ev.def.stamina - ev.speed * 1.2);
        ev.def.hurt(ev.speed * 0.35, ev.att.fwd);
        shake = Math.max(shake, 0.5);
        hitStop = Math.max(hitStop, 0.03);
      }
    }

    // ---- A landed punch (the glove really reached the head or body) ----
    function onHit(att, def, p, c) {
      const r = applyHit(att, def, p, c);
      if (training) {
        def.hp = 100; def.stamina = 100; def.down = false; def.downs = 0; r.ko = false; r.down = false; r.react = null;
        if (att === player) { tHits++; tMax = Math.max(tMax, Math.round(c.speed * 3.6)); }
        if (def.isBag) bag.w += r.dmg * 0.05 + c.speed * 0.15;
      } else if (def === player) tookHit = true;
      popup(def === player ? 'L' : 'R', r.kind, r.dmg, training && att === player ? Math.round(c.speed * 3.6) + ' km/h' : (r.react ? REACT_TXT[r.react] : null));
      def.pointWorld(c.region === 'head' ? 'head' : 'chest', hitV);
      const f = att.fwd;
      def.impact(c.pos, r.vdir, r.dmg, c);   // the tissue under the glove wobbles, swells and bruises
      att.recoil(r.vdir, r.dmg);
      ringAt(c.pos, r.kind === 'critical');
      sfx.hit(r.dmg / 8);
      emit(hitV, r.kind === 'critical' ? 14 : 7, { ...SPARK, color: r.kind === 'critical' ? 0xff5a2a : 0xffffff });
      if (!training) {
        if (att === player) {
          if (r.kind === 'critical' && c.region === 'head') profile.st.crits++;
          if (att.counter > 0) profile.st.counters++;
        }
        if (c.region === 'head') {
          emit(hitV, 6, { ...SWEAT, dx: f.x * 1.5, dz: f.z * 1.5 });
          if (r.react === 'sleep' || r.react === 'freeze' || r.react === 'stumble') emit(hitV, 4, { ...SPIT, dx: f.x * 2.5, dz: f.z * 2.5 });
          if (r.kind === 'critical' || def.headDmg > (def.cutN + 1) * 12) {
            const n = def.cutN;
            def.addCut();
            if (def === foe && def.cutN > n) profile.st.cuts++;
            emit(hitV, 8, { ...BLOOD, dx: f.x * 1.5, dz: f.z * 1.5 });
          }
        }
      }
      shake = def === player ? 1.4 : 0.9;
      hitStop = clamp(0.03 + r.dmg * 0.004 + (r.kind === 'critical' ? 0.04 : 0), 0.03, 0.14);
      fovKick = r.kind === 'critical' ? 3 : 1.2;
      if (training) return;
      // the reaction is chosen by the physics of the punch; its length and violence scale with the force
      if (r.ko) def.startFall(clamp(r.power / 10, 0.6, 2));
      else if (r.react) def.react(r.react, clamp((r.S || r.power / 12) / 1.5, 0.6, 2));
      const big = r.ko || BIG.includes(r.react) || (r.react === 'gut' && r.dmg > 9);
      if (big) startCut(att, def, r);
      else if (r.react && def === player) startDaze();
    }

    // ---- Impact cutscene: the glove going in slowly, then slow motion showing the face or stomach jiggle ----
    function startCut(att, def, r) {
      state = 'cutA';
      impactT = simT;
      lastCut = simT;
      hitStop = 0;
      cutd = { att, def, r, rT: 0, idx: 0, end: simT, b: 0, focus: r.react === 'liver' || r.react === 'gut' ? 'abs' : 'head' };
      cutd.frames = frames.filter(fr => fr.t >= simT - 0.3);
      if (cutd.frames.length) cutd.rT = cutd.frames[0].t;
      el.classList.add('cine');
      $('replay').hidden = false;
      $('rlabel').textContent = 'SLOW MOTION';
      $('rskip').onclick = skipCut;
    }

    function stepCutA(dt) {
      const fr = cutd.frames;
      if (!fr.length) { beginCutB(); return; }
      cutd.rT += dt * 0.15;
      while (cutd.idx + 1 < fr.length && fr[cutd.idx + 1].t <= cutd.rT) cutd.idx++;
      const f0 = fr[cutd.idx];
      player.restore(f0.s[0]);
      foe.restore(f0.s[1]);
      player.root.updateMatrixWorld(true);
      foe.root.updateMatrixWorld(true);
      cutd.def.pointWorld(cutd.focus, headV);
      const f = cutd.att.fwd;
      side(f, _s);
      camTarget.set(headV.x - f.x * 0.5 + _s.x * 1.35, headV.y + 0.05, headV.z - f.z * 0.5 + _s.z * 1.35);
      cam.position.lerp(camTarget, 1 - Math.exp(-7 * dt));
      look.lerp(headV, 1 - Math.exp(-9 * dt));
      cam.fov = mix(cam.fov, 26, 0.08);
      cam.updateProjectionMatrix();
      cam.lookAt(look);
      if (cutd.rT >= cutd.end) beginCutB();
    }

    function beginCutB() {
      state = 'cutB';
      cutd.b = 0;
      cutScale = 0.12;
      [player, foe].forEach(f => { f.root.updateMatrixWorld(true); f.render(); });
      cutd.def.pointWorld(cutd.focus, hitV);
      const f = cutd.att.fwd;
      if (cutd.focus === 'head') { emit(hitV, 10, { ...SPIT, dx: f.x * 3, dz: f.z * 3 }); emit(hitV, 14, { ...SWEAT, dx: f.x * 2, dz: f.z * 2 }); }
      else emit(hitV, 12, { ...SWEAT, dx: f.x * 2, dz: f.z * 2 });
      if (cutd.def.cutN > 0 && cutd.focus === 'head') emit(hitV, 12, { ...BLOOD, spread: 3.5, dx: f.x * 2.5, dz: f.z * 2.5 });
      flash();
      sfx.crunch();
      shake = 2.2;
    }

    function skipCut() {
      if (!cutd) return;
      [player, foe].forEach(f => { f.root.updateMatrixWorld(true); f.render(); });
      endCut();
    }

    function endCut() {
      const { att, def, r } = cutd;
      cutd = null;
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      if (r.ko) beginKO(att, def, r.tko);
      else if (r.down) {
        state = 'react';
        reactInfo = { att, def, r, t: 0 };
        el.classList.remove('cine');
        $('replay').hidden = true;
      } else {
        state = 'fight';
        el.classList.remove('cine');
        $('replay').hidden = true;
        if (r.react && def === player) startDaze();
      }
    }

    // ---- Knockdown: mash WAKE UP before the count runs out ----
    function beginDown(att, def, r) {
      const d = clamp(r.power / 22, 0.35, 1.5);
      downInfo = { f: def, att, d, N: Math.round(10 + 12 * d), T: 10 - 2 * d, time: 0, bar: 0, rate: 3 + 4 * (bd.stats.stamina / 100) };
      state = 'down';
      el.classList.remove('cine');
      $('replay').hidden = true;
      $('wakeui').hidden = false;
      $('wkT').textContent = (def === player ? profile.name : bd.name) + ' is down!';
      if (def === player) { el.classList.add('downed'); $('wake').hidden = false; }
      sfx.bell();
    }

    function wakeSuccess() {
      const f = downInfo.f;
      f.getUp();
      if (f === player) profile.st.getups++;
      getupF = f;
      getupT = 0;
      state = 'getup';
      downInfo = null;
      $('wakeui').hidden = true;
      $('wake').hidden = true;
      el.classList.remove('downed');
      banner('GET UP!');
      sfx.beep(true);
    }

    function wakeFail() {
      koWinner = downInfo.att; koLoser = downInfo.f;
      koTitle = 'TECHNICAL KNOCKOUT';
      downInfo = null;
      $('wakeui').hidden = true;
      $('wake').hidden = true;
      el.classList.remove('downed');
      el.classList.add('cine');
      showTitle();
    }

    // ---- Knockout: slow-motion fall with an orbiting camera, two replays, title ----
    function beginKO(att, def, tko) {
      state = 'ko';
      koWinner = att; koLoser = def;
      koTitle = tko ? 'TECHNICAL KNOCKOUT' : 'KNOCKED OUT!';
      koReal = 0; timeScale = 0.3; thudded = false;
      el.classList.add('cine');
      $('replay').hidden = false;
      $('rlabel').textContent = 'SLOW MOTION';
      $('rskip').onclick = showTitle;
      sfx.drone();
    }

    function startReplay() {
      state = 'replay';
      rf = frames.filter(fr => fr.t >= impactT - 0.2);
      if (!rf.length) { showTitle(); return; }
      angle = 0; rIdx = 0; rT = rf[0].t;
      $('rlabel').textContent = 'REPLAY 1/2';
      cam.fov = 30;
      cam.updateProjectionMatrix();
    }

    function stepReplay(dt) {
      rT += dt * 0.6;
      while (rIdx + 1 < rf.length && rf[rIdx + 1].t <= rT) rIdx++;
      const fr = rf[rIdx];
      player.restore(fr.s[0]);
      foe.restore(fr.s[1]);
      player.root.updateMatrixWorld(true);
      foe.root.updateMatrixWorld(true);
      koLoser.pointWorld('head', headV);
      const f = koWinner.fwd;
      side(f, _s);
      const span = Math.max(0.1, rf[rf.length - 1].t - rf[0].t), prog = clamp((rT - rf[0].t) / span, 0, 1);
      if (angle === 0) {
        const a = 0.8 + 0.5 * prog, b = 3.0 - 0.7 * prog;
        camTarget.set(headV.x - f.x * a + _s.x * b, headV.y + 0.1, headV.z - f.z * a + _s.z * b);
      } else {
        const a = 1.6 - 0.5 * prog, b = -2.6 + 0.4 * prog;
        camTarget.set(headV.x + f.x * a + _s.x * b, headV.y - 0.35 + 0.3 * prog, headV.z + f.z * a + _s.z * b);
      }
      cam.position.lerp(camTarget, 1 - Math.exp(-8 * dt));
      cam.lookAt(headV);
      if (rT > rf[rf.length - 1].t + 0.4) {
        if (angle === 0) {
          angle = 1; rIdx = 0; rT = rf[0].t;
          $('rlabel').textContent = 'REPLAY 2/2';
          koLoser.pointWorld('head', headV);
          cam.position.set(headV.x + f.x * 1.6 - _s.x * 2.6, headV.y - 0.35, headV.z + f.z * 1.6 - _s.z * 2.6);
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
      t.innerHTML = `<div>${koTitle}<small>${koWinner === player ? profile.name : bd.name} wins</small></div>`;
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
      el.classList.remove('cine', 'dazed');
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      const won = winner === player, draw = !winner;
      const koWin = won && kind === 'ko';
      const coins = draw ? 15 : won ? 40 + BONUS[diff] + (koWin ? 20 : 0) : 10;
      const xp = draw ? 20 : won ? 50 + BONUS[diff] / 2 : 15;
      if (won) {
        profile.wins++;
        if (koWin) profile.kos++;
        profile.st.streak++;
        profile.st.best = Math.max(profile.st.best, profile.st.streak);
        profile.st.beat[diff] = true;
        if (kind === 'ko' && koTitle === 'TECHNICAL KNOCKOUT') profile.st.tkos++;
        if (!tookHit) profile.st.perfect++;
      } else if (!draw) {
        profile.losses++;
        profile.st.streak = 0;
      }
      profile.coins += coins;
      profile.xp += xp;
      let up = 0;
      while (profile.xp >= profile.level * 100) { profile.xp -= profile.level * 100; profile.level++; up++; }
      saveProfile();
      const unlocked = checkUnlocks();
      const box = document.createElement('div');
      box.className = 'result';
      box.innerHTML = `<div class='result-box'><h2>${draw ? 'Draw' : won ? 'Victory' : 'Defeat'}</h2><p>${kind === 'ko' ? 'Knockout' : 'Decision'}</p><p class='gold'>+${coins} coins &middot; +${xp} XP</p>${up ? `<p class='gold'>Level up! You are level ${profile.level}</p>` : ''}<div class='seg'><button class='btn' id='rMenu'>Menu</button><button class='btn primary' id='rAgain'>Rematch</button></div></div>`;
      el.appendChild(box);
      box.querySelector('#rMenu').onclick = () => go('mainMenu');
      box.querySelector('#rAgain').onclick = () => go('versusIntro', { difficulty: diff, minutes });
      if (unlocked.length) timers.push(setTimeout(() => announce(unlocked), 900));
    }

    if (!training) {
      [['3', 600], ['2', 1600], ['1', 2600], ['FIGHT!', 3600]].forEach(([t, ms]) => timers.push(setTimeout(() => {
        banner(t);
        sfx.beep(t === 'FIGHT!');
        if (t === 'FIGHT!') { state = 'fight'; sfx.bell(); }
      }, ms)));
    } else {
      banner('TRAINING');
    }

    function step(dt) {
      const fighting = state === 'fight';
      const slow = state === 'ko' ? timeScale : state === 'cutB' ? cutScale : state === 'react' ? 0.6 : 1;
      const sdt = dt * slow;
      pushCd = Math.max(0, pushCd - dt);
      const stam = 0.55 + 0.45 * player.stamina / 100;
      const bagMode = training && tTarget === 'bag';

      const tgtX = bagMode ? bagG.position.x : foe.root.position.x, tgtZ = bagMode ? bagG.position.z : foe.root.position.z;
      player.faceToward(tgtX, tgtZ, sdt);
      if (!bagMode) foe.faceToward(player.root.position.x, player.root.position.z, sdt);

      if (fighting && !player.down) {
        const sl = player.punch || player.stagger > 0.15 ? 0.5 : 1;
        const mode = controls.lean === 1 ? 'back' : controls.lean === -1 ? 'roll' : null;
        const sp = (0.8 + player.stats.speed / 250) * sl * stam;
        const fsp = controls.mv.x * 2.2 * sp, ssp = mode ? 0 : -controls.mv.y * 1.9 * sp;
        const f = player.fwd;
        player.want.set(f.x * fsp + f.z * ssp, 0, f.z * fsp - f.x * ssp);
        player.dodge = mode;
        if (mode) {
          player.leanT = controls.dir === 'up' ? 1 : controls.dir === 'down' ? -1 : 0;
          player.crouchT = mode === 'roll' ? 0.45 + 0.4 * (1 - Math.min(1, Math.abs(player.lean))) : 0.1;
        } else {
          player.leanT = 0;
          player.crouchT = 0;
        }
        // the guard is a stance: hands up. What it stops is decided by the arms really being in the way (collisions).
        player.blocking = controls.block && !player.punch;
      } else if (!player.down) {
        player.want.set(0, 0, 0);
        player.crouchT = 0; player.leanT = 0; player.blocking = false; player.dodge = null;
      }
      const botOn = !training || (tActive && tTarget === 'dummy');
      if (fighting && botOn) { bot.update(dt, tryPunch); foe.want.set(bot.want.x, 0, bot.want.z); }
      else {
        foe.want.set(0, 0, 0);
        if (training) { foe.blocking = false; foe.dodge = null; foe.leanT = 0; foe.crouchT = 0; }
      }

      if (state === 'react' && reactInfo) {
        reactInfo.t += dt;
        if (reactInfo.def.reactReady() || reactInfo.t > 8) {
          const ri = reactInfo;
          reactInfo = null;
          beginDown(ri.att, ri.def, ri.r);
        }
      }
      if (state === 'down' && downInfo) {
        const di = downInfo;
        di.time += dt;
        if (di.f === foe) di.bar += di.rate * dt / di.N * (0.7 + Math.random() * 0.6);
        const away = planar(di.att, di.f);
        if (away < 2.4) di.att.want.copy(di.att.fwd).multiplyScalar(-1.6); else di.att.want.set(0, 0, 0);
        di.f.want.set(0, 0, 0);
        if (di.bar >= 1) wakeSuccess();
        else {
          di.bar = Math.max(0, di.bar - 0.05 * di.d * dt);
          $('wkBar').style.width = (clamp(di.bar, 0, 1) * 100) + '%';
          $('wkN').textContent = Math.max(0, Math.ceil(di.T - di.time));
          if (di.time >= di.T) wakeFail();
        }
      }
      if (state === 'getup') {
        getupT += dt;
        if (getupT >= 1.5) {
          state = 'fight';
          if (getupF === player) startDaze();
        }
      }

      player.update(sdt);
      foe.update(sdt);
      constrain();
      player.root.updateMatrixWorld(true);
      foe.root.updateMatrixWorld(true);
      // real contact between gloves, forearms and upper arms
      if (!bagMode && !player.down && !foe.down) onGuard(collide(player, foe));
      player.render();
      foe.render();
      player.root.updateMatrixWorld(true);
      foe.root.updateMatrixWorld(true);
      player.trackGloves(sdt);
      foe.trackGloves(sdt);

      if (bagMode) {
        bag.t += sdt;
        bagU.set(bagG.position.x - player.root.position.x, 0, bagG.position.z - player.root.position.z);
        if (bagU.lengthSq() < 1e-4) bagU.set(1, 0, 0);
        bagU.normalize();
        bag.w += (-(9.8 / 1.9) * Math.sin(bag.th) - 1.3 * bag.w) * sdt;
        bag.th += bag.w * sdt;
        bagG.position.z = tActive ? 0.9 * Math.sin(0.9 * bag.t) : 0;
        bagG.rotation.set(0, Math.atan2(-bagU.z, bagU.x), bag.th);
      }

      const target = bagMode ? bagDef : foe;
      [[player, target], [foe, player]].forEach(([att, def]) => {
        if (att === foe && (target === bagDef || (training && !tActive))) return;
        if (state === 'fight' && att.punch) {
          const c = checkContact(att, def, att.punch, THREE.Vector3);
          if (c) onHit(att, def, att.punch, c);
        }
        const lp = att.lastPunch;
        if (lp) {
          att.lastPunch = null;
          if (state === 'fight' && !lp.hit && lp.minDist < 0.7 && !def.isBag) {
            if (Math.abs(def.lean) > 0.4 || def.crouch > 0.4 || def.back > 0.4) {
              popup(def === player ? 'L' : 'R', 'dodge');
              def.stamina = Math.min(100, def.stamina + 6);
              def.counter = 1.2;
              if (def === player && !training) profile.st.dodges++;
            } else if (att === player && !lp.resisted) popup('L', 'miss');
          }
        }
      });

      [player, foe].forEach(f => {
        if (!f.punch && !f.down) f.stamina = Math.min(100, f.stamina + (10 + f.stats.stamina * 0.12) * sdt);
        if (f.cutN > 0 && Math.random() < sdt * 2.5 * f.cutN) {
          f.pointWorld('head', hitV);
          hitV.y -= 0.05;
          emit(hitV, 1, { ...BLOOD, spread: 0.6, up: 0.2, dx: 0, life: 1.4 });
        }
      });
      if (training) { player.hp = 100; foe.hp = 100; }

      if (state === 'fight' && !training) {
        remaining -= dt;
        if (remaining <= 0) { remaining = 0; endMatch(); }
      }
      if (state === 'ko') {
        koReal += dt;
        timeScale = koReal < 2.0 ? 0.3 : Math.min(1, 0.3 + ((koReal - 2.0) / 0.6) * 0.7);
        if (!thudded && koReal > 0.2 && koLoser.pelvisY() < 0.3) {
          thudded = true;
          sfx.thud();
          shake = 1.2;
        }
        if (koReal >= 3.0) startReplay();
      }
      if (state === 'cutB' && cutd) cutd.b += dt;
      if (state === 'cutB' && cutd) cutScale = cutd.b < 1.0 ? 0.12 : Math.min(0.5, 0.12 + (cutd.b - 1.0) * 0.5);

      const m = Math.floor(remaining / 60), s = Math.floor(remaining % 60);
      $('timer').textContent = m + ':' + String(s).padStart(2, '0');
      $('hpL').style.width = player.hp + '%';
      $('hpR').style.width = foe.hp + '%';
      $('stL').style.width = player.stamina + '%';
      $('stR').style.width = foe.stamina + '%';
      if (training) $('tstat').textContent = 'Hits ' + tHits + '  Top ' + tMax + ' km/h';

      if (state === 'fight' || state === 'ko' || state === 'cutB' || state === 'react') {
        simT += sdt;
        frames.push({ t: simT, s: [player.snapshot(), foe.snapshot()] });
        if (frames.length > 420) frames.shift();
      }

      if (state === 'cutB' && cutd) {
        cutd.def.pointWorld(cutd.focus, headV);
        const f = cutd.att.fwd, th = 0.3 + cutd.b * 0.25;
        side(f, _s);
        camTarget.set(headV.x - f.x * Math.sin(th) * 1.2 + _s.x * Math.cos(th) * 1.35, headV.y + 0.04, headV.z - f.z * Math.sin(th) * 1.2 + _s.z * Math.cos(th) * 1.35);
        cam.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
        look.lerp(headV, 1 - Math.exp(-8 * dt));
        cam.fov = mix(cam.fov, 24, 0.05);
        cam.updateProjectionMatrix();
        cam.lookAt(look);
        if (cutd.b >= 1.9) endCut();
      } else if (state === 'ko') {
        const prog = clamp(koReal / 3, 0, 1);
        koLoser.pointWorld('head', headV);
        koLoser.pointWorld('chest', pelV);
        const f = koWinner.fwd, th = 0.15 + prog * 0.85, dist = mix(3.4, 2.0, smooth(prog));
        side(f, _s);
        camTarget.set(pelV.x - f.x * Math.sin(th) * dist + _s.x * Math.cos(th) * dist, 1.0 + 0.5 * (1 - prog), pelV.z - f.z * Math.sin(th) * dist + _s.z * Math.cos(th) * dist);
        cam.position.lerp(camTarget, 1 - Math.exp(-4 * dt));
        look.lerp(_v.set(pelV.x, mix(pelV.y, headV.y, 0.5), pelV.z), 1 - Math.exp(-6 * dt));
        cam.fov = mix(baseFov, 30, smooth(prog));
        cam.updateProjectionMatrix();
        cam.lookAt(look);
      } else {
        // Third person: behind your fighter and slightly to his right, looking past him at the opponent.
        // Drag to orbit; it drifts back behind you after a moment.
        camIdle += dt;
        if (camIdle > 2.5) { const k = Math.exp(-dt * 0.9); camYawO *= k; camPitchO *= k; }
        const px = player.root.position.x, pz = player.root.position.z;
        _to.set(tgtX - px, 0, tgtZ - pz);
        if (_to.lengthSq() < 1e-4) _to.copy(player.fwd);
        _to.normalize();
        _off.set(-_to.x * 2.7 - _to.z * 0.65, 0, -_to.z * 2.7 + _to.x * 0.65).applyAxisAngle(UPV, camYawO);
        camTarget.set(clamp(px + _off.x, -5.3, 5.3), 1.9 + camPitchO * 2.5, clamp(pz + _off.z, -5.3, 5.3));
        cam.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
        if (shake > 0) {
          cam.position.x += (Math.random() - 0.5) * shake * 0.1;
          cam.position.y += (Math.random() - 0.5) * shake * 0.1;
          shake = Math.max(0, shake - dt * 4);
        }
        look.lerp(_v.set(px + (tgtX - px) * 0.7, 1.35 - camPitchO * 0.4, pz + (tgtZ - pz) * 0.7), 1 - Math.exp(-7 * dt));
        fovKick *= Math.exp(-8 * dt);
        cam.fov = baseFov - fovKick;
        cam.updateProjectionMatrix();
        cam.lookAt(look);
      }
    }

    let last = performance.now();
    const tick = now => {
      raf = requestAnimationFrame(tick);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      try {
        const fxScale = state === 'cutB' ? cutScale : state === 'ko' ? timeScale : state === 'react' ? 0.6 : state === 'cutA' || state === 'replay' ? 0 : 1;
        stepFx(dt * fxScale);
        pAcc.update(dt * Math.max(fxScale, 0.1));
        fAcc.update(dt * Math.max(fxScale, 0.1));
        if (daze > 0) { daze -= dt; if (daze <= 0) el.classList.remove('dazed'); }
        if (state === 'replay') stepReplay(dt);
        else if (state === 'cutA') stepCutA(dt);
        else if (hitStop > 0) hitStop -= dt;
        else if (state !== 'title') step(dt);
      } catch (err) {
        if (!failed) { failed = true; (window.__err || console.error)('match: ' + (err && err.stack ? err.stack : err)); }
      }
      world.render();
    };
    raf = requestAnimationFrame(tick);
  },

  exit() {
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    timers = [];
    if (keyHandler) removeEventListener('keydown', keyHandler);
    keyHandler = null;
    if (controls) controls.destroy();
    if (world) world.dispose();
    controls = null;
    world = null;
  }
};
