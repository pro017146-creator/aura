// The notes of each chapter fall through the light: bergamot zest and pink pepper in the morning,
// rose petals at noon, sandalwood and amber at dusk. Each fragment is a 12-frame Cycles tumble (blender/ingredients.py).
import { gsap } from 'gsap';

const SETS = [['peel', 'berry', 'peel'], ['petal'], ['wood', 'amber', 'amber']];
const FRAMES = 12;

export function initNotes(dayState) {
  const cv = document.createElement('canvas');
  cv.className = 'notes-fall';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const c = cv.getContext('2d');
  let dpr = 1, W = 0, H = 0;
  const size = () => {
    dpr = Math.min(devicePixelRatio, 2); W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
  };
  size();
  addEventListener('resize', size);

  const sprites = {};
  const base = import.meta.env.BASE_URL;
  for (const name of new Set(SETS.flat())) {
    fetch(`${base}notes/${name}.webp`).then((r) => r.blob()).then(createImageBitmap).then((b) => { sprites[name] = b; }).catch(() => {});
  }

  const pages = [...document.querySelectorAll('.chapter:not(.chapter--open) .page, .page__card')]; // paper and the dusk type stop them
  const max = W < 760 ? 7 : 13;
  let parts = [], lastY = scrollY, spawnClock = 0;
  const spawn = (set, top) => {
    const depth = 0.45 + Math.random() * 0.85; // far fragments are small and slow
    parts.push({
      name: SETS[set][Math.floor(Math.random() * SETS[set].length)],
      x: Math.random() * W, y: top ? -60 : Math.random() * H * 0.9 - 40,
      vy: (26 + Math.random() * 30) * depth, depth,
      sway: Math.random() * Math.PI * 2, swayAmp: 18 + Math.random() * 30,
      f: Math.random() * FRAMES, spin: (2 + Math.random() * 4) * (Math.random() < 0.5 ? -1 : 1),
      rot: Math.random() * Math.PI * 2,
    });
  };

  let current = -1;
  gsap.ticker.add((_t, dms) => {
    const dt = Math.min(dms / 1000, 0.05);
    const { active, progress } = dayState();
    const set = progress < 0.36 ? 0 : progress < 0.68 ? 1 : 2;
    const wind = gsap.utils.clamp(-14, 14, (scrollY - lastY) * 0.5); // scrolling hurries them, as if the day moved past
    lastY = scrollY;
    if (active) {
      if (set !== current) { current = set; for (let i = 0; i < max / 2; i++) spawn(set, false); }
      spawnClock += dt;
      if (parts.length < max && spawnClock > 0.7) { spawnClock = 0; spawn(set, true); }
    } else current = -1;
    if (!parts.length) { if (cv.style.opacity !== '0') { c.clearRect(0, 0, cv.width, cv.height); cv.style.opacity = '0'; } return; }
    cv.style.opacity = '1';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // they fall only through the photograph: the paper pages are in front of the room, not inside it
    c.save();
    c.beginPath(); c.rect(0, 0, W, H);
    for (const pg of pages) {
      const r = pg.getBoundingClientRect();
      if (r.bottom > 0 && r.top < H) c.rect(r.left, r.top, r.width, r.height);
    }
    c.clip('evenodd');
    parts = parts.filter((p) => p.y < H + 90 && p.y > -240);
    for (const p of parts) {
      p.y += p.vy * dt - wind * p.depth;
      p.sway += dt * 0.9;
      p.f = (p.f + p.spin * dt + FRAMES) % FRAMES;
      const img = sprites[p.name];
      if (!img) continue;
      const s = 120 * p.depth * (W < 760 ? 0.7 : 1);
      const x = p.x + Math.sin(p.sway) * p.swayAmp;
      c.save();
      c.translate(x, p.y);
      c.rotate(p.rot + Math.sin(p.sway * 0.7) * 0.4);
      c.globalAlpha = Math.min(1, 0.55 + p.depth * 0.4);
      // the lens focuses on the flacon: near and far fragments go soft, like the photograph's depth of field
      const blur = Math.abs(p.depth - 0.85) * 7;
      c.filter = blur > 0.8 ? `blur(${blur.toFixed(1)}px)` : 'none';
      c.drawImage(img, Math.floor(p.f) * 160, 0, 160, 160, -s / 2, -s / 2, s, s);
      c.restore();
    }
    c.restore();
  });
}
