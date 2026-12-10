// Hero and shop at the in-between desktop sizes: does the line, the price and Reserve ever collide?
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const b = await chromium.launch();
for (const [w, h] of [[1024, 768], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(url); await p.mouse.move(w * 0.5, h * 0.5); await p.waitForTimeout(3500);
  const hit = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const boxes = ['.hero__line', '.hero__buy', '.hero__title', '.hero__kicker', '.hero__cue'].map((s) => [s, r(s)]);
    const out = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [a, A] = boxes[i], [c, C] = boxes[j];
      if (A.width && C.width && A.left < C.right && C.left < A.right && A.top < C.bottom && C.top < A.bottom) out.push(`${a} x ${c}`);
    }
    return out;
  });
  await p.screenshot({ path: `shots/review/size-${w}x${h}.png` });
  console.log(`${w}x${h}`, hit.length ? hit : 'no overlaps');
  await p.close();
}
await b.close();
