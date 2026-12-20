import * as THREE from 'three';
import { go } from '../core/stateMachine.js';
import { profile, saveProfile } from '../data/profile.js';
import { GUARD_PRESETS, clonePose } from '../data/guardStyles.js';
import { createWorld } from '../game/scene.js';
import { Fighter } from '../game/fighter.js';
import { attachAccessories } from '../game/accessories3d.js';
import { Bot } from '../game/bot.js';
import { PUNCHES, punchDuration, checkContact, applyHit } from '../game/combat.js';
import { moveFor } from '../game/moveSet.js';
import { mountControls } from '../ui/touchControls.js';
import { checkUnlocks } from '../data/achievements.js';
import { announce } from '../ui/popups.js';
import { sfx } from '../core/audio.js';

const BONUS = { easy: 0, medium: 20, hard: 50, pro: 100 };
const BOT_ACC = { easy: [], medium: ['sweatband'], hard: ['bandana', 'spikes'], pro: ['halo', 'aura_gold'] };
const LABEL = { critical: 'Critical damage', clean: 'Clean hit', glance: 'Glancing blow', body: 'Body shot', block: 'Blocked', partial: 'Partial block', dodge: 'Dodged', miss: 'Miss', push: 'Pushed back' };
const CLS = { critical: 'crit', clean: 'hit', glance: 'glance', body: 'hit', block: 'block', partial: 'block', dodge: 'dodge', miss: 'miss', push: 'block' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

// Particle looks: spread/up = random velocity, dx/dy/dz = bias, life in seconds
const SPARK = { spread: 3, up: 2.5, dx: 0, dy: 0.5, dz: 0, life: 0.5, size: 0.03, color: 0xffffff, blood: false };
const SWEAT = { spread: 2.5, up: 1.5, dx: 0, dy: 0.3, dz: 0, life: 0.9, size: 0.018, color: 0xa8d8ff, blood: false };
const SPIT = { spread: 1, up: 0.6, dx: 2.5, dy: 0.2, dz: 0, life: 0.9, size: 0.024, color: 0xf4f1d8, blood: false };
const BLOOD = { spread: 2.5, up: 2, dx: 1.5, dy: 0.3, dz: 0, life: 1.1, size: 0.022, color: 0xb00d0d, blood: true };
const SHARD = { spread: 3.5, up: 2.5, dx: 0, dy: 0.5, dz: 0, life: 1.0, size: 0.022, color: 0xf2efe6, blood: false };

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
      <div class='xr' id='xr' hidden><div class='xt'>X-RAY</div><div class='xb'><i id='xrBar'></i></div><div class='xs' id='xrTxt'></div></div>
      <div class='wakeui' id='wakeui' hidden><div class='wk-t' id='wkT'></div><div class='wk-b'><i id='wkBar'></i></div><div class='wk-n' id='wkN'></div></div>
      <button class='wake' id='wake' hidden>WAKE UP!</button>
      <div class='replay' id='replay' hidden><span id='rlabel'></span><button class='btn' id='rskip'>Skip</button></div></div>`;
    const el = root.querySelector('.match');
    const $ = id => root.querySelector('#' + id);
    const feeds = { L: $('feedL'), R: $('feedR') };

    world = createWorld(root.querySelector('.stage'));
    const cam = world.camera;
    const baseFov = 36;
    cam.fov = baseFov;
    cam.updateProjectionMatrix();
    cam.position.set(0, 1.6, 4.6);
    // Softer lighting: lower exposure and lights, and quieter reflections
    world.renderer.toneMappingExposure = 0.8;
    world.scene.traverse(o => { if (o.isHemisphereLight) o.intensity = 0.2; else if (o.isDirectionalLight) o.intensity *= 0.6; });

    const lv = Math.min(profile.level, 20);
    const base = 45 + lv * 2;
    const player = new Fighter({ skin: profile.skin, guard: profile.guard, accessories: profile.equipped, stats: { power: base, speed: base, defense: base, stamina: base } });
    const foe = new Fighter({ skin: bd.skin, guard: bd.guard, stats: bd.stats, trunks: training ? 0x666666 : 0x2a6fd6, glove: training ? 0x888888 : 0x2a6fd6 });
    // Side view: you on the left facing right, the opponent on the right facing left
    player.dir = 1; player.root.rotation.y = Math.PI / 2; player.root.position.set(-1.4, 0, 0);
    foe.dir = -1; foe.root.rotation.y = -Math.PI / 2; foe.root.position.set(1.4, 0, 0);
    world.scene.add(player.root, foe.root);
    const pAcc = attachAccessories(player, profile.equipped);
    const fAcc = attachAccessories(foe, training ? [] : (BOT_ACC[diff] || []));
    const dim = () => world.scene.traverse(o => { if (o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = 0.3; });
    dim();
    timers.push(setTimeout(dim, 800));
    const bot = new Bot(foe, player);
    controls = mountControls(el);

    let state = training ? 'fight' : 'countdown', remaining = minutes * 60, shake = 0, hitStop = 0, simT = 0, impactT = 0, failed = false;
    let lastCut = -99, daze = 0, fovKick = 0, pushCd = 0, decalN = 0, tookHit = false;
    let koWinner = null, koLoser = null, koReal = 0, timeScale = 1, thudded = false, koTitle = 'KNOCKED OUT!';
    let cutd = null, cutScale = 0.12, downInfo = null, getupT = 0, getupF = null;
    const frames = [];
    let rf = [], rIdx = 0, rT = 0, angle = 0;
    const V3 = THREE.Vector3;
    const camTarget = new V3(0, 1.6, 4.6), headV = new V3(), look = new V3(0, 1.2, 0), _v = new V3(), hitV = new V3(), pelV = new V3();

    // ---- Training: a punching bag and an optionally active dummy ----
    let tTarget = training ? training.target : 'dummy', tActive = training ? !!training.active : false, tHits = 0, tMax = 0;
    const bag = { th: 0, w: 0, t: 0 };
    const bagG = new THREE.Group();
    bagG.visible = false;
    bagG.position.set(1.0, 3.4, 0);
    {
      const leather = new THREE.MeshStandardMaterial({ color: 0xa8231c, roughness: 0.5 });
      const metal = new THREE.MeshStandardMaterial({ color: 0x8a94a3, metalness: 0.8, roughness: 0.3 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.95, 8, 20), leather);
      body.position.y = -1.9; body.castShadow = true;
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
      isBag: true, dir: -1, hp: 100, stamina: 100, stats: { power: 40, speed: 40, defense: 0, stamina: 100 }, grace: 0, headDmg: 0, cutN: 0, downs: 0, vx: 0, stagger: 0,
      blocking: false, punch: null, guard: clonePose(GUARD_PRESETS.standard.pose), lean: 0, crouch: 0, back: 0, counter: 0, down: false, root: { position: bagG.position },
      pointWorld(name, out) { const d = name === 'head' ? 1.55 : name === 'chest' ? 1.9 : 2.25; return out.set(bagG.position.x + Math.sin(bag.th) * d, bagG.position.y - Math.cos(bag.th) * d, 0); },
      hurt() {}, addCut() {}, startFall() {}
    };
    const setTarget = t => {
      tTarget = t;
      const isBag = t === 'bag';
      foe.root.visible = !isBag;
      bagG.visible = isBag;
      if (isBag) { foe.root.position.x = 5; foe.vx = 0; bag.th = 0; bag.w = 0; }
      else { foe.root.position.x = 1.4; foe.vx = 0; }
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

    // ---- Effects: sparks, sweat, spit, blood, bone shards and blood stains on the canvas ----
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
    };

    // Blood splattering across the screen, then slowly fading
    const splat = n => {
      for (let i = 0; i < n; i++) {
        const d = document.createElement('div');
        const s = 12 + Math.random() * 26, r = () => 40 + Math.random() * 20;
        d.style.cssText = `position:absolute;left:${Math.random() * 90}%;top:${Math.random() * 80}%;width:${s}vh;height:${s * (0.7 + Math.random() * 0.6)}vh;background:radial-gradient(ellipse at center,rgba(150,0,0,.92) 0%,rgba(110,0,0,.85) 45%,rgba(110,0,0,0) 72%);border-radius:${r()}% ${r()}% ${r()}% ${r()}%;transform:rotate(${Math.random() * 360}deg);pointer-events:none;z-index:11;transition:opacity 2.2s ease-in 1.2s;opacity:1`;
        el.appendChild(d);
        requestAnimationFrame(() => requestAnimationFrame(() => { d.style.opacity = '0'; }));
        timers.push(setTimeout(() => d.remove(), 3700));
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

    const popup = (side, kind, dmg, extra) => {
      const feed = feeds[side];
      const d = document.createElement('div');
      d.className = 'pop ' + CLS[kind];
      d.innerHTML = `<b>${LABEL[kind]}</b>${dmg != null ? `<span>-${Math.round(dmg)}</span>` : ''}${extra ? `<em>${extra}</em>` : ''}`;
      feed.appendChild(d);
      while (feed.children.length > 4) feed.firstChild.remove();
      timers.push(setTimeout(() => d.remove(), 1700));
    };

    const tryPunch = (f, type, side) => {
      const c = PUNCHES[type].cost;
      if (state !== 'fight' || f.down || f.stamina < c || f.stagger > 0.15) return false;
      if (f.punch && !f.punch.canNext) return false;
      f.stamina -= c;
      // A clean dodge opens a counter window: the next punch is thrown faster, so it hits harder
      f.startPunch(type, side, punchDuration(type, f) * (f.counter > 0 ? 0.8 : 1));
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
    // Push the opponent away to make space
    controls.onPush = () => {
      if (state !== 'fight' || player.down || player.stamina < 6 || pushCd > 0) return;
      if (tTarget === 'bag' || foe.root.position.x - player.root.position.x > 1.4) return;
      pushCd = 1.2;
      player.stamina -= 6;
      foe.hurt(5);
      foe.vx += 3.2;
      foe.stagger = Math.max(foe.stagger, 0.4);
      player.vx -= 1.2;
      popup('R', 'push');
      sfx.block();
    };

    // Wake-up button mashing
    const wakeTap = () => {
      if (state === 'down' && downInfo && downInfo.f === player) downInfo.bar = Math.min(1, downInfo.bar + 1 / downInfo.N);
    };
    $('wake').onpointerdown = e => { wakeTap(); e.preventDefault(); };
    keyHandler = e => { if (!e.repeat) wakeTap(); };
    addEventListener('keydown', keyHandler);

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

    function startDaze() {
      daze = 4;
      el.classList.add('dazed');
      player.stamina = Math.min(player.stamina, 22);
      sfx.ring();
    }

    // ---- A landed punch ----
    function onHit(att, def, p, c) {
      const r = applyHit(att, def, p, c);
      if (training) {
        def.hp = 100; def.stamina = 100; def.down = false; def.downs = 0; r.ko = false; r.down = false;
        if (att === player) { tHits++; tMax = Math.max(tMax, Math.round(c.speed * 3.6)); }
        if (def.isBag) bag.w += att.dir * (r.dmg * 0.05 + c.speed * 0.15);
      } else if (def === player && r.kind !== 'block' && r.kind !== 'partial') tookHit = true;
      popup(def === player ? 'L' : 'R', r.kind, r.dmg, training && att === player ? Math.round(c.speed * 3.6) + ' km/h' : null);
      def.pointWorld(c.region === 'head' ? 'head' : 'chest', hitV);
      const a = att.dir;
      if (r.kind === 'block' || r.kind === 'partial') {
        sfx.block();
        emit(hitV, 4, { ...SPARK, color: 0x5ac8fa });
        return;
      }
      sfx.hit(r.dmg / 8);
      emit(hitV, r.kind === 'critical' ? 14 : 7, { ...SPARK, color: r.kind === 'critical' ? 0xff5a2a : 0xffffff });
      if (!training) {
        if (att === player) {
          if (r.kind === 'critical' && c.region === 'head') profile.st.crits++;
          if (att.counter > 0) profile.st.counters++;
        }
        if (c.region === 'head') {
          emit(hitV, 6, { ...SWEAT, dx: a * 1.5 });
          if (r.kind === 'critical' || r.down || r.ko) emit(hitV, 4, { ...SPIT, dx: a * 2.5 });
          if (r.kind === 'critical' || def.headDmg > (def.cutN + 1) * 12) {
            const n = def.cutN;
            def.addCut();
            if (def === foe && def.cutN > n) profile.st.cuts++;
            emit(hitV, 8, { ...BLOOD, dx: a * 1.5 });
          }
        }
        if (r.kind === 'critical') splat(2);
      }
      shake = def === player ? 1.4 : 0.9;
      hitStop = r.kind === 'critical' ? 0.08 : 0.04;
      fovKick = r.kind === 'critical' ? 3 : 1.2;
      if (training) return;
      if (r.ko || r.down) def.startFall(clamp(r.power / 10, 0.6, 2));
      const big = r.ko || r.down || (r.kind === 'critical' && c.region === 'head' && simT - lastCut > 6);
      if (big) startCut(att, def, r);
    }

    // ---- Hit cutscene: slow replay of the glove going in, then slow motion with an X-ray, a cracking skull and blood ----
    function startCut(att, def, r) {
      state = 'cutA';
      impactT = simT;
      lastCut = simT;
      hitStop = 0;
      cutd = { att, def, r, rT: 0, idx: 0, end: simT, b: 0, cons: clamp(100 - r.dmg * 3.2, 8, 90) };
      cutd.frames = frames.filter(f => f.t >= simT - 0.3);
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
      cutd.def.pointWorld('head', headV);
      camTarget.set(headV.x - cutd.att.dir * 0.5, headV.y + 0.05, 1.35);
      cam.position.lerp(camTarget, 1 - Math.exp(-7 * dt));
      look.lerp(headV, 1 - Math.exp(-9 * dt));
      cam.fov = mix(cam.fov, 24, 0.08);
      cam.updateProjectionMatrix();
      cam.lookAt(look);
      if (cutd.rT >= cutd.end) beginCutB();
    }

    function beginCutB() {
      state = 'cutB';
      cutd.b = 0;
      cutScale = 0.12;
      [player, foe].forEach(f => { f.root.updateMatrixWorld(true); f.render(); });
      cutd.def.setXray(true);
      cutd.def.setCrack(0);
      el.classList.add('xray');
      $('xr').hidden = false;
      $('xrTxt').textContent = 'CONSCIOUSNESS 100%';
      $('xrBar').style.width = '100%';
      cutd.def.pointWorld('head', hitV);
      const a = cutd.att.dir;
      emit(hitV, 10, { ...SPIT, dx: a * 3 });
      emit(hitV, 14, { ...SWEAT, dx: a * 2 });
      emit(hitV, 16, { ...SHARD, dx: a * 2 });
      emit(hitV, 22, { ...BLOOD, spread: 4, dx: a * 2.5 });
      splat(6);
      flash();
      sfx.crunch();
      sfx.bone();
      shake = 2.5;
    }

    function skipCut() {
      if (!cutd) return;
      [player, foe].forEach(f => { f.root.updateMatrixWorld(true); f.render(); });
      endCut();
    }

    function endCut() {
      const { att, def, r } = cutd;
      def.setXray(false);
      el.classList.remove('xray');
      $('xr').hidden = true;
      cutd = null;
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      if (r.ko) beginKO(att, def, r.tko);
      else if (r.down) beginDown(att, def, r);
      else {
        state = 'fight';
        el.classList.remove('cine');
        $('replay').hidden = true;
        if (def === player) startDaze();
      }
    }

    // ---- Knockdown: mash WAKE UP before the count runs out. Harder hits make it a closer call (but it is fair). ----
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

    // ---- Knockout: slow-motion collapse with an orbiting camera, two replays, title ----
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
      rf = frames.filter(f => f.t >= impactT - 0.2);
      if (!rf.length) { showTitle(); return; }
      angle = 0; rIdx = 0; rT = rf[0].t;
      $('rlabel').textContent = 'REPLAY 1/2';
      cam.fov = 30;
      cam.updateProjectionMatrix();
      cam.position.set(0, 1.7, 3.0);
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
      const slow = state === 'ko' ? timeScale : state === 'cutB' ? cutScale : 1;
      const sdt = dt * slow;
      pushCd = Math.max(0, pushCd - dt);
      const stam = 0.55 + 0.45 * player.stamina / 100;   // a tired fighter moves slower
      let want = 0;
      if (fighting && !player.down) {
        const sl = player.punch || player.stagger > 0.15 ? 0.5 : 1;
        want = (controls.dir === 'forward' ? 1 : controls.dir === 'back' ? -1 : 0) * 2.2 * (0.8 + player.stats.speed / 250) * sl * stam;
        // LEAN BACK = Ali pull-back, ROLL = Dempsey roll. While either is held, UP / DOWN on the pad weave the body side to side.
        const mode = controls.lean === 1 ? 'back' : controls.lean === -1 ? 'roll' : null;
        player.dodge = mode;
        if (mode) {
          player.leanT = controls.dir === 'up' ? 1 : controls.dir === 'down' ? -1 : 0;
          player.crouchT = mode === 'roll' ? 0.45 + 0.4 * (1 - Math.min(1, Math.abs(player.lean))) : 0.1;
        } else {
          player.leanT = 0;
          player.crouchT = controls.dir === 'down' ? 1 : 0;
        }
        player.blocking = controls.block && !player.punch;
      } else if (!player.down) {
        player.crouchT = 0; player.leanT = 0; player.blocking = false; player.dodge = null;
      }
      const botOn = !training || (tActive && tTarget === 'dummy');
      if (fighting && botOn) bot.update(dt, tryPunch);
      else { bot.vx = 0; if (training) { foe.blocking = false; foe.dodge = null; foe.leanT = 0; foe.crouchT = 0; } }

      player.desiredV = want;
      foe.desiredV = bot.vx;

      // Knockdown count: the attacker backs off, the downed fighter fights to get up
      if (state === 'down' && downInfo) {
        const di = downInfo;
        di.time += dt;
        if (di.f === foe) di.bar += di.rate * dt / di.N * (0.7 + Math.random() * 0.6);
        di.bar = Math.max(0, di.bar - 0.05 * di.d * dt);
        const away = Math.abs(di.att.root.position.x - di.f.root.position.x);
        di.att.desiredV = away < 2.4 ? -di.att.dir * 1.6 : 0;
        di.f.desiredV = 0;
        $('wkBar').style.width = (di.bar * 100) + '%';
        $('wkN').textContent = Math.max(0, Math.ceil(di.T - di.time));
        if (di.bar >= 1) wakeSuccess();
        else if (di.time >= di.T) wakeFail();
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
      player.trackGloves(sdt);
      foe.trackGloves(sdt);

      // Punching bag physics: a pendulum that swings when hit
      if (training && tTarget === 'bag') {
        bag.t += sdt;
        const L = 1.9, A = 0.9, om = 0.9;
        const pa = tActive ? -A * om * om * Math.sin(om * bag.t) : 0;
        bag.w += (-(9.8 / L) * Math.sin(bag.th) - 1.3 * bag.w - (pa / L) * Math.cos(bag.th)) * sdt;
        bag.th += bag.w * sdt;
        bagG.position.x = 1.0 + (tActive ? A * Math.sin(om * bag.t) : 0);
        bagG.rotation.z = bag.th;
      }

      const target = training && tTarget === 'bag' ? bagDef : foe;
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
            } else if (att === player) popup('L', 'miss');
          }
        }
      });

      // Stamina comes back slowly; tired fighters recover less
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
      if (state === 'cutB' && cutd) {
        cutd.b += dt;
        cutScale = cutd.b < 1.0 ? 0.12 : Math.min(0.5, 0.12 + (cutd.b - 1.0) * 0.5);
        const v = mix(100, cutd.cons, smooth(cutd.b / 0.9));
        cutd.def.setCrack(smooth(cutd.b / 0.5));
        $('xrBar').style.width = v + '%';
        $('xrTxt').innerHTML = 'CONSCIOUSNESS ' + Math.round(v) + '%' + (cutd.b > 0.5 ? '<br>SKULL FRACTURE' : '');
      }

      const m = Math.floor(remaining / 60), s = Math.floor(remaining % 60);
      $('timer').textContent = m + ':' + String(s).padStart(2, '0');
      $('hpL').style.width = player.hp + '%';
      $('hpR').style.width = foe.hp + '%';
      $('stL').style.width = player.stamina + '%';
      $('stR').style.width = foe.stamina + '%';
      if (training) $('tstat').textContent = 'Hits ' + tHits + '  Top ' + tMax + ' km/h';

      if (state === 'fight' || state === 'ko' || state === 'cutB') {
        simT += sdt;
        frames.push({ t: simT, s: [player.snapshot(), foe.snapshot()] });
        if (frames.length > 420) frames.shift();
      }

      if (state === 'cutB' && cutd) {
        // Close-up on the head, drifting around it
        cutd.def.pointWorld('head', headV);
        const a = cutd.att.dir, th = 0.3 + cutd.b * 0.25;
        camTarget.set(headV.x - a * Math.sin(th) * 1.2, headV.y + 0.04, Math.cos(th) * 1.35);
        cam.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
        look.lerp(headV, 1 - Math.exp(-8 * dt));
        cam.fov = mix(cam.fov, 22, 0.05);
        cam.updateProjectionMatrix();
        cam.lookAt(look);
        if (cutd.b >= 1.9) endCut();
      } else if (state === 'ko') {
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
        const px = player.root.position.x, fx2 = (training && tTarget === 'bag') ? bagG.position.x : foe.root.position.x;
        const mid = (px + fx2) / 2, span = Math.abs(fx2 - px);
        camTarget.set(mid * 0.8, 1.6, 4.4 + Math.max(0, span - 2.2) * 0.55);
        cam.position.lerp(camTarget, 1 - Math.exp(-5 * dt));
        if (shake > 0) {
          cam.position.x += (Math.random() - 0.5) * shake * 0.1;
          cam.position.y += (Math.random() - 0.5) * shake * 0.1;
          shake = Math.max(0, shake - dt * 4);
        }
        look.lerp(_v.set(mid * 0.9, 1.2, 0), 1 - Math.exp(-6 * dt));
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
        const fxScale = state === 'cutB' ? cutScale : state === 'ko' ? timeScale : state === 'cutA' || state === 'replay' ? 0 : 1;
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
