// Framing check: hero, the three chapters and the transitions at 16:10, 16:9, 4:3, 21:9 and a phone.
// Run: node scripts/aspects.mjs [url] [outDir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:4173/';
const out = process.argv[3] ?? 'shots/aspects';
mkdirSync(out, { recursive: true });
const sizes = [['16x10', 1440, 900], ['16x9', 1920, 1080], ['4x3', 1024, 768], ['21x9', 2560, 1080], ['phone', 390, 844]];
const b = await chromium.launch();
for (const [n, w, h] of sizes) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: n === 'phone', hasTouch: n === 'phone' });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.mouse.move(w * 0.72, h * 0.5);
  await p.waitForTimeout(5500);
  await p.screenshot({ path: `${out}/${n}-hero.jpg`, quality: 80 });
  for (const id of ['morning', 'noon', 'dusk']) {
    // desktop: the page has settled; phone: the full-screen photograph of the chapter (the page follows below)
    await p.evaluate(([id, phone]) => { const t = document.getElementById(id).getBoundingClientRect().top + scrollY; scrollTo(0, t - innerHeight * 0.6 + 0.6 * document.getElementById(id).offsetHeight); }, [id, n === 'phone']);
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}/${n}-${id}.jpg`, quality: 80 });
    if (n === 'phone') {
      await p.evaluate((id) => { const pg = document.querySelector(`#${id} .page`); scrollTo(0, pg.getBoundingClientRect().top + scrollY - innerHeight * 0.25); }, id);
      await p.waitForTimeout(1800);
      await p.screenshot({ path: `${out}/${n}-${id}-page.jpg`, quality: 80 });
    }
    console.log(n, id, await p.evaluate(() => document.querySelector('[data-time]').textContent));
  }
  console.log(n, errors.length ? errors.join(' | ') : 'no errors');
  await p.close();
}
await b.close();
