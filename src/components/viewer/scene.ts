/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — ported from the original viewer.js (plain JavaScript)
// Interactive 3D Lancia Delta: slow auto-rotation, drag to turn, lights follow dark mode.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type SceneCallbacks = { onProgress?: (p: number) => void; onLoaded?: () => void; onError?: () => void };

/** Builds the scene inside `container`. Returns a cleanup function. */
export function createScene(container: HTMLElement, cb: SceneCallbacks = {}) {
  let disposed = false;
  // ---------------------------------------------------------------------------
  // Configuration
  // ---------------------------------------------------------------------------
  const PAINT = '#ff2b3d'; // body colour (red)
  const MODEL_URL = '/model/delta-v2.glb'; // textures 512 px, meshopt: 2.2 MB (was 5.2 MB). Rename on every change: browsers keep it for a year.
  const MODEL_ROTATION_Y = Math.PI / 2;   // model's nose is +Z; turn it to +X
  const CAR_LENGTH = 3.9;                 // metres

  // ---------------------------------------------------------------------------
  // Scene
  // ---------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
  camera.position.set(6.2, 2.0, 5.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.55, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;          // the wheel keeps scrolling the page; zoom has buttons
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.6;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x404650, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.0);
  sun.position.set(4, 8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 20 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // Ground: a dark floor that fades out at the edges, so headlight beams have something to land on
  function radialTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, '#fff'); grd.addColorStop(0.55, '#bbb'); grd.addColorStop(1, '#000');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(9, 64),
    new THREE.MeshStandardMaterial({ color: 0xd9dce0, roughness: 0.8, metalness: 0, transparent: true, alphaMap: radialTexture(), depthWrite: false })
  );
  ground.rotation.x = -Math.PI / 2;
  const GROUND_DAY = new THREE.Color(0xd4d7dc), GROUND_NIGHT = new THREE.Color(0x1b1d21);
  ground.receiveShadow = true;
  scene.add(ground);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 48 : 32;   // keep the whole car in frame on narrow screens
    // On wide screens the headline sits on the left, so shift the car to the right half.
    if (w > 900 && w / h > 1.15) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  const gltfLoader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/');
  gltfLoader.setDRACOLoader(draco);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const car = new THREE.Group();
  scene.add(car);

  gltfLoader.load(MODEL_URL, gltf => {
    if (disposed) return;
    setupModel(gltf.scene);
    cb.onLoaded?.();
  }, xhr => {
    if (xhr.total) cb.onProgress?.(xhr.loaded / xhr.total);
  }, err => {
    console.error(err);
    cb.onError?.();
  });

  function setupModel(root) {
    root.rotation.y = MODEL_ROTATION_Y;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    root.scale.multiplyScalar(CAR_LENGTH / Math.max(size.x, size.z));
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y;
    car.add(root);
    car.updateMatrixWorld(true);

    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      // Body colour: the "Paint" texture is light grey, so a colour tints it and keeps the wear and the clearcoat
      if (o.material?.name === 'Paint') o.material.color.set(PAINT);
    });
    setupLights(root);
    applyLightLevel(level);
  }

  // ---------------------------------------------------------------------------
  // Car lights
  // ---------------------------------------------------------------------------
  // Front lenses ("Light"/"LightBump") glow white. Tail lamps keep their texture;
  // a soft red halo and a red pool of light on the ground show them as lit.
  const frontLens = [], rearLens = [];
  const tailSwap = new Map();
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const beams = [], tailGlows = [];

  function setupLights(root) {
    const frontPos = [], rearPos = [];
    const center = new THREE.Vector3();
    const swap = new Map();   // original material -> { front, rear } clones

    root.traverse(o => {
      if (!o.isMesh || !o.material || !/^Light/i.test(o.material.name)) return;
      new THREE.Box3().setFromObject(o).getCenter(center);
      const atFront = center.x > 0;
      const isTail = /rear/i.test(o.material.name) && !atFront;
      if (!isTail && !atFront) return;               // reversing lights
      if (atFront && /rear/i.test(o.material.name)) return;  // front indicators share the tail-lamp material
      if (isTail) {                                  // keep the texture, add a faint red glow
        if (!tailSwap.has(o.material)) {
          const m = o.material.clone();
          m.emissive = new THREE.Color(0xff1408);
          m.emissiveIntensity = 0;
          tailSwap.set(o.material, m);
          rearLens.push(m);
        }
        o.material = tailSwap.get(o.material);
        rearPos.push(center.clone());
        return;
      }
      const key = 'front';
      if (!swap.has(o.material)) swap.set(o.material, {});
      const s = swap.get(o.material);
      if (!s[key]) {
        const m = o.material.clone();
        m.emissiveIntensity = 0;
        m.emissive = new THREE.Color(0xfff1d6);
        s[key] = m;
        frontLens.push(m);
      }
      o.material = s[key];
      frontPos.push(center.clone());
    });

    // one beam per side, placed at the average of that side's lamps
    const side = (list, sgn) => {
      const pts = list.filter(p => Math.sign(p.z) === sgn);
      if (!pts.length) return null;
      return pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
    };
    if (rearPos.length) {
      const rx = Math.min(...rearPos.map(p => p.x));
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.2),
        new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff1a0a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(rx - 0.55, 0.006, 0);
      scene.add(pool);
      tailGlows.push(pool);
    }
    for (const sgn of [-1, 1]) {
      const f = side(frontPos, sgn);
      if (f) {
        const spot = new THREE.SpotLight(0xfff0d8, 0, 14, 0.5, 0.7, 1.4);
        spot.position.copy(f);
        spot.target.position.set(f.x + 4, 0, f.z * 1.4);
        scene.add(spot, spot.target);
        beams.push(spot);
      }
      const r = side(rearPos.filter(p => Math.abs(p.z) > 0.35), sgn);
      if (r) {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a1a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false }));
        halo.scale.set(0.42, 0.26, 1);
        halo.position.set(r.x - 0.14, r.y, r.z);
        scene.add(halo);
        tailGlows.push(halo);
      }
    }
  }

  // Car lights follow the site theme (js/theme.js): dark mode = lights on, light mode = off.
  let lightsOn = document.documentElement.classList.contains('dark');
  let level = lightsOn ? 1 : 0;   // 0 = day, 1 = night with lights on
  const onTheme = e => { lightsOn = e.detail.dark; };
  document.addEventListener('themechange', onTheme);

  function applyLightLevel(t) {
    hemi.intensity = THREE.MathUtils.lerp(0.6, 0.08, t);
    sun.intensity = THREE.MathUtils.lerp(2.0, 0.25, t);
    scene.environmentIntensity = THREE.MathUtils.lerp(1.0, 0.3, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 1.15, t);
    ground.material.color.lerpColors(GROUND_DAY, GROUND_NIGHT, t);
    for (const m of frontLens) m.emissiveIntensity = 6 * t;
    for (const m of rearLens) m.emissiveIntensity = 0.7 * t;   // just a small bit
    for (const b of beams) b.intensity = 45 * t;
    for (const g of tailGlows) g.material.opacity = (g.isSprite ? 0.6 : 0.55) * t;
  }

  // ---------------------------------------------------------------------------
  // Rotation: always turning slowly; pauses while dragged, resumes a few seconds later
  // ---------------------------------------------------------------------------
  let resumeTimer;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(resumeTimer); });
  controls.addEventListener('end', () => { resumeTimer = setTimeout(() => { controls.autoRotate = true; }, 3000); });
  renderer.domElement.addEventListener('pointerdown', () => { renderer.domElement.style.cursor = 'grabbing'; });
  const onUp = () => { renderer.domElement.style.cursor = 'grab'; };
  addEventListener('pointerup', onUp);
  renderer.domElement.style.cursor = 'grab';

  // ---------------------------------------------------------------------------
  // Render loop (paused when off screen)
  // ---------------------------------------------------------------------------
  let visible = true;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
  io.observe(container);

  const clock = new THREE.Clock();
  applyLightLevel(level);
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible) return;
    const goal = lightsOn ? 1 : 0;
    if (level !== goal) {
      level += Math.sign(goal - level) * Math.min(Math.abs(goal - level), dt * 1.6);
      applyLightLevel(level);
    }
    controls.update();
    renderer.render(scene, camera);
  });


  return () => {
    disposed = true;
    renderer.setAnimationLoop(null);
    clearTimeout(resumeTimer);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('themechange', onTheme);
    removeEventListener('pointerup', onUp);
    controls.dispose();
    draco.dispose();
    scene.traverse(o => {
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); }
    });
    scene.environment?.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
