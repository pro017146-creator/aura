// "Pshh": pressing the flacon in the hero sprays a cloud of fine mist from the nozzle,
// and the nearby type evaporates for a moment and settles back.
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

// Where things are in the rendered hero frames, as fractions of the frame (measured on the renders)
const SPOTS = {
  desktop: { box: [0.568, 0.07, 0.796, 0.9], nozzle: [0.672, 0.315], dir: Math.PI * 1.04 },
  mobile: { box: [0.3, 0.3, 0.71, 0.72], nozzle: [0.49, 0.415], dir: Math.PI * 1.15 },
};

export function initMist({ frame, kind }) {
  const cv = document.createElement('canvas');
  cv.className = 'mist';
  cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const c = cv.getContext('2d');
  let dpr = 1;
  const size = () => {
    dpr = Math.min(devicePixelRatio, 2);
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
  };
  size();
  addEventListener('resize', size);

  // one soft droplet sprite, reused for every particle
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const s = sprite.getContext('2d');
  const g = s.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,252,247,0.9)');
  g.addColorStop(0.4, 'rgba(255,250,244,0.35)');
  g.addColorStop(1, 'rgba(255,250,244,0)');
  s.fillStyle = g;
  s.fillRect(0, 0, 64, 64);
  // a droplet: clear centre, thin warm rim where it refracts the room — this is what reads on light paper
  const drop = document.createElement('canvas');
  drop.width = drop.height = 32;
  const d = drop.getContext('2d');
  const dg = d.createRadialGradient(16, 16, 0, 16, 16, 16);
  dg.addColorStop(0, 'rgba(255,253,250,0.95)');
  dg.addColorStop(0.55, 'rgba(255,250,244,0.5)');
  dg.addColorStop(0.8, 'rgba(120,100,80,0.45)');
  dg.addColorStop(1, 'rgba(120,100,80,0)');
  d.fillStyle = dg;
  d.fillRect(0, 0, 32, 32);

  const split = new SplitText('.hero__line, .hero__kicker', { type: 'words,chars' });
  let parts = [];
  let running = false;

  // frame fraction -> CSS pixels, matching how the hero frame is drawn (cover, placed at 50% 35% like the still)
  const toScreen = ([fx, fy]) => {
    const f = frame();
    if (!f) return null;
    const k = Math.max(innerWidth / f.width, innerHeight / f.height), w = f.width * k, h = f.height * k;
    return [(innerWidth - w) * 0.5 + fx * w, (innerHeight - h) * 0.35 + fy * h];
  };
  const hit = (x, y) => {
    const [x0, y0, x1, y1] = SPOTS[kind()].box;
    const a = toScreen([x0, y0]), b = toScreen([x1, y1]);
    return a && x >= a[0] && x <= b[0] && y >= a[1] && y <= b[1];
  };

  // the sound of the press: a short breath of filtered noise, made on the spot (no audio file)
  let audio;
  function hiss() {
    audio ??= new AudioContext();
    const a = audio, n = a.sampleRate * 0.7;
    const buf = a.createBuffer(1, n, a.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(); src.buffer = buf;
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 6200; bp.Q.value = 0.7;
    const g = a.createGain(), t = a.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    src.connect(bp).connect(g).connect(a.destination);
    src.start();
  }

  const COOLDOWN = 650, MAX_PARTS = 900, BURST = 420;
  let lastSpray = -Infinity;
  function spray() {
    const now = performance.now();
    if (now - lastSpray < COOLDOWN) return; // a real atomiser cannot fire faster either
    lastSpray = now;
    try { hiss(); } catch { /* no audio: the mist still works */ }
    const spot = SPOTS[kind()];
    const [nx, ny] = toScreen(spot.nozzle);
    const scale = Math.min(1, innerWidth / 1440) * 0.6 + 0.4;
    parts.splice(0, Math.max(0, parts.length + BURST - MAX_PARTS)); // the oldest drops go first
    for (let i = 0; i < BURST; i++) {
      const droplet = i % 3 === 0;
      const a = spot.dir + (Math.random() - 0.5) * (droplet ? 0.7 : 0.45) - Math.random() * 0.1;
      const v = (300 + Math.random() * 1200) * scale;
      parts.push({
        x: nx, y: ny, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, droplet,
        r: droplet ? 0.8 + Math.random() * 2.2 : 3 + Math.random() * 8, grow: droplet ? 0 : 16 + Math.random() * 50,
        life: 0, max: (droplet ? 0.7 : 1.6) + Math.random() * 1.3, delay: Math.random() * 0.14,
      });
    }
    // the type nearest the nozzle goes first, as if the mist reached it
    const chars = split.chars;
    gsap.killTweensOf(chars); // a new press restarts the letters from wherever they are
    chars.forEach((ch) => {
      const r = ch.getBoundingClientRect();
      const d = Math.hypot(r.left - nx, r.top - ny);
      const t = 0.08 + d / 2600;
      gsap.timeline({ delay: t })
        .to(ch, {
          x: -20 - Math.random() * 40, y: -8 - Math.random() * 26, opacity: 0, filter: 'blur(5px)',
          duration: 0.45, ease: 'power2.out',
        })
        .to(ch, { x: 0, y: 0, opacity: 1, filter: 'blur(0px)', duration: 1.1, ease: 'power3.inOut' }, '+=0.35');
    });
    if (!running) { running = true; requestAnimationFrame(step); }
  }

  let last = 0;
  function step(t) {
    const dt = Math.min((t - (last || t)) / 1000, 0.05);
    last = t;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => (p.life += dt) < p.max + p.delay);
    for (const p of parts) {
      if (p.life < p.delay) continue;
      const k = (p.life - p.delay) / p.max;
      const drag = Math.exp(-3.2 * dt);
      p.vx *= drag; p.vy = p.vy * drag + (p.droplet ? 50 : -14) * dt; // droplets fall, the haze rises // the cloud slows down and rises a little
      p.x += p.vx * dt; p.y += p.vy * dt;
      const r = p.r + p.grow * k;
      c.globalAlpha = (p.droplet ? 0.9 : 0.7) * (1 - k) * Math.min(1, k * 8);
      c.drawImage(p.droplet ? drop : sprite, p.x - r, p.y - r, r * 2, r * 2);
    }
    if (parts.length) requestAnimationFrame(step);
    else { running = false; last = 0; c.clearRect(0, 0, innerWidth, innerHeight); }
  }

  const hero = document.querySelector('.hero');
  addEventListener('pointermove', (e) => {
    const on = scrollY < innerHeight * 0.5 && hit(e.clientX, e.clientY);
    hero.style.cursor = on ? 'pointer' : '';
    document.documentElement.toggleAttribute('data-over-glass', on); // the sun cursor reads "Press"
  });
  addEventListener('click', (e) => {
    if (scrollY < innerHeight * 0.5 && hit(e.clientX, e.clientY)) spray();
  });
  return { spray };
}
