import '@fontsource/bodoni-moda/400.css';
import '@fontsource/bodoni-moda/400-italic.css';
import '@fontsource/bodoni-moda/500.css';
import '@fontsource-variable/instrument-sans/wght.css';
import 'lenis/dist/lenis.css';
import './style.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { initMist } from './mist.js';
import { Seq } from './frames.js';
import { blinds, riseTitles, slatPages, dayLine } from './fx.js';

gsap.registerPlugin(ScrollTrigger);

// All imagery is rendered in Blender Cycles (blender/scene.py) and played back as frame sequences:
//   hero  — 24 sun positions, chosen by the cursor / phone tilt
//   day   — 40 frames from morning to dusk, driven by scroll through the chapters
//   turn  — 48 frames of the flacon turning, driven by scroll and drag
const HERO_N = 24, DAY_N = 40, TURN_N = 48, FIN_N = 32;
const DAY_CUTS = [Math.round(DAY_N / 3), Math.round((2 * DAY_N) / 3)]; // the three camera set-ups, as rendered

// One clock for the whole page. Each chapter opens at its own hour; the light, the chapter label, the day line
// and the shown time are all read from this one scale.
// the knots sit where each chapter's page has settled on screen (60% into the chapter): there the clock reads
// exactly the chapter's label
const AT = (i) => (i + 0.6) / 3;
const HOURS = [[0, 6 * 60 + 40], [AT(0), 7 * 60 + 12], [AT(1), 12 * 60 + 40], [AT(2), 19 * 60 + 5], [1, 19 * 60 + 30]];
const SUN_DEG = [[0, 12], [AT(0), 18], [AT(1), 58], [AT(2), 9], [1, 5]];
const along = (knots, p) => {
  for (let i = 1; i < knots.length; i++) {
    if (p <= knots[i][0]) {
      const [p0, v0] = knots[i - 1], [p1, v1] = knots[i];
      return v0 + ((v1 - v0) * (p - p0)) / (p1 - p0);
    }
  }
  return knots[knots.length - 1][1];
};
console.assert(along(HOURS, AT(0)) === 432 && along(HOURS, AT(1)) === 760 && along(HOURS, AT(2)) === 1145, 'chapter hours');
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

const frameUrls = (dir, name, n, pick) => (pick ?? [...Array(n).keys()]).map((i) => `${BASE}${dir}/${name}_${pad(i)}.webp`);
const wait = (ms) => new Promise((go) => setTimeout(go, ms));
// natural widths of the renders: frames are decoded at the drawn size, never larger than the file
const SRC_W = { hero: { desktop: 2400, mobile: 1080 }, day: { desktop: 1600, mobile: 900 }, fin: { desktop: 1600, mobile: 900 }, turn: 1200 };
const HERO_DIM = { desktop: { width: 2400, height: 1200 }, mobile: { width: 1080, height: 1920 } };

const kind = () => (innerWidth / innerHeight < 0.9 ? 'mobile' : 'desktop');
let current = kind();
const S = { hero: null, day: null };
const engaged = new Promise((go) => {
  for (const e of ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, go, { once: true, passive: true });
});
// Reduced motion: no hero film (the still photograph stays), three day frames instead of forty, no turn or finale films.
function makeScene(k) {
  S.hero?.dispose();
  S.day?.dispose();
  S.hero = reduced ? null : new Seq(frameUrls(`hero/${k}`, 'sun', HERO_N));
  S.day = new Seq(frameUrls(`day/${k}`, 'day', DAY_N, reduced ? [0, 20, 39] : null), { keep: reduced ? 3 : 4 });
  S.day.cuts = reduced ? null : DAY_CUTS;
  sizeScene();
  lastKey = '';
  const hero = S.hero ? S.hero.load({ onEach: (p) => { loader.textContent = `${pad(Math.round(p * 99))}%`; } }) : Promise.resolve(0);
  const day = S.day;
  // the day is only needed once the visitor starts to move, so it does not compete with the first screen
  hero.then(() => engaged).then(() => day.load());
  return hero;
}
function sizeScene() {
  S.hero?.setWidth(Math.min(canvas.width, SRC_W.hero[current]));
  S.day?.setWidth(Math.min(canvas.width, SRC_W.day[current]));
}

