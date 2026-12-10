// Slow network: node scripts/slow.mjs [url] — a phone on a slow 4G link (1.6 Mbit/s down, 150 ms RTT, 4× CPU slowdown).
// Reports when the photograph paints (LCP), when the blinds open, and how long until the day frames have arrived.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.addInitScript(() => {
  window.__lcp = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
});
let dayDone = 0;
const t0 = Date.now();
page.on('response', (r) => { if (/day\/mobile\/day_\d+\.webp/.test(r.url())) dayDone = Date.now() - t0; });
await page.goto(url);
const open = await page.waitForFunction(() => !document.querySelector('[data-blinds] i'), null, { timeout: 90000 }).then(() => Date.now() - t0, () => null);
await page.mouse.wheel(0, 300).catch(() => {});
await page.evaluate(() => window.scrollBy(0, 300));
await page.waitForTimeout(25000);
const lcp = await page.evaluate(() => Math.round(window.__lcp));
console.log(JSON.stringify({ url, lcpMs: lcp, blindsOpenMs: open, lastDayFrameMs: dayDone || null }));
await browser.close();
