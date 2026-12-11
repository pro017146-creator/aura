// Small motion layer on top of the rendered photographs: blinds that open the site,
// type that rises out of a mask, pages that close over the picture like blinds, a day line.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

const SLATS = 16;

// The first screen is covered by paper slats; when the photograph is ready they tilt open like real blinds.
export function blinds() {
  const el = document.querySelector('[data-blinds]');
  const slats = Array.from({ length: SLATS }, () => el.appendChild(document.createElement('i')));
  // half open from the first paint: the first thing seen is the flacon through the blinds, never an empty screen
  gsap.set(slats, { rotateX: -64 });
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