// ---------- drawing ----------
let lift = 0; // fraction of the screen the photograph is raised by (phone chapters: the page covers the lower half)
// Cover the screen, never stretch: the frame is scaled to fill and placed like CSS object-position (fx, fy),
// the same rule as the still <img> under the canvas, so the first film frame lands exactly on the photograph.
// The renders carry the margins: hero frames are 2:1 on desktop, 9:16 on phones.
const coverAt = (fx, fy) => (c, img, alpha) => {
  const W = c.canvas.width, H = c.canvas.height, k = Math.max(W / img.width, H / img.height);
  const w = img.width * k, h = img.height * k;
  c.globalAlpha = alpha;
  c.drawImage(img, (W - w) * fx, (H - h) * fy - lift * H, w, h);
};
const fitCover = coverAt(0.5, 0.35); // hero: same as the still's object-position
const dayCover = coverAt(0.5, 0.62); // the day's 16:10 shots keep the flacon's base on ultra-wide screens
// A change of camera is a cut, not a dissolve: the next shot is wiped in behind a thin blade of light, so two
// different set-ups never sit on top of each other as a double exposure.
function blade(c, f, drawB) {
  const W = c.canvas.width, H = c.canvas.height, x = W * f;
  c.save();
  c.beginPath(); c.rect(0, 0, x, H); c.clip();
  drawB();
  c.restore();
  const g = c.createLinearGradient(x - W * 0.04, 0, x + W * 0.012, 0);
  g.addColorStop(0, 'rgba(255, 214, 180, 0)'); g.addColorStop(0.75, 'rgba(255, 226, 200, 0.55)'); g.addColorStop(1, 'rgba(255, 226, 200, 0)');
  c.globalAlpha = Math.sin(Math.PI * f); c.fillStyle = g; c.fillRect(x - W * 0.04, 0, W * 0.052, H);
  c.globalAlpha = 1;
}
function drawSeq(c, seq, pos, alpha, draw = fitCover) {
  if (!seq) return false;
  const n = seq.n;
  const p = seq.wrap ? ((pos % n) + n) % n : Math.min(Math.max(pos, 0), n - 1);
  seq.want(p);
  const i = Math.floor(p), f = p - i;
  const a = seq.near(i);
  if (!a) return false;
  draw(c, a, alpha);
  const b = f > 0.002 && seq.near(i + 1);
  if (b && b !== a) {
    if (seq.cuts?.includes(i + 1)) blade(c, f, () => draw(c, b, alpha)); // a new camera set-up
    else draw(c, b, alpha * f); // the same camera: the light moves between neighbouring frames
  }
  c.globalAlpha = 1;
  return true;
}
const sample = (img, x, y) => { // the exact paper tone of a render, so a section around it has no visible edge
  const probe = document.createElement('canvas').getContext('2d');
  probe.drawImage(img, x, y, 16, 16, 0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return `rgb(${r} ${g} ${b})`;
};

// ---------- state ----------
// the light rests where the arch on the wall is in focus (frame 17); the cursor's x moves it in and out of focus
const REST = 17;
const sun = { pos: REST, target: REST };
const bladeAt = (x) => Math.max(0, Math.min(HERO_N - 1, x * (HERO_N - 1)));
const day = { progress: 0, mix: 0 };
const toPos = (s) => ((Math.max(-1, Math.min(1, s)) + 1) / 2) * (HERO_N - 1);

// One owner of the light at a time. A deliberate control (slider, keyboard, a finger on the hero) outranks tilt,
// tilt outranks a passing cursor, and when the owner has been quiet for its hold time the light breathes on its own.
const RANK = { hand: 3, tilt: 2, pointer: 1 };
const HOLD = { hand: 6, tilt: 1.5, pointer: 4 }; // seconds of quiet before a lower source may take over
const owner = { src: null, t: -99 };
function steer(src, pos) {
  const now = performance.now() / 1000;
  const free = !owner.src || now - owner.t > HOLD[owner.src];
  if (!free && RANK[src] < RANK[owner.src]) return;
  owner.src = src; owner.t = now;
  sun.target = owner.at = Math.max(0, Math.min(HERO_N - 1, pos));
}
const idle = () => !owner.src || performance.now() / 1000 - owner.t > HOLD[owner.src]; // own clock: gsap's tick time is a different scale

addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || e.target === meter) return; // the slider steers by itself
  steer('pointer', bladeAt(e.clientX / innerWidth));
});
function onTilt(e) {
  if (e.gamma != null) steer('tilt', toPos(e.gamma / 25));
}
// Tilt is never asked for by surprise: a button turns it on, and the same button turns it off again.
const tiltBtn = document.querySelector('[data-tilt]');
if ('DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches) {
  tiltBtn.hidden = false;
  let on = false;
  tiltBtn.addEventListener('click', async () => {
    if (on) {
      removeEventListener('deviceorientation', onTilt);
      on = false; tiltBtn.setAttribute('aria-pressed', 'false'); tiltBtn.textContent = 'Use tilt';
      return;
    }
    const ask = DeviceOrientationEvent.requestPermission;
    const ok = typeof ask === 'function' ? await ask().then((r) => r === 'granted').catch(() => false) : true;
    if (!ok) { tiltBtn.textContent = 'Tilt refused — drag'; return; }
    addEventListener('deviceorientation', onTilt);
    on = true; tiltBtn.setAttribute('aria-pressed', 'true'); tiltBtn.textContent = 'Tilt on · stop';
  });
}

