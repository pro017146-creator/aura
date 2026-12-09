import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';
import { gsap } from 'gsap';

// Hero = a Cycles-rendered sequence of the sun moving through the blinds.
// The cursor (or the phone's tilt) chooses where the sun is; neighbouring frames are cross-faded.
const FRAMES = 24;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const loader = document.querySelector('[data-loader]');
const clockEl = document.querySelector('[data-time]');
const degEl = document.querySelector('[data-deg]');

const set = () => (innerWidth / innerHeight < 0.9 ? 'mobile' : 'desktop');
let current = set();
const cache = {};

function load(kind) {
  if (cache[kind]) return cache[kind];
  let done = 0;
  cache[kind] = Promise.all(Array.from({ length: FRAMES }, (_, i) =>
    fetch(`${import.meta.env.BASE_URL}hero/${kind}/sun_${String(i).padStart(2, '0')}.webp`)
      .then((r) => r.blob())
      .then(createImageBitmap)
      .then((bmp) => {
        loader.textContent = `${String(Math.round((++done / FRAMES) * 100)).padStart(2, '0')}%`;
        return bmp;
      })));
  return cache[kind];
}

let frames = [];
const sun = { pos: (FRAMES - 1) / 2, target: (FRAMES - 1) / 2, lastInput: -10 };

function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  if (set() !== current) {
    current = set();
    load(current).then((f) => { frames = f; });
  }
}

function drawFrame(img, alpha) {
  // Fit width so the title is never cropped; if the frame is shorter than the screen,
  // pin it to the top and extend the floor by stretching the frame's last rows.
  const s = canvas.width / img.width;
  const w = canvas.width, h = img.height * s;
  const y = h >= canvas.height ? (canvas.height - h) / 2 : 0;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, 0, y, w, h);
  if (y + h < canvas.height) ctx.drawImage(img, 0, img.height - 2, img.width, 2, 0, y + h - 1, w, canvas.height - y - h + 1);
}

function draw() {
  if (!frames.length) return;
  const p = Math.min(Math.max(sun.pos, 0), FRAMES - 1);
  const i = Math.floor(p), f = p - i;
  drawFrame(frames[i], 1);
  if (f > 0.002 && frames[i + 1]) drawFrame(frames[i + 1], f);
  ctx.globalAlpha = 1;

  const s = (p / (FRAMES - 1)) * 2 - 1;
  const minutes = 7 * 60 + 12 + Math.round(s * 38);
  clockEl.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  degEl.textContent = Math.round(30 + s * 6);
}

const toPos = (s) => ((Math.max(-1, Math.min(1, s)) + 1) / 2) * (FRAMES - 1);
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  sun.target = toPos((e.clientX / innerWidth) * 2 - 1);
  sun.lastInput = performance.now() / 1000;
});
function onTilt(e) {
  if (e.gamma == null) return;
  sun.target = toPos(e.gamma / 25);
  sun.lastInput = performance.now() / 1000;
}
if ('DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches) {
  document.querySelector('[data-cue]').textContent = 'Tilt to move the light';
  const ask = DeviceOrientationEvent.requestPermission;
  if (typeof ask === 'function') {
    addEventListener('touchend', () => ask().then((r) => r === 'granted' && addEventListener('deviceorientation', onTilt)).catch(() => {}), { once: true });
  } else addEventListener('deviceorientation', onTilt);
}

let introDone = reduced;
function tick(ms) {
  const t = ms / 1000;
  if (introDone) {
    if (!reduced && t - sun.lastInput > 4) sun.target = toPos(Math.sin(t * 0.12) * 0.55); // idle: the light breathes
    sun.pos += (sun.target - sun.pos) * (reduced ? 1 : 0.06);
  }
  draw();
  requestAnimationFrame(tick);
}

resize();
addEventListener('resize', resize);
frames = await load(current);
requestAnimationFrame(tick);

const ui = '.bar, .hero__note, .hero__cue';
gsap.to(loader, { opacity: 0, duration: 0.6, ease: 'power2.out' });
if (reduced) {
  gsap.set(canvas, { opacity: 1 });
  gsap.set(ui, { opacity: 1 });
} else {
  // Intro: the sun crosses the whole window once, then settles where the cursor is
  sun.pos = 0;
  gsap.timeline()
    .fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'power2.out' }, 0)
    .to(sun, { pos: FRAMES - 1, duration: 2.6, ease: 'power2.inOut' }, 0.1)
    .to(sun, { pos: () => sun.target, duration: 1.6, ease: 'power3.out', onComplete: () => { introDone = true; } })
    .fromTo(ui, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.12, ease: 'power2.out' }, 1.6);
}
