import * as THREE from 'three';
import { Fighter } from '../game/fighter.js';
import { attachAccessories } from '../game/accessories3d.js';
import { profile } from '../data/profile.js';

// Small rotating 3D boxer for the Character screens
export function mountPreview(container, showGuard) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  cam.position.set(0, 1.25, 4.6);
  cam.lookAt(0, 1.0, 0);

  const f = new Fighter({ skin: profile.skin, guard: profile.guard, accessories: profile.equipped });
  f.kinematic = true;
  f.blocking = showGuard;
  scene.add(f.root);
  const acc = attachAccessories(f, profile.equipped);

  const fit = () => {
    const w = container.clientWidth || 200, h = container.clientHeight || 250;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  fit();

  let raf, alive = true, last = performance.now();
  const loop = t => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
    last = t;
    f.root.rotation.y += dt * 0.7;
    f.guard = profile.guard;
    f.setSkin(profile.skin);
    f.update(dt);
    acc.update(dt);
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(loop);

  return {
    destroy() { alive = false; cancelAnimationFrame(raf); renderer.dispose(); container.innerHTML = ''; }
  };
}