// the meter under the cue is a real slider: arrows, Home/End and dragging move the light
const meter = document.querySelector('[data-meter]');
const setLight = (pos) => steer('hand', pos);
meter.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
  if (step) { e.preventDefault(); setLight(Math.round(sun.target) + step); }
  else if (e.key === 'Home') { e.preventDefault(); setLight(0); }
  else if (e.key === 'End') { e.preventDefault(); setLight(HERO_N - 1); }
});
const meterAt = (e) => { const r = meter.getBoundingClientRect(); setLight(((e.clientX - r.left) / r.width) * (HERO_N - 1)); };
meter.addEventListener('pointerdown', (e) => { meter.setPointerCapture(e.pointerId); meterAt(e); });
meter.addEventListener('pointermove', (e) => { if (meter.hasPointerCapture(e.pointerId)) meterAt(e); });

// touch: a finger on the first screen moves the light, for phones without motion sensors or when tilt is off
if (matchMedia('(pointer: coarse)').matches) {
  document.querySelector('.hero').addEventListener('touchmove', (e) => {
    if (e.target !== meter) steer('hand', bladeAt(e.touches[0].clientX / innerWidth));
  }, { passive: true });
}

function setClock(minutes, deg) {
  const m = Math.round(minutes), time = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, d = String(Math.round(deg));
  if (clockEl.textContent !== time) clockEl.textContent = time; // touch the DOM only when the shown value changes
  if (degEl.textContent !== d) degEl.textContent = d;
}

function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  lastKey = '';
  turn.resize();
  fin.resize();
  if (kind() !== current) {
    current = kind();
    makeScene(current); // the other orientation's frames; the old ones are closed and dropped
    if (fin.state.kind) fin.load();
  } else sizeScene();
}

