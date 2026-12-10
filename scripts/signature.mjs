// The signature interaction on its own: the cursor (desktop) and a finger (phone) bring the arch of light into focus.
// node scripts/signature.mjs [url] -> shots/signature/{desktop,mobile}.mp4
import { chromium } from 'playwright';
import { execFileSync } from 'child_process';
import { mkdirSync, readdirSync, rmSync } from 'fs';
const url = process.argv[2] || 'http://localhost:4173/';
const out = 'shots/signature';
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const b = await chromium.launch();
for (const [name, vp, mobile] of [['desktop', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, recordVideo: { dir: `${out}/${name}`, size: vp } });
  const p = await ctx.newPage();
  await p.goto(url); await p.waitForTimeout(5000);
  const xs = [0.05, 0.95, 0.3, 0.72]; // out of focus, through, back, and into focus
  let x = 0.72;
  for (const to of xs) {
    for (let i = 1; i <= 50; i++) {
      const v = x + (to - x) * (i / 50);
      if (mobile) await p.dispatchEvent('.hero', 'touchmove', { touches: [{ identifier: 1, clientX: vp.width * v, clientY: vp.height * 0.5 }] });
      else await p.mouse.move(vp.width * v, vp.height * 0.5);
      await p.waitForTimeout(40);
    }
    x = to; await p.waitForTimeout(700);
  }
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${name}-focus.jpg`, quality: 85 });
  await ctx.close();
  const webm = readdirSync(`${out}/${name}`).find((f) => f.endsWith('.webm'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}/${name}/${webm}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', `${out}/${name}.mp4`]);
  console.log(`${out}/${name}.mp4`);
}
await b.close();
