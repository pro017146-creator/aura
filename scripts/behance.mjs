// Behance boards: each <section> of case/behance.html becomes one 1920 px wide JPEG in case/behance/.
// Run scripts/case.mjs first (it makes the site screenshots the boards use). node scripts/behance.mjs
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { extname, resolve } from 'node:path';
const root = resolve('.');
const types = { '.html': 'text/html', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
rmSync('case/behance', { recursive: true, force: true }); mkdirSync('case/behance');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
// files served from the project folder under one origin, so the fonts and the wordmark fetch load
await p.route('http://case.local/**', (r) => {
  const f = resolve(root, decodeURIComponent(new URL(r.request().url()).pathname.slice(1)));
  if (!f.startsWith(root)) return r.abort();
  try { r.fulfill({ body: readFileSync(f), contentType: types[extname(f)] ?? 'application/octet-stream' }); } catch { r.fulfill({ status: 404 }); }
});
const missing = []; p.on('response', (r) => r.status() >= 400 && missing.push(r.url()));
await p.goto('http://case.local/case/behance.html');
await p.waitForSelector('body[data-ready]'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
const n = await p.locator('section').count();
for (let i = 0; i < n; i++) await p.locator('section').nth(i).screenshot({ path: `case/behance/${String(i + 1).padStart(2, '0')}.jpg`, quality: 90 });
console.log(`${n} boards`, missing.length ? `missing: ${missing.join(', ')}` : 'all files found');
await b.close();
