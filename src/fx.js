// Small motion layer on top of the rendered photographs: blinds that open the site, the sun as a cursor,
// type that rises out of a mask, pages that close over the picture like blinds, a day line, a magnetic button.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

const SLATS = 16;

// The first screen is covered by paper slats; when the photograph is ready they tilt open like real blinds.
export function blinds() {
  const el = document.querySelector('[data-blinds]');
  const slats = Array.from({ length: SLATS }, () => el.appendChild(document.createElement('i')));
  return {
    open(reduced) {
      if (reduced) { el.remove(); return gsap.timeline(); }
      return gsap.timeline({ onComplete: () => el.remove() })
        .to(el.querySelector('.blinds__count'), { opacity: 0, duration: 0.4 }, 0)
        .to(slats, { rotateX: -88, duration: 1.5, ease: 'power3.inOut', stagger: { each: 0.045, from: 'start' } }, 0.1)
        .to(slats, { opacity: 0, duration: 0.5, stagger: 0.03 }, 1.1);
    },
  };
}

// A small sun follows the pointer; it says what a press or a drag will do.
export function sunCursor() {
  if (!matchMedia('(pointer: fine)').matches) return;
  document.documentElement.classList.add('has-cursor');
  const el = document.createElement('div');
  el.className = 'cursor';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="cursor__ring"></span><span class="cursor__label"></span>';
  document.body.append(el);
  const label = el.querySelector('.cursor__label');
  const x = gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3.out' });
  const y = gsap.quickTo(el, 'y', { duration: 0.35, ease: 'power3.out' });
  let px = -100, py = -100;
  const read = () => {
    const t = document.elementFromPoint(px, py)?.closest('[data-cursor], a, button');
    const word = document.documentElement.hasAttribute('data-over-glass') ? 'Press' : t?.dataset.cursor || '';
    el.dataset.mode = word ? 'label' : t ? 'link' : '';
    if (label.textContent !== word) label.textContent = word;
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    px = e.clientX; py = e.clientY;
    x(px); y(py);
    read();
  });
  addEventListener('scroll', () => { // the page moves under a still pointer
    document.documentElement.removeAttribute('data-over-glass');
    read();
  }, { passive: true });
  document.addEventListener('pointerleave', () => { el.dataset.mode = 'gone'; });
  addEventListener('pointerdown', () => gsap.fromTo(el.querySelector('.cursor__ring'), { scale: 0.7 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)' }));
}

// Headlines rise line by line out of a mask.
export function riseTitles(selector) {
  gsap.utils.toArray(selector).forEach((h) => {
    const split = new SplitText(h, { type: 'lines', mask: 'lines', linesClass: 'line' });
    gsap.from(split.lines, {
      yPercent: 110, duration: 1.3, stagger: 0.12, ease: 'expo.out',
      scrollTrigger: { trigger: h, start: 'top 85%' },
    });
  });
}

// Each chapter's paper closes over the photograph like blinds turning shut.
export function slatPages() {
  gsap.utils.toArray('.chapter').forEach((ch) => {
    const page = ch.querySelector('.page');
    gsap.fromTo(page, { '--slat': 0 }, {
      '--slat': 1, ease: 'none',
      scrollTrigger: {
        // phones: the page itself rises after the full-screen photograph, so the slats close as it comes up
        ...(matchMedia('(max-width: 760px)').matches ? { trigger: page, start: 'top bottom', end: 'top 72%' } : { trigger: ch, start: 'top bottom', end: 'top 25%' }), scrub: true,
        onLeave: () => page.classList.add('is-shut'), onEnterBack: () => page.classList.remove('is-shut'),
      },
    });
  });
}

// A hairline under the bar fills as the page is read; its colour follows the hour, cool morning to orange dusk.
export function dayLine() {
  const el = document.querySelector('[data-dayline]');
  const morning = gsap.utils.interpolate('#8c9aa3', '#c9b08a');
  const evening = gsap.utils.interpolate('#c9b08a', '#e0783a');
  return (scroll, dayProgress) => {
    el.style.transform = `scaleX(${scroll})`;
    el.style.background = dayProgress < 0.5 ? morning(dayProgress * 2) : evening(dayProgress * 2 - 1);
  };
}

// The cursor lights the flacon close-up like a hand-held lamp.
export function lampOver(section) {
  const glow = section.querySelector('.flacon__glow');
  if (!glow || !matchMedia('(pointer: fine)').matches) return;
  const mx = gsap.quickTo(glow, '--mx', { duration: 0.8, ease: 'power3.out' });
  const my = gsap.quickTo(glow, '--my', { duration: 0.8, ease: 'power3.out' });
  section.addEventListener('pointermove', (e) => {
    const r = glow.getBoundingClientRect();
    mx(((e.clientX - r.left) / r.width) * 100);
    my(((e.clientY - r.top) / r.height) * 100);
  });
  section.addEventListener('pointerenter', () => gsap.to(glow, { opacity: 1, duration: 0.6 }));
  section.addEventListener('pointerleave', () => gsap.to(glow, { opacity: 0, duration: 0.8 }));
}

// The button leans towards the pointer.
export function magnetic(el, pull = 0.35) {
  if (!matchMedia('(pointer: fine)').matches) return;
  const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
  const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
  const zone = el.parentElement;
  zone.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    x((e.clientX - (r.left + r.width / 2)) * pull);
    y((e.clientY - (r.top + r.height / 2)) * pull);
  });
  zone.addEventListener('pointerleave', () => { x(0); y(0); });
}
