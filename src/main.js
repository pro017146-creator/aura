import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { gsap } from 'gsap';
import { createLight } from './light.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const dpr = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
const BASE = import.meta.env.BASE_URL;

const PAPER = new THREE.Color('#EFE8DE');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: true, powerPreference: 'high-performance' });
} catch {
  document.documentElement.classList.add('no-webgl');
  gsap.set('.bar, .hero__note, .hero__cue', { opacity: 1 });
  throw new Error('WebGL unavailable: static fallback');
}
renderer.setPixelRatio(dpr);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
if (mobile) renderer.transmissionResolutionScale = 0.6;

const scene = new THREE.Scene();
scene.background = PAPER.clone();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
const light = createLight(document.getElementById('light'), dpr);

// ---------- environment: a dim room with one slatted window, so the glass reflects blinds ----------
{
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: 0xcfc5b8, side: THREE.BackSide })));
  const slat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.9).multiplyScalar(9) });
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.3), slat);
    m.position.set(-6, 2 + i * 0.55, 5);
    m.lookAt(0, 1, 0);
    env.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.9;
  pm.dispose();
}

// ---------- paper sweep: floor curving into the wall ----------
function sweepGeometry(width = 16, floor = 6, R = 0.9, wall = 7, n = 24) {
  const prof = [[floor, 0], [R, 0]];
  for (let i = 1; i < n; i++) {
    const t = (i / n) * Math.PI / 2;
    prof.push([R - R * Math.sin(t), R - R * Math.cos(t)]);
  }
  prof.push([0, R], [0, wall]);
  const pos = [], idx = [];
  prof.forEach(([z, y]) => pos.push(-width / 2, y, z, width / 2, y, z));
  for (let i = 0; i < prof.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const paper = new THREE.Mesh(sweepGeometry(), new THREE.MeshStandardMaterial({ color: PAPER, roughness: 1 }));
paper.receiveShadow = true;
scene.add(paper);

const hemi = new THREE.HemisphereLight(0xfff6ea, 0xb8ab98, 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1de, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 1, far: 30 });
sun.shadow.radius = 6;
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

// ---------- the title is printed on the wall, so the glass refracts it for real ----------
const titleCanvas = document.createElement('canvas');
const titleTex = new THREE.CanvasTexture(titleCanvas);
titleTex.colorSpace = THREE.SRGBColorSpace;
titleTex.anisotropy = 8;
const title = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshStandardMaterial({ map: titleTex, roughness: 1 }),
);
title.receiveShadow = true;
title.position.z = 0.004;
scene.add(title);
let titleAspect = 0.3;

function drawTitle() {
  const size = 900, ctx = titleCanvas.getContext('2d');
  const font = `300 ${size}px "Cormorant Garamond"`;
  ctx.font = font;
  ctx.letterSpacing = `${-0.035 * size}px`;
  const m = ctx.measureText('AURA');
  const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 40;
  const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 40;
  titleCanvas.width = w;
  titleCanvas.height = h;
  ctx.font = font;
  ctx.letterSpacing = `${-0.035 * size}px`;
  ctx.fillStyle = '#EFE8DE';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1C1A17';
  ctx.fillText('AURA', 20 + m.actualBoundingBoxLeft, 20 + m.actualBoundingBoxAscent);
  titleAspect = h / w;
  titleTex.needsUpdate = true;
}

// ---------- bottle ----------
const bottle = new THREE.Group();
scene.add(bottle);

