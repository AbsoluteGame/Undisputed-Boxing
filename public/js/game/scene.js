import * as THREE from 'three';
import { settings, resolutionScale } from '../core/settings.js';

const UP = new THREE.Vector3(0, 1, 0);

export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: settings.resolution !== 'low', powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.max(0.5, Math.min(devicePixelRatio, 2) * resolutionScale()));
  renderer.domElement.className = 'gl';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e13);
  scene.fog = new THREE.Fog(0x0b0e13, 9, 24);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 60);
  camera.position.set(0, 1.85, -4.5);

  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x222233, 1.1));
  const key = new THREE.DirectionalLight(0xfff0d0, 1.8);
  key.position.set(2, 7, -2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x6688ff, 0.5);
  fill.position.set(-3, 3, 4);
  scene.add(fill);

  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9, ...o });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.3, 11.4), std(0x2a3142));
  floor.position.y = -0.15;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(15, 0.2, 15), std(0x12151c));
  apron.position.y = -0.4;
  const circle = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.9, 48), new THREE.MeshBasicMaterial({ color: 0xd6372f }));
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.01;
  scene.add(floor, apron, circle);

  const H = 5.4;
  const corners = [[-H, -H, 0xd6372f], [H, -H, 0x2a6fd6], [H, H, 0x2a6fd6], [-H, H, 0xd6372f]];
  corners.forEach(([x, z, c]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.7, 8), std(c));
    post.position.set(x, 0.85, z);
    scene.add(post);
  });
  const rope = (a, b, y, color) => {
    const A = new THREE.Vector3(a[0], y, a[1]), B = new THREE.Vector3(b[0], y, b[1]);
    const dir = new THREE.Vector3().subVectors(B, A);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, dir.length(), 6), std(color, { emissive: color, emissiveIntensity: 0.25 }));
    m.position.copy(A).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(UP, dir.normalize());
    scene.add(m);
  };
  [0.6, 1.0, 1.4].forEach((y, i) => {
    const c = i === 1 ? 0xf1f2ee : 0xd6372f;
    for (let n = 0; n < 4; n++) rope(corners[n], corners[(n + 1) % 4], y, c);
  });

  const resize = () => {
    const w = container.clientWidth || innerWidth, h = container.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  return {
    renderer, scene, camera,
    dispose() { removeEventListener('resize', resize); renderer.dispose(); renderer.domElement.remove(); }
  };
}