// ---------- the flacon: scroll turns it once, dragging adds to it ----------
const turn = (() => {
  const el = document.querySelector('[data-turn]');
  const c = el.getContext('2d');
  // Scroll turns the flacon until the visitor takes it: from the first drag the hand owns it and scrolling
  // no longer moves it (no jump), until the section is left. The hint says who is turning it.
  const state = { scroll: 0, drag: 0, vel: 0, dragging: false, lastX: 0, hand: false, held: 0 };
  const hint = document.querySelector('[data-hint]');
  const take = () => { if (!state.hand) { state.hand = true; state.held = state.scroll; hint.textContent = 'In your hand — scroll on to let go'; } };
  // buttons (and arrow keys on them) turn it an eighth at a time: no dragging needed
  document.querySelectorAll('[data-turn-by]').forEach((btn) => btn.addEventListener('click', () => {
    take(); state.vel = 0;
    gsap.to(state, { drag: Math.round(state.drag) + Number(btn.dataset.turnBy) * (TURN_N / 8), duration: reduced ? 0 : 0.9, ease: 'power2.inOut', overwrite: true });
  }));
  let seq = null, lastKey = '';
  const square = (cc, img, alpha) => {
    cc.globalAlpha = alpha;
    cc.drawImage(img, 0, 0, cc.canvas.width, cc.canvas.height);
  };
  el.addEventListener('pointerdown', (e) => {
    state.dragging = true; state.lastX = e.clientX; el.setPointerCapture(e.pointerId);
    take();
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
      seq?.setWidth(Math.min(el.width, SRC_W.turn));
      lastKey = '';
    },
    draw() {
      if (!seq) return;
      if (!state.dragging) { state.drag += state.vel; state.vel *= 0.92; } // a little inertia
      const pos = (state.hand ? state.held : state.scroll) * TURN_N + state.drag;
      const key = `${pos.toFixed(3)}|${seq.version}`;
      if (key === lastKey) return;
      lastKey = key;
      drawSeq(c, seq, pos, 1, square);
    },
    load() {
      if (seq || reduced) return; // reduced motion keeps the still photograph
      seq = new Seq(frameUrls('turn', 'turn', TURN_N), { keep: 4, wrap: true });
      seq.setWidth(Math.min(el.width, SRC_W.turn));
      seq.load().then(() => seq.at(0)).then((f) => {
        if (!f) return;
        document.documentElement.style.setProperty('--turn-bg', sample(f, 0, 0)); // a corner of the dark studio wall
        el.classList.add('is-live');
      });
    },
    release() {
      seq?.release(); lastKey = '';
      if (state.hand) { state.drag += (state.held - state.scroll) * TURN_N; state.hand = false; hint.textContent = 'Scroll turns it · drag to take it'; }
    },
  };
})();

// ---------- the last light: scroll brings the caustic into focus ----------
const fin = (() => {
  const el = document.querySelector('[data-fin]');
  const c = el.getContext('2d');
  const line = document.querySelector('[data-fin-line]');
  const cover = (cc, img, alpha) => {
    const k = Math.max(cc.canvas.width / img.width, cc.canvas.height / img.height);
    const w = img.width * k, h = img.height * k;
    cc.globalAlpha = alpha;
    cc.drawImage(img, (cc.canvas.width - w) / 2, (cc.canvas.height - h) / 2, w, h);
  };
  const state = { progress: 0, visible: false, kind: null };
  let seq = null, lastKey = '', lineOp = '';
  return {
    state,
    resize() {
      const dpr = Math.min(devicePixelRatio, 2);
      el.width = Math.round(el.clientWidth * dpr);
      el.height = Math.round(el.clientHeight * dpr);
      seq?.setWidth(Math.min(el.width, SRC_W.fin[current]));
      lastKey = '';
    },
    load() {
      if (reduced || state.kind === current) return;
      state.kind = current;
      seq?.dispose();
      const s = seq = new Seq(frameUrls(`finale/${current}`, 'fin', FIN_N), { keep: 3 });
      s.setWidth(Math.min(el.width, SRC_W.fin[current]));
      s.load().then(() => s.at(0)).then((f) => {
        if (!f || s !== seq) return;
        document.documentElement.style.setProperty('--fin-bg', sample(f, 0, f.height - 16)); // a corner of the floor
        el.classList.add('is-live');
      });
    },
    draw() {
      // the word comes into focus over the first 70% of the section, then holds
      const p = Math.min(state.progress / 0.7, 1);
      const op = Math.max(0, (p - 0.85) / 0.15).toFixed(3);
      if (op !== lineOp) { lineOp = op; line.style.opacity = op; }
      if (!seq) return;
      const key = `${p.toFixed(4)}|${seq.version}`;
      if (key === lastKey) return;
      lastKey = key;
      drawSeq(c, seq, (0.12 + 0.88 * p) * (FIN_N - 1), 1, cover); // from just off the glass (the arch already shows) the camera pulls back while the word gathers
    },
    release() { seq?.release(); lastKey = ''; },
  };
})();

