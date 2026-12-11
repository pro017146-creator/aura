// How the signature answers the cursor: per-frame change of the hero picture during a slow sweep, a fast flick
// and a stop. A jump between two rendered frames shows as a spike; easing shows as a smooth hump that settles.
// node scripts/arch.mjs [url]
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(url); await p.waitForTimeout(7000);
await p.evaluate(() => {
  const c = document.querySelector('canvas'); const g = document.createElement('canvas'); g.width = 96; g.height = 48;
  const x = g.getContext('2d', { willReadFrequently: true }); let last = null; window.__d = [];
  const loop = () => { x.drawImage(c, 0, 0, 96, 48); const px = x.getImageData(0, 0, 96, 48).data; if (last) { let s = 0; for (let i = 0; i < px.length; i += 4) s += Math.abs(px[i] - last[i]); window.__d.push(s / (px.length / 4)); } last = px; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
const phase = async (name, fn) => { await p.evaluate(() => { window.__d.length = 0; }); await fn(); const d = await p.evaluate(() => window.__d.slice());
  const max = Math.max(...d), mean = d.reduce((a, v) => a + v, 0) / d.length, settle = d.length - [...d].reverse().findIndex((v) => v > 0.05);
  console.log(`${name}: frames ${d.length}, mean change ${mean.toFixed(2)}, biggest step ${max.toFixed(2)} (${(max / mean).toFixed(1)}× mean), moving for ${(settle / 60).toFixed(1)} s`); };
await p.mouse.move(100, 450);
await p.waitForTimeout(3000);
await phase('slow sweep (3 s)', async () => { for (let i = 0; i <= 180; i++) { await p.mouse.move(100 + 1240 * i / 180, 450); await p.waitForTimeout(16); } await p.waitForTimeout(2500); });
await phase('fast flick (0.15 s)', async () => { for (let i = 0; i <= 9; i++) { await p.mouse.move(1340 - 1240 * i / 9, 450); await p.waitForTimeout(16); } await p.waitForTimeout(3000); });
await phase('stop (cursor still 3 s)', async () => { await p.waitForTimeout(3000); });
await b.close();
