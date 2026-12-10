// Portfolio case material: cover, seven screenshots, a 20 s reel. node scripts/case.mjs [url] -> case/
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:4173/';
const out = 'case';
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const at = (p, sel, k = 0.6) => p.evaluate(([s, k]) => { const e = document.querySelector(s); scrollTo(0, e.getBoundingClientRect().top + scrollY - innerHeight * 0.6 + k * e.offsetHeight); }, [sel, k]);

// stills, desktop 1600x1000 and phone 390x844 (2x)
const shots = [['01-hero', null], ['02-morning', '#morning'], ['03-noon', '#noon'], ['04-dusk', '#dusk'], ['05-object', '[data-flacon]', 0.75], ['06-details', '.detail', 0.35], ['07-acquire', '.acquire', 0.3]];
for (const [kind, vp, scale] of [['desktop', { width: 1600, height: 1000 }, 1], ['phone', { width: 390, height: 844 }, 2]]) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: scale, isMobile: kind === 'phone', hasTouch: kind === 'phone' });
  await p.goto(url); if (kind === 'desktop') await p.mouse.move(vp.width * 0.72, vp.height * 0.4); await p.waitForTimeout(6500);
  for (const [name, sel, k] of shots) {
    if (sel) { await at(p, sel, k ?? 0.6); await p.waitForTimeout(2600); }
    await p.screenshot({ path: `${out}/${kind}-${name}.jpg`, quality: 88 });
  }
  await p.close();
}

// the reel: 20 s, 1600x1000. The light is moved into place, then the page is travelled to the shop.
rmSync(`${out}/reel`, { recursive: true, force: true });
const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, recordVideo: { dir: `${out}/reel`, size: { width: 1600, height: 1000 } } });
const p = await ctx.newPage();
await p.goto(url); await p.waitForTimeout(4200);
for (let i = 0; i <= 90; i++) { const t = i / 90; await p.mouse.move(1600 * (0.08 + 0.64 * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)), 450); await p.waitForTimeout(33); }
await p.waitForTimeout(1200);
const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
for (let i = 0; i <= 330; i++) { await p.evaluate((y) => scrollTo(0, y), H * (i / 330)); await p.waitForTimeout(30); }
await p.waitForTimeout(1200);
await ctx.close();
const webm = readdirSync(`${out}/reel`).find((f) => f.endsWith('.webm'));
// drop the blank first moments of the recording; keep 20 s
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '3.2', '-i', `${out}/reel/${webm}`, '-t', '20', '-vf', 'fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${out}/aura-reel.mp4`]);
rmSync(`${out}/reel`, { recursive: true, force: true });

// cover: the desktop hero with the phone hero standing in front of it
execFileSync('python', ['-c', `
from PIL import Image, ImageDraw
d = Image.open('${out}/desktop-01-hero.jpg').convert('RGB').resize((1600, 1000))
m = Image.open('${out}/phone-01-hero.jpg').convert('RGB'); m = m.resize((300, int(m.height * 300 / m.width)))
c = d.copy(); x, y = 1600 - 300 - 90, 1000 - m.height - 60
mask = Image.new('L', m.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, m.width - 1, m.height - 1), 28, fill=255)
sh = Image.new('L', m.size, 0); ImageDraw.Draw(sh).rounded_rectangle((0, 0, m.width - 1, m.height - 1), 28, fill=110)
c.paste((0, 0, 0), (x + 10, y + 14), sh); c.paste(m, (x, y), mask); c.save('${out}/cover.jpg', quality=90)
`]);
console.log('case ready');
await b.close();
