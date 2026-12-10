// Stills of the first screen for review: the intro (blade entering), the blade on the glass, and the phone poster.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const out = 'shots/review';
const b = await chromium.launch();
const d = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
await d.goto(url);
await d.waitForFunction(() => !document.querySelector('[data-blinds] i'), null, { timeout: 30000 }).catch(() => {});
for (const [i, ms] of [[1, 700], [2, 700], [3, 900]]) { await d.waitForTimeout(ms); await d.screenshot({ path: `${out}/intro-${i}.png` }); }
await d.mouse.move(1440 * 0.61, 450, { steps: 12 });
await d.waitForTimeout(2500);
await d.screenshot({ path: `${out}/hero-on-glass.png` });
await d.mouse.move(1440 * 0.2, 450, { steps: 12 });
await d.waitForTimeout(2500);
await d.screenshot({ path: `${out}/hero-on-word.png` });
const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
await m.goto(url);
await m.waitForTimeout(7000);
await m.screenshot({ path: `${out}/hero-phone.png` });
await b.close();
