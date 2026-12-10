// The same scroll at full speed and with the CPU slowed 4x: frame times and a recording of the slow pass.
// node scripts/throttle.mjs [url] -> shots/video/desktop-cpu4x.mp4
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:4173/';
const b = await chromium.launch();
for (const rate of (process.argv[3] ? [Number(process.argv[3])] : [1, 4])) {
  const dir = `shots/video/cpu${rate}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: rate > 1 ? { dir, size: { width: 1440, height: 900 } } : undefined });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await p.goto(url); await p.waitForTimeout(6000);
  await p.evaluate(() => { window.__f = []; let last = performance.now(); const loop = (t) => { window.__f.push(t - last); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
  const H = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y < H; y += 60) { await p.mouse.wheel(0, 60); await p.waitForTimeout(16); }      // fast down
  for (let y = H; y > H * 0.4; y -= 120) { await p.mouse.wheel(0, -120); await p.waitForTimeout(16); } // fast back up
  await p.waitForTimeout(800);
  const f = (await p.evaluate(() => window.__f)).slice(5).sort((a, b) => a - b);
  const q = (x) => f[Math.floor(f.length * x)].toFixed(1);
  console.log(`cpu ${rate}x: frames ${f.length}, p50 ${q(0.5)} ms, p95 ${q(0.95)} ms, over 50 ms: ${f.filter((x) => x > 50).length}`);
  await ctx.close();
  if (rate > 1) {
    const webm = readdirSync(dir).find((n) => n.endsWith('.webm'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/${webm}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', `shots/video/desktop-cpu${rate}x.mp4`]);
  }
  rmSync(dir, { recursive: true, force: true });
}
await b.close();
