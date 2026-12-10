// Phone hero at five sizes: overlaps between the type, the controls and the bar; smallest text.
// node scripts/mobile.mjs [url] -> shots/aspects/mob-*.jpg
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/';
const b = await chromium.launch();
for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932], [844, 390]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await p.goto(url); await p.waitForTimeout(5500);
  const r = await p.evaluate(() => {
    const q = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] : null; };
    const els = { title: q('.hero__title'), kicker: q('.hero__kicker'), cue: q('.hero__cue'), line: q('.hero__line'), buy: q('.hero__buy'), bar: q('.bar') };
    const hits = []; const n = Object.keys(els);
    for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) {
      const a = els[n[i]], c = els[n[j]];
      if (a && c && a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3]) hits.push(`${n[i]}×${n[j]}`);
    }
    const cueLines = Math.round(document.querySelector('[data-cue]').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('[data-cue]')).lineHeight || 16));
    return { hits, cueLines };
  });
  await p.screenshot({ path: `shots/aspects/mob-${w}x${h}.jpg`, quality: 80 });
  console.log(`${w}x${h} overlaps: ${r.hits.join(', ') || 'none'} · cue lines ${r.cueLines}`);
  await p.close();
}
await b.close();
