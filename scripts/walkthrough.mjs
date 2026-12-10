// A full pass through the site, recorded as video: node scripts/walkthrough.mjs [url] -> shots/video/{desktop,mobile}.mp4
import { chromium } from 'playwright';
import { execFileSync } from 'child_process';
import { mkdirSync, readdirSync, rmSync } from 'fs';
const url = process.argv[2] || 'http://localhost:4173/';
const out = 'shots/video';
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const b = await chromium.launch();
for (const [name, vp, mobile] of [['desktop', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, recordVideo: { dir: `${out}/${name}`, size: vp } });
  const p = await ctx.newPage();
  await p.goto(url); await p.waitForTimeout(4500);
  if (!mobile) { // the light follows the cursor, then one press on the glass
    for (let i = 0; i <= 40; i++) { await p.mouse.move(vp.width * (0.15 + 0.75 * Math.abs(Math.sin(i / 13))), vp.height * 0.5); await p.waitForTimeout(60); }
    await p.mouse.click(vp.width * 0.68, vp.height * 0.45); await p.waitForTimeout(1800);
  } else {
    await p.touchscreen.tap(vp.width * 0.5, vp.height * 0.42); await p.waitForTimeout(1800);
  }
  const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y < H; y += mobile ? 22 : 30) { await p.mouse.wheel(0, mobile ? 22 : 30); await p.waitForTimeout(16); }
  await p.waitForTimeout(1500);
  await ctx.close();
  const webm = readdirSync(`${out}/${name}`).find((f) => f.endsWith('.webm'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}/${name}/${webm}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', `${out}/${name}.mp4`]);
  console.log(`${out}/${name}.mp4`);
}
await b.close();
