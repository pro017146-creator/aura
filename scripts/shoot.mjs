// Screenshots for review: node scripts/shoot.mjs [url] [outDir] [waitMs]
import { chromium } from 'playwright';
const [url = 'http://localhost:5173/', out = 'shots', wait = '5000'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
for (const [name, vp, mobile] of [['desktop', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const page = await browser.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const errors = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(+wait);
  if (!mobile) { await page.mouse.move(1100, 250); await page.waitForTimeout(2500); }
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, errors.length ? errors.join('\n') : 'no console errors');
  await page.close();
}
await browser.close();
