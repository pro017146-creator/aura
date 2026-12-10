import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/300-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import 'lenis/dist/lenis.css';
import './style.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initMist } from './mist.js';
import { initNotes } from './notes.js';
import { blinds, sunCursor, riseTitles, slatPages, dayLine, lampOver, magnetic } from './fx.js';

gsap.registerPlugin(ScrollTrigger);

// All imagery is rendered in Blender Cycles (blender/scene.py) and played back as frame sequences:
//   hero  — 24 sun positions, chosen by the cursor / phone tilt
//   day   — 40 frames from morning to dusk, driven by scroll through the chapters
//   turn  — 48 frames of the flacon turning, driven by scroll and drag
const HERO_N = 24, DAY_N = 40, TURN_N = 48, FIN_N = 32;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BASE = import.meta.env.BASE_URL;
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const loader = document.querySelector('[data-loader]');
const clockEl = document.querySelector('[data-time]');
const degEl = document.querySelector('[data-deg]');
const pad = (n) => String(n).padStart(2, '0');
const shutters = blinds();
if (!reduced) document.documentElement.classList.add('motion');
const setDayLine = dayLine();

function loadSeq(dir, name, n, onEach) {
  let done = 0;
  return Promise.all(Array.from({ length: n }, (_, i) =>
    fetch(`${BASE}${dir}/${name}_${pad(i)}.webp`)
      .then((r) => r.blob())
      .then(createImageBitmap)
      .then((b) => { onEach?.(++done / n); return b; })));
}

const kind = () => (innerWidth / innerHeight < 0.9 ? 'mobile' : 'desktop');
let current = kind();
const seqs = { hero: [], day: [], turn: [], fin: [] };
const engaged = new Promise((go) => {
  for (const e of ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, go, { once: true, passive: true });
});
function loadScene(k) {
  const hero = loadSeq(`hero/${k}`, 'sun', HERO_N, (p) => { loader.textContent = `${pad(Math.round(p * 99))}%`; });
  // the day is only needed once the visitor starts to move, so it does not compete with the first screen
  hero.then((f) => { if (k === current) seqs.hero = f; })
    .then(() => engaged)
    .then(() => loadSeq(`day/${k}`, 'day', DAY_N))
    .then((f) => { if (k === current) seqs.day = f; })
    .catch(() => {}); // day frames are optional until rendered
  return hero;
}

// ---------- drawing ----------
let lift = 0; // fraction of the screen the photograph is raised by (phone chapters: the page covers the lower half)
function fitWidth(c, x, img, alpha) {
  // Fit width so the title is never cropped; a frame shorter than the screen is pinned to the top
  // and the floor is extended by stretching its last rows.
  const w = c.canvas.width, h = img.height * (w / img.width);
  const y = (h >= c.canvas.height ? (c.canvas.height - h) / 2 : 0) - lift * c.canvas.height;
  c.globalAlpha = alpha;
  c.drawImage(img, 0, y, w, h);
  if (y + h < c.canvas.height) c.drawImage(img, 0, img.height - 2, img.width, 2, 0, y + h - 1, w, c.canvas.height - y - h + 1);
}
function drawSeq(c, frames, pos, alpha, draw = fitWidth, wrap = false) {
  const n = frames.length;
  if (!n) return false;
  const p = wrap ? ((pos % n) + n) % n : Math.min(Math.max(pos, 0), n - 1);
  const i = Math.floor(p), f = p - i, j = wrap ? (i + 1) % n : Math.min(i + 1, n - 1);
  draw(c, 0, frames[i], alpha);
  if (f > 0.002) draw(c, 0, frames[j], alpha * f);
  c.globalAlpha = 1;
  return true;
}

// ---------- state ----------
const sun = { pos: (HERO_N - 1) / 2, target: (HERO_N - 1) / 2, lastInput: -10 };
const day = { progress: 0, mix: 0 };
const toPos = (s) => ((Math.max(-1, Math.min(1, s)) + 1) / 2) * (HERO_N - 1);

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
  document.querySelector('[data-cue]').textContent = 'Tilt';
  document.querySelector('[data-press]').textContent = 'Tap the glass';
  document.querySelector('[data-scroll]').textContent = 'Scroll';
  const ask = DeviceOrientationEvent.requestPermission;
  if (typeof ask === 'function') {
    addEventListener('touchend', () => ask().then((r) => r === 'granted' && addEventListener('deviceorientation', onTilt)).catch(() => {}), { once: true });
  } else addEventListener('deviceorientation', onTilt);
}

function setClock(minutes, deg) {
  const m = Math.round(minutes);
  clockEl.textContent = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  degEl.textContent = Math.round(deg);
}

