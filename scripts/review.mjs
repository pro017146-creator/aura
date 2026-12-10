// Review shots with motion on: node scripts/review.mjs [url] [outDir]
// Intro (blinds), a chapter closing over the photo, noon, the flacon with the lamp, the finale, acquire.
import { chromium } from 'playwright';
const [url = 'http://localhost:4173/', out = 'shots/review'] = process.argv.slice(2);
const browser = await chromium.launch();
for (const [name, vp, mobile] of [['d', { width: 1440, height: 900 }, false], ['m', { width: 390, height: 844 }, true]]) {
  const page = await browser.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(url);
  for (const t of [400, 900, 1500]) {
    await page.waitForTimeout(t === 400 ? 400 : t === 900 ? 500 : 600);
    await page.screenshot({ path: `${out}/${name}-intro-${t}.png` });
  }
  await page.waitForTimeout(4000);
  if (!mobile) { await page.mouse.move(1000, 400); await page.mouse.move(1010, 420, { steps: 5 }); await page.waitForTimeout(600); }
  await page.screenshot({ path: `${out}/${name}-hero.png` });
  const at = async (sel, frac, shot) => {
    const y = await page.evaluate(([s, f]) => {
      const el = document.querySelector(s);
      return el.getBoundingClientRect().top + scrollY + f * el.offsetHeight;
    }, [sel, frac]);
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(1800);
    if (!mobile && shot.includes('flacon')) { await page.mouse.move(vp.width * 0.62, vp.height * 0.45, { steps: 8 }); await page.waitForTimeout(900); }
    await page.screenshot({ path: `${out}/${name}-${shot}.png` });
  };
  await at('#morning', -0.35, 'slat');
  await at('#morning', 0.2, 'morning');
  await at('#noon', 0.3, 'noon');
  await at('#dusk', 0.35, 'dusk');
  await at('#flacon', 0.3, 'flacon');
  await at('.detail', 0.3, 'detail');
  await at('[data-finale]', 0.6, 'finale');
  await at('#acquire', 0.0, 'acquire');
  await at('#acquire', 0.45, 'acquire2');
  console.log(name, errors.length ? errors.join('\n') : 'no console errors');
  await page.close();
}
await browser.close();