const liquidU = {
  uTitle: { value: titleTex },
  uTitleRect: { value: new THREE.Vector4() },
  uPaper: { value: PAPER.clone().multiplyScalar(0.92) },
  uTint: { value: new THREE.Color('#F3B49A') },
  uGlow: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(-1, 1, 1).normalize() },
};
// Opaque on purpose: three's transmission pass sees only opaque objects, so the glass refracts the liquid,
// and the liquid itself looks through to the printed wall.
const liquidMat = new THREE.ShaderMaterial({
  uniforms: liquidU,
  vertexShader: `
    varying vec3 vWorld; varying vec3 vN;
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    uniform sampler2D uTitle; uniform vec4 uTitleRect; uniform vec3 uPaper, uTint, uSunDir; uniform float uGlow;
    varying vec3 vWorld; varying vec3 vN;
    void main(){
      vec3 V = normalize(vWorld - cameraPosition);
      vec3 N = normalize(vN);
      vec3 R = refract(V, N, 1.0 / 1.36);
      vec3 col = uPaper;
      if (R.z < -1e-4) {
        vec3 h = vWorld + R * (-vWorld.z / R.z);
        vec2 uv = (h.xy - uTitleRect.xy) / uTitleRect.zw + 0.5;
        if (h.y > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))))
          col = texture2D(uTitle, uv).rgb * 0.92;
      }
      float fr = pow(1.0 - abs(dot(V, N)), 2.5);
      col = mix(col, col * uTint, 0.8);
      col = mix(col, uTint * vec3(0.55, 0.36, 0.32), fr * 0.7);
      col += uTint * 0.12 * max(dot(N, normalize(uSunDir)), 0.0);
      col += vec3(1.0, 0.5, 0.2) * uGlow * (0.35 + 0.65 * fr);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  transmission: 1,
  roughness: 0.035,
  ior: 1.5,
  thickness: 0.9,
  attenuationColor: new THREE.Color('#F2E4D6'),
  attenuationDistance: 2.2,
  specularIntensity: 1,
  envMapIntensity: 1.25,
});
const metalMat = new THREE.MeshPhysicalMaterial({
  color: new THREE.Color('#E2D9CC'),
  metalness: 1,
  roughness: 0.26,
  anisotropy: 0.7,
  envMapIntensity: 1.1,
});
const engraveMat = new THREE.MeshStandardMaterial({ color: 0xf6f1ea, roughness: 0.75 });

// Caustic: light focused through the liquid lands on the paper, opposite the sun
const causticTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,190,130,1)');
  g.addColorStop(0.35, 'rgba(255,150,100,0.45)');
  g.addColorStop(1, 'rgba(255,140,90,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
const caustic = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: causticTex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }),
);
caustic.rotation.x = -Math.PI / 2;
caustic.position.y = 0.003;
scene.add(caustic);

// Contact shadow: the soft dark where glass meets paper, so the bottle sits instead of floating
const contact = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(40,30,22,0.7)');
  g.addColorStop(0.5, 'rgba(40,30,22,0.25)');
  g.addColorStop(1, 'rgba(40,30,22,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  scene.add(m);
  return m;
})();

const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
const ready = new GLTFLoader().setDRACOLoader(draco).loadAsync(`${BASE}models/bottle.glb`).then((gltf) => {
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.name.toLowerCase();
    if (n.startsWith('glass') || n.startsWith('neck')) o.material = glassMat;
    else if (n.startsWith('liquid')) { o.material = liquidMat; o.castShadow = true; }
    else if (n.startsWith('cap') || n.startsWith('collar')) { o.material = metalMat; o.castShadow = true; }
    else if (n.startsWith('engrave')) o.material = engraveMat;
  });
  bottle.add(gltf.scene);
});

// ---------- layout ----------
const layout = { bottleX: 1.3, bottleZ: 1.3, scale: 1.15 };
function resize() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  const portrait = aspect < 0.9;
  camera.aspect = aspect;
  camera.fov = portrait ? 40 : 28;
  const dist = portrait ? 8.6 : 9;
  camera.position.set(0, 1.55, dist);
  camera.lookAt(0, portrait ? 1.05 : 1.2, 0);
  camera.updateProjectionMatrix();

  const visH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const visW = visH * aspect;
  const tw = Math.min(visW * (portrait ? 0.9 : 0.86), 7.4);
  const th = tw * titleAspect;
  title.scale.set(tw, th, 1);
  title.position.x = portrait ? 0 : -visW * 0.04;
  title.position.y = portrait ? 1.05 + visH * 0.25 : 0.62 + th / 2;
  liquidU.uTitleRect.value.set(title.position.x, title.position.y, tw, th);

  Object.assign(layout, portrait
    ? { bottleX: 0.3, bottleZ: 1.2, scale: 1.1 }
    : { bottleX: Math.min(visW * 0.2, 1.7), bottleZ: 1.3, scale: 1.3 });
  bottle.position.set(layout.bottleX, 0, layout.bottleZ);
  bottle.scale.setScalar(layout.scale);
  contact.position.set(layout.bottleX, 0.002, layout.bottleZ);
  contact.scale.set(1.5 * layout.scale, 0.75 * layout.scale, 1);

  renderer.setSize(w, h, false);
  light.resize(w, h);
}

// ---------- the sun follows the cursor (or the phone's tilt) ----------
const sunState = { x: 0, y: 0, tx: 0, ty: 0, lastInput: -10 };
const clockEl = document.querySelector('[data-time]');
const degEl = document.querySelector('[data-deg]');
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  sunState.tx = (e.clientX / innerWidth) * 2 - 1;
  sunState.ty = 1 - (e.clientY / innerHeight) * 2;
  sunState.lastInput = performance.now() / 1000;
});
function onTilt(e) {
  if (e.gamma == null) return;
  sunState.tx = THREE.MathUtils.clamp(e.gamma / 30, -1, 1);
  sunState.ty = THREE.MathUtils.clamp((e.beta - 45) / 30, -1, 1);
  sunState.lastInput = performance.now() / 1000;
}
if (mobile && 'DeviceOrientationEvent' in window) {
  const ask = DeviceOrientationEvent.requestPermission;
  if (typeof ask === 'function') {
    addEventListener('touchend', () => ask().then((s) => s === 'granted' && addEventListener('deviceorientation', onTilt)).catch(() => {}), { once: true });
  } else addEventListener('deviceorientation', onTilt);
}

const intro = { offset: reduced ? 0 : 1.6, turn: reduced ? 0 : -0.9 };
function applySun(t) {
  const s = sunState;
  if (!reduced && t - s.lastInput > 4) { // idle: the light breathes on its own
    s.tx = Math.sin(t * 0.13) * 0.45;
    s.ty = Math.sin(t * 0.09 + 1) * 0.3;
  }
  const k = reduced ? 1 : 0.045;
  s.x += (s.tx - s.x) * k;
  s.y += (s.ty - s.y) * k;

  const u = light.u;
  u.uAngle.value = -0.46 + s.x * 0.16;
  u.uOffset.value = s.x * 0.22 + s.y * 0.05 + intro.offset;
  u.uSpacing.value = 0.082 - s.y * 0.012;
  u.uWin.value.set(-0.15 + s.x * 0.3, 0.02 + s.y * 0.12);

  sun.position.set(-5.5 + s.x * 4, 6.5 + s.y * 2.5, 6);
  sun.target.position.set(layout.bottleX, 0.6, layout.bottleZ);
  liquidU.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
  scene.environmentRotation.y = s.x * 0.7;

  // caustic sits on the floor away from the light
  const away = new THREE.Vector2(-liquidU.uSunDir.value.x, -liquidU.uSunDir.value.z).normalize();
  caustic.position.x = layout.bottleX + away.x * 0.95 * layout.scale;
  caustic.position.z = layout.bottleZ + away.y * 0.95 * layout.scale;
  caustic.scale.set(1.5 * layout.scale, 0.75 * layout.scale, 1);
  caustic.rotation.z = Math.atan2(away.y, away.x);

  bottle.rotation.y = -0.35 + intro.turn + s.x * 0.12 + (reduced ? 0 : Math.sin(t * 0.35) * 0.03);

  const minutes = 7 * 60 + 12 + Math.round(s.x * 38);
  clockEl.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  degEl.textContent = Math.round(23 + s.y * 9);
}

// ---------- start ----------
function frame(ms) {
  const t = ms / 1000;
  applySun(t);
  renderer.render(scene, camera);
  light.render(camera, t);
}

await document.fonts.load('300 100px "Cormorant Garamond"');
drawTitle();
resize();
addEventListener('resize', resize);
await ready;
renderer.compile(scene, camera);
renderer.setAnimationLoop(frame);

// Intro: the blinds open and the first band of shadow slides across
const tl = gsap.timeline({ delay: reduced ? 0 : 0.25 });
if (reduced) {
  light.u.uOpen.value = 1;
  gsap.set('.bar, .hero__note, .hero__cue', { opacity: 1 });
} else {
  tl.to(light.u.uOpen, { value: 1, duration: 2.6, ease: 'power2.inOut' }, 0)
    .to(intro, { offset: 0, duration: 3.4, ease: 'power3.out' }, 0)
    .to(intro, { turn: 0, duration: 3.2, ease: 'power3.out' }, 0)
    .fromTo('.bar, .hero__note, .hero__cue', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.12, ease: 'power2.out' }, 1.3);
}