function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  turn.resize();
  fin.resize();
  if (kind() !== current) {
    current = kind();
    loadScene(current);
    if (fin.state.kind) fin.load(); // the finale was already wanted: fetch the other orientation
  }
}

// ---------- the flacon: scroll turns it once, dragging adds to it ----------
const turn = (() => {
  const el = document.querySelector('[data-turn]');
  const c = el.getContext('2d');
  const state = { scroll: 0, drag: 0, vel: 0, dragging: false, lastX: 0 };
  const square = (cc, _x, img, alpha) => {
    cc.globalAlpha = alpha;
    cc.drawImage(img, 0, 0, cc.canvas.width, cc.canvas.height);
  };
  el.addEventListener('pointerdown', (e) => {
    state.dragging = true; state.lastX = e.clientX; el.setPointerCapture(e.pointerId);
    document.querySelector('[data-hint]').style.opacity = 0;
  });
  el.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    const d = ((e.clientX - state.lastX) / el.clientWidth) * TURN_N * 0.8;
    state.drag -= d; state.vel = -d; state.lastX = e.clientX;
  });
  const end = () => { state.dragging = false; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return {
    state,
    resize() {
      const dpr = Math.min(devicePixelRatio, 2);
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
    },
    draw() {
      if (!state.dragging && !reduced) { state.drag += state.vel; state.vel *= 0.92; } // a little inertia
      drawSeq(c, seqs.turn, state.scroll * TURN_N + state.drag, 1, square, true);
    },
    load() {
      if (this.loading) return;
      this.loading = loadSeq('turn', 'turn', TURN_N).then((f) => {
        seqs.turn = f;
        // the section takes the exact paper tone of the render, so the frame has no visible edge
        const probe = document.createElement('canvas').getContext('2d');
        probe.drawImage(f[0], 0, 0, 16, 16, 0, 0, 1, 1); // a corner of empty paper
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        document.documentElement.style.setProperty('--turn-bg', `rgb(${r} ${g} ${b})`);
      }).catch(() => {});
    },
  };
})();

// ---------- the last light: scroll brings the caustic into focus ----------
const fin = (() => {
  const el = document.querySelector('[data-fin]');
  const c = el.getContext('2d');
  const line = document.querySelector('[data-fin-line]');
  const cover = (cc, _x, img, alpha) => {
    const k = Math.max(cc.canvas.width / img.width, cc.canvas.height / img.height);
    const w = img.width * k, h = img.height * k;
    cc.globalAlpha = alpha;
    cc.drawImage(img, (cc.canvas.width - w) / 2, (cc.canvas.height - h) / 2, w, h);
  };
  const state = { progress: 0, visible: false, kind: null };
  return {
    state,
    resize() {
      const dpr = Math.min(devicePixelRatio, 2);
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
    },
    load() {
      if (state.kind === current) return;
      state.kind = current;
      const k = current;
      loadSeq(`finale/${k}`, 'fin', FIN_N).then((f) => {
        if (k !== current) return;
        seqs.fin = f;
        const probe = document.createElement('canvas').getContext('2d');
        probe.drawImage(f[0], 0, f[0].height - 16, 16, 16, 0, 0, 1, 1); // a corner of the floor
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        document.documentElement.style.setProperty('--fin-bg', `rgb(${r} ${g} ${b})`);
      }).catch(() => { state.kind = null; });
    },
    draw() {
      // the word comes into focus over the first 70% of the section, then holds
      const p = Math.min(state.progress / 0.7, 1);
      drawSeq(c, seqs.fin, p * (FIN_N - 1), 1, cover);
      line.style.opacity = Math.max(0, (p - 0.85) / 0.15);
    },
  };
})();

// ---------- frame loop ----------
let introDone = reduced;
let flaconVisible = false;
function tick(t) {
  if (introDone && day.mix < 1) {
    if (!reduced && t - sun.lastInput > 4) sun.target = toPos(Math.sin(t * 0.12) * 0.55); // idle: the light breathes
    sun.pos += (sun.target - sun.pos) * (reduced ? 1 : 0.06);
  }
  // phone: the page covers the lower half in every chapter; desktop: only noon's paper band
  lift = current === 'mobile' ? day.mix * 0.13 : day.mix * 0.1 * Math.max(0, 1 - Math.abs(day.progress - 0.5) / 0.22);
  if (day.mix < 1) drawSeq(ctx, seqs.hero, sun.pos, 1);
  if (day.mix > 0 && !drawSeq(ctx, seqs.day, day.progress * (DAY_N - 1), day.mix)) {
    drawSeq(ctx, seqs.hero, sun.pos, 1); // day frames not loaded yet
  }

  // the clock follows the light: the hero's morning, then the day's hours
  const s = (sun.pos / (HERO_N - 1)) * 2 - 1;
  if (day.mix < 0.5) setClock(7 * 60 + 12 + s * 38, 30 + s * 6);
  else {
    const p = day.progress;
    setClock(7 * 60 + 12 + p * (19 * 60 + 5 - (7 * 60 + 12)), p < 0.5 ? 30 + (58 - 30) * p * 2 : 58 - (58 - 9) * (p - 0.5) * 2);
  }
  setDayLine(Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)), day.mix < 0.5 ? 0 : day.progress);
  if (flaconVisible) turn.draw();
  if (fin.state.visible) fin.draw();
}