// ---------- frame loop ----------
const heroCue = document.querySelector('.hero__cue');
let introDone = reduced;
let flaconVisible = false;
let sceneOn = true;   // false once the flacon section covers the photograph: nothing is drawn, frames are freed
let lastKey = '', lastLine = '';
function tick(t) {
  if (introDone && day.mix < 1 && S.hero) {
    // idle: the light settles exactly on a rendered frame where it was left (the rest point until someone moves it).
    // Resting between two frames would show both arches at once, a double image.
    if (!reduced && idle()) sun.target = Math.round(owner.src ? owner.at : REST);
    // eased, and never more than a third of a rendered frame per screen frame: a flick glides instead of jumping
    sun.pos += Math.max(-0.33, Math.min(0.33, (sun.target - sun.pos) * 0.06));
  }
  // phone: the page covers the lower half in every chapter; desktop: the day's frames sit below the solid bar,
  // so the cap is never cut by it
  lift = current === 'mobile' ? 0 : -day.mix * 64 / innerHeight; // phone chapters show the whole photograph first
  // each chapter plays its own camera's frames; the cut (blade) falls exactly on the chapter change
  const dayPos = reduced ? Math.round(day.progress * 2) : along([[0, 0], [1 / 3, DAY_CUTS[0] - 0.5], [2 / 3, DAY_CUTS[1] - 0.5], [1, DAY_N - 1]], day.progress);
  const key = `${sun.pos.toFixed(3)}|${dayPos.toFixed(3)}|${day.mix.toFixed(3)}|${lift.toFixed(4)}|${S.hero?.version}|${S.day?.version}`;
  if (sceneOn && key !== lastKey) { // redraw only when something on the photograph changed
    lastKey = key;
    const heroDrawn = day.mix < 1 && drawSeq(ctx, S.hero, sun.pos, 1);
    if (!heroDrawn) ctx.clearRect(0, 0, canvas.width, canvas.height); // the still photograph underneath shows through
    // hero -> morning is a cut too: the light opens the morning room across the screen
    if (day.mix >= 1) drawSeq(ctx, S.day, dayPos, 1, dayCover);
    else if (day.mix > 0) blade(ctx, day.mix, () => drawSeq(ctx, S.day, dayPos, 1, dayCover));
    if (day.mix >= 1) S.hero?.release();
  }

  // the clock follows the light: before the day starts the cursor holds the dawn (06:00 to 06:40),
  // then the day's one scale (see HOURS)
  const s = sun.pos / (HERO_N - 1);
  if (day.mix < 1) {
    heroCue.style.setProperty('--sun', s.toFixed(3));
    const v = String(Math.round(s * 100));
    if (meter.getAttribute('aria-valuenow') !== v) meter.setAttribute('aria-valuenow', v);
  }
  if (day.mix < 0.5) setClock(6 * 60 + s * 40, 4 + s * 8); // before the day: dawn, up to the morning's first minutes
  else setClock(along(HOURS, day.progress), along(SUN_DEG, day.progress));
  const read = Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
  const lineKey = `${read.toFixed(3)}|${day.progress.toFixed(3)}`;
  if (lineKey !== lastLine) { lastLine = lineKey; setDayLine(read, day.mix < 0.5 ? 0 : day.progress); }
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

// the day's progress is counted per chapter, so the camera cut, the clock and the label change together,
// at the moment the next chapter's page comes up
gsap.utils.toArray('.day .chapter').forEach((ch, i, all) => ScrollTrigger.create({
  trigger: ch, start: 'top 60%', end: 'bottom 60%',
  onUpdate: (st) => { day.progress = (i + st.progress) / all.length; },
  onLeave: () => { day.progress = (i + 1) / all.length; },
  onLeaveBack: () => { day.progress = i / all.length; },
}));
ScrollTrigger.create({
  trigger: '[data-day]', start: 'top bottom', end: 'top 35%',
  onUpdate: (st) => { day.mix = st.progress; },
});
ScrollTrigger.create({
  trigger: '[data-day]', start: 'top 10%', toggleClass: { targets: '.bar', className: 'is-solid' }, end: 'max',
});
ScrollTrigger.create({
  trigger: '[data-day]', start: 'top 50%', toggleClass: { targets: document.documentElement, className: 'past-hero' }, end: 'max',
});
ScrollTrigger.create({
  trigger: '[data-flacon]', start: 'top 300%', once: true, onEnter: () => turn.load(),
});
ScrollTrigger.create({
  trigger: '[data-finale]', start: 'top 300%', once: true, onEnter: () => fin.load(),
});
ScrollTrigger.create({
  trigger: '[data-finale]', start: 'top bottom', end: 'bottom top',
  onToggle: (st) => { fin.state.visible = st.isActive; if (!st.isActive) fin.release(); },
});
ScrollTrigger.create({ // the flacon section is opaque: once it fills the screen the photograph is not needed
  trigger: '[data-flacon]', start: 'top top',
  onEnter: () => { sceneOn = false; S.hero?.release(); S.day?.release(); },
  onLeaveBack: () => { sceneOn = true; lastKey = ''; },
});
ScrollTrigger.create({
  trigger: '[data-finale]', start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => { fin.state.progress = st.progress; },
});
ScrollTrigger.create({
  trigger: '[data-flacon]', start: 'top bottom', end: 'bottom top',
  onToggle: (st) => { flaconVisible = st.isActive; if (!st.isActive) turn.release(); },
});
ScrollTrigger.create({
  trigger: '[data-flacon]', start: 'top top', end: 'bottom bottom',
  onUpdate: (st) => { turn.state.scroll = st.progress; },
});

// the hero's paper type would sit on the morning's paper photograph: it leaves as the day comes in
gsap.to('.hero', { opacity: 0, ease: 'none', scrollTrigger: { trigger: '[data-day]', start: 'top bottom', end: 'top 55%', scrub: true } });
if (!reduced) {
  // Each hour has its own entrance, taken from what its light does; nothing else on the page moves like it.
  const lines = (el) => new SplitText(el, { type: 'lines', mask: 'lines', linesClass: 'line' }).lines;
  const at = (id) => ({ trigger: `#${id}`, start: 'top 55%' });
  // morning: low sun crosses the page, line by line, left to right
  const m = document.querySelector('#morning');
  gsap.timeline({ scrollTrigger: at('morning') })
    .fromTo(lines(m.querySelectorAll('.page__title, .page__text')), { clipPath: 'inset(-20% 100% -20% 0)' },
      { clipPath: 'inset(-20% 0% -20% 0)', duration: 1.6, stagger: 0.14, ease: 'power2.inOut' })
    .from(m.querySelectorAll('.notes__head, .notes div'), { opacity: 0, duration: 1, stagger: 0.08, ease: 'none' }, 0.9);
  // noon: the label is found through a lens, the light straight above it
  const n = document.querySelector('#noon');
  gsap.timeline({ scrollTrigger: at('noon') })
    .fromTo(n.querySelector('.page__card'), { clipPath: 'circle(0% at 50% 40%)' }, { clipPath: 'circle(80% at 50% 40%)', duration: 1.5, ease: 'expo.inOut', clearProps: 'clipPath' })
    .from(lines(n.querySelector('.page__title')), { yPercent: 110, duration: 1.1, stagger: 0.1, ease: 'expo.out' }, 0.7)
    .from(n.querySelectorAll('.page__text, .notes div'), { opacity: 0, duration: 0.9, stagger: 0.06 }, 0.9);
  // dusk: the type does not move, it comes up out of the shadow as the eye adjusts
  const d = document.querySelector('#dusk');
  gsap.from(d.querySelectorAll('.page__meta, .page__title, .page__text, .notes__head, .notes div'), {
    opacity: 0.04, filter: 'blur(6px)', duration: 2.4, stagger: 0.16, ease: 'sine.out', clearProps: 'filter', scrollTrigger: at('dusk'),
  });
  // the object: museum labels, set down one by one with a hairline drawn first
  gsap.from('.specs li', { opacity: 0, x: -12, duration: 0.8, stagger: 0.12, ease: 'power2.out', scrollTrigger: { trigger: '.specs', start: 'top 80%' } });
  // the macro photographs open like a blind drawn up, and settle from a slight zoom
  gsap.utils.toArray('.detail__frame').forEach((f) => {
    gsap.timeline({ scrollTrigger: { trigger: f, start: 'top 85%' } })
      .from(f, { clipPath: 'inset(100% 0 0 0)', duration: 1.4, ease: 'expo.out' })
      .from(f.querySelector('img'), { scale: 1.18, duration: 2.2, ease: 'expo.out' }, 0);
  });
  slatPages();
  // the object chapter opens through the arch of the flacon's window, then the arch widens into the whole screen
  gsap.fromTo('.flacon__stage', { clipPath: 'inset(16% 31% 0% 31% round 40vw 40vw 0vw 0vw)' }, {
    clipPath: 'inset(0% 0% 0% 0% round 0vw 0vw 0vw 0vw)', ease: 'none',
    scrollTrigger: { trigger: '[data-flacon]', start: 'top bottom', end: 'top top', scrub: true },
  });
  gsap.from('.acquire__still, .facts div, .acquire__row, .acquire__note', {
    y: 40, opacity: 0, duration: 1.3, stagger: 0.1, ease: 'power3.out',
    scrollTrigger: { trigger: '.acquire', start: 'top 70%' },
  });
}

const priceEl = document.querySelector('[data-price]');
const sizeEl = document.querySelector('[data-size-label]');
const buy = document.querySelector('[data-acquire]');
const sizes = document.querySelectorAll('[name="size"]');
sizes.forEach((r) => r.addEventListener('change', () => {
  priceEl.textContent = r.value;
  sizeEl.textContent = r.dataset.label;
  delete buy.dataset.done;
  buy.firstElementChild.textContent = 'Add to bag';
}));
// a demo: the button only says what would have been set aside, and that nothing was
buy.addEventListener('click', () => {
  const r = document.querySelector('[name="size"]:checked');
  buy.dataset.done = '';
  buy.firstElementChild.textContent = `${r.dataset.size}, € ${r.value} · not charged`;
});

// ---------- start ----------
resize();
addEventListener('resize', resize);
// The first screen opens whatever happens to the films: a failed or slow frame never holds the blinds shut.
const heroOk = await (async () => {
  try {
    // the blinds never hold the page: after 1.2 s they open onto the still photograph (the film's middle frame);
    // on a slow link the film keeps loading and takes over the moment it can, without the intro sweep
    const loaded = await Promise.race([makeScene(current), wait(1200).then(() => 0)]);
    if (!S.hero || !loaded) return false;
    const first = S.hero.blobs.findIndex(Boolean);
    return !!(await Promise.race([S.hero.at(first), wait(600)]));
  } catch {
    return false;
  }
})();
const still = document.querySelector('.hero__still img');
const noPhoto = () => document.documentElement.classList.add('no-photo'); // the type is kept readable on a dark ground
if (still.complete && !still.naturalWidth) noPhoto(); else still.addEventListener('error', noPhoto);
gsap.ticker.add(tick);
if (!reduced) {
  initMist({ frame: () => HERO_DIM[current], kind: () => current });
}

const ui = '.hero__cue'; // the bar is never hidden: navigation does not wait for the intro
const opening = shutters.open(reduced);
gsap.set(canvas, { opacity: 1 });
if (reduced || !heroOk) {
  introDone = true;
  if (reduced) gsap.set(ui, { opacity: 1 });
  else opening.fromTo(ui, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.12, ease: 'power2.out' }, 0.8);
} else {
  // Intro: the sun crosses the whole window once, then settles where the cursor is
  sun.pos = 0;
  opening.add(gsap.timeline()
    .to(sun, { pos: HERO_N - 1, duration: 2.6, ease: 'power2.inOut' }, 0.1)
    .to(sun, { pos: () => sun.target, duration: 1.6, ease: 'power3.out', onComplete: () => { introDone = true; } })
    .fromTo(ui, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.12, ease: 'power2.out' }, 1.6), 0.2);
}
