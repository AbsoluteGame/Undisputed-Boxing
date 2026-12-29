import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });

function tex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// HDR image-based lighting (a soft studio environment) with ACES tone mapping, a gentle key and
// fill light, and no spotlights, beams or glow over the ring. A phone browser cannot do real ray
// tracing, so reflections come from the environment map and the creases carry baked shadow.
export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.max(0.5, Math.min(devicePixelRatio, 2)));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.domElement.className = 'gl';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e14);
  scene.fog = new THREE.Fog(0x0b0e14, 16, 46);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 80);
  camera.position.set(-4, 1.9, 0.65);

  scene.add(new THREE.HemisphereLight(0xcfd9ff, 0x2a2420, 0.5));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.4);
  key.position.set(-3, 7, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.45);
  fill.position.set(4, 3, -5);
  scene.add(fill);

  import('three/addons/environments/RoomEnvironment.js').then(m => {
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new m.RoomEnvironment(), 0.04).texture;
    scene.traverse(o => { if (o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = 0.45; });
  }).catch(() => {});

  const floorTex = tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2a3250'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#222a45';
    for (let i = 0; i < 16; i += 2) g.fillRect((i * w) / 16, 0, w / 16, h);
    g.strokeStyle = '#d6372f'; g.lineWidth = 28; g.strokeRect(34, 34, w - 68, h - 68);
    g.strokeStyle = '#e0ad45'; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, 330, 0, Math.PI * 2); g.stroke();
    g.textAlign = 'center';
    g.font = 'italic 900 130px Impact, Arial Black, sans-serif';
    g.fillStyle = '#e0ad45'; g.fillText('UNDISPUTED', w / 2, h / 2 - 10);
    g.fillStyle = '#d6372f'; g.fillText('BOXING', w / 2, h / 2 + 120);
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 11.2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.001;
  const platform = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.1, 11.6), std(0x5a1512));
  platform.position.y = -0.55;
  const arena = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), std(0x0c0f16));
  arena.rotation.x = -Math.PI / 2;
  arena.position.y = -1.1;
  scene.add(top, platform, arena);

  // Ropes, posts and pads. The camera now sits behind the fighter, so the near end is left open.
  const H = 5.4;
  const corners = [[-H, -H, 0xd6372f], [H, -H, 0x2a6fd6], [H, H, 0xf1f2ee], [-H, H, 0xf1f2ee]];
  corners.forEach(([x, z, c]) => {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.55, 16), std(c, { roughness: 0.6 }));
    pad.position.set(x, 0.78, z);
    scene.add(pad);
  });
  const rope = (a, b, y, color) => {
    const A = new THREE.Vector3(a[0], y, a[1]), B = new THREE.Vector3(b[0], y, b[1]);
    const dir = new THREE.Vector3().subVectors(B, A);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, dir.length(), 10), std(color, { roughness: 0.55 }));
    m.position.copy(A).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(UP, dir.normalize());
    scene.add(m);
  };
  [0.55, 0.95, 1.35].forEach((y, i) => {
    const c = i === 1 ? 0xf1f2ee : 0xd6372f;
    rope(corners[0], corners[1], y, c);
    rope(corners[1], corners[2], y, c);
    rope(corners[3], corners[0], y, c);
    rope(corners[2], corners[3], y, c);
  });

  const rows = 3, per = 70, total = rows * per;
  const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.75, 0.35), std(0xffffff, { roughness: 1 }), total);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), std(0xffffff, { roughness: 1 }), total);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < per; i++) {
      const th = -0.2 * Math.PI + (i / (per - 1)) * 1.4 * Math.PI;
      const R = 11 + r * 2.2, y = -0.4 + r * 0.9;
      dummy.position.set(Math.cos(th) * R * 1.15, y, -Math.sin(th) * R);
      dummy.rotation.y = Math.atan2(-dummy.position.x, -dummy.position.z) + Math.PI;
      dummy.updateMatrix();
      bodies.setMatrixAt(n, dummy.matrix);
      col.setHSL(Math.random(), 0.25, 0.08 + Math.random() * 0.1);
      bodies.setColorAt(n, col);
      dummy.position.y += 0.55;
      dummy.updateMatrix();
      heads.setMatrixAt(n, dummy.matrix);
      col.setHSL(0.07, 0.3, 0.12 + Math.random() * 0.12);
      heads.setColorAt(n, col);
      n++;
    }
  }
  scene.add(bodies, heads);

  const screenTex = tex(1024, 256, (g, w, h) => {
    g.fillStyle = '#0a0d14'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.font = 'italic 900 150px Impact, Arial Black, sans-serif';
    g.fillStyle = '#f1f2ee'; g.fillText('UNDISPUTED', w * 0.36, 170);
    g.fillStyle = '#d6372f'; g.fillText('BOXING', w * 0.8, 170);
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.5), new THREE.MeshBasicMaterial({ map: screenTex }));
  screen.position.set(0, 6.5, -17);
  scene.add(screen);
  const screen2 = screen.clone();
  screen2.position.set(17, 6.5, 0);
  screen2.rotation.y = -Math.PI / 2;
  scene.add(screen2);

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
    render() { renderer.render(scene, camera); },
    dispose() { removeEventListener('resize', resize); renderer.dispose(); renderer.domElement.remove(); }
  };
}