// ---------- scroll ----------
const lenis = reduced ? null : new Lenis({ lerp: 0.085, anchors: true });
if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

ScrollTrigger.create({
  trigger: '[data-day]', start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => { day.progress = st.progress; },
});
ScrollTrigger.create({
  trigger: '[data-day]', start: 'top bottom', end: 'top 35%',
  onUpdate: (st) => { day.mix = st.progress; },
});
let dayActive = false;
ScrollTrigger.create({
  trigger: '[data-day]', start: 'top 45%', end: 'bottom 70%',
  onToggle: (st) => { dayActive = st.isActive; },
});
ScrollTrigger.create({
  trigger: '[data-day]', start: 'top 10%', toggleClass: { targets: '.bar', className: 'is-solid' }, end: 'max',
});
ScrollTrigger.create({
  trigger: '[data-flacon]', start: 'top 300%', once: true, onEnter: () => turn.load(),
});
ScrollTrigger.create({
  trigger: '[data-finale]', start: 'top 300%', once: true, onEnter: () => fin.load(),
});
ScrollTrigger.create({
  trigger: '[data-finale]', start: 'top bottom', end: 'bottom top',
  onToggle: (st) => { fin.state.visible = st.isActive; },
});
ScrollTrigger.create({
  trigger: '[data-finale]', start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => { fin.state.progress = st.progress; },
});
ScrollTrigger.create({
  trigger: '[data-flacon]', start: 'top bottom', end: 'bottom top',
  onToggle: (st) => { flaconVisible = st.isActive; },
});
ScrollTrigger.create({
  trigger: '[data-flacon]', start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => { turn.state.scroll = st.progress; },
});

if (!reduced) {
  gsap.utils.toArray('.page').forEach((page) => {
    gsap.from(page.querySelectorAll('.page__text, .notes__head, .notes div'), {
      y: 24, opacity: 0, duration: 1.1, stagger: 0.07, ease: 'power3.out',
      scrollTrigger: { trigger: page.parentElement, start: 'top 55%' },
    });
  });
  riseTitles('.page__title, .flacon__title, .acquire__title');
  slatPages();
  sunCursor();
  lampOver(document.querySelector('[data-flacon]'));
  magnetic(document.querySelector('[data-acquire]'));
  gsap.from('.acquire__still, .facts div, .acquire__row, .acquire__note', {
    y: 40, opacity: 0, duration: 1.3, stagger: 0.1, ease: 'power3.out',
    scrollTrigger: { trigger: '.acquire', start: 'top 70%' },
  });
}

document.querySelector('[data-acquire]').addEventListener('click', (e) => {
  e.preventDefault();
  e.currentTarget.dataset.done = '';
  e.currentTarget.firstElementChild.textContent = 'Reserved — demo only';
});

// ---------- start ----------
resize();
addEventListener('resize', resize);
seqs.hero = await loadScene(current);
gsap.ticker.add(tick);
if (!reduced) {
  initMist({ frame: () => seqs.hero[0], kind: () => current });
  engaged.then(() => initNotes(() => ({ active: dayActive, progress: day.progress })));
}

const ui = '.bar, .hero__cue'; // the hero note is shown at once: it is the first thing to read
const opening = shutters.open(reduced);
if (reduced) {
  gsap.set(canvas, { opacity: 1 });
  gsap.set(ui, { opacity: 1 });
} else {
  // Intro: the sun crosses the whole window once, then settles where the cursor is
  sun.pos = 0;
  gsap.set(canvas, { opacity: 1 });
  opening.add(gsap.timeline()
    .to(sun, { pos: HERO_N - 1, duration: 2.6, ease: 'power2.inOut' }, 0.1)
    .to(sun, { pos: () => sun.target, duration: 1.6, ease: 'power3.out', onComplete: () => { introDone = true; } })
    .fromTo(ui, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.12, ease: 'power2.out' }, 1.6), 0.2);
}
