// Keyboard pass: every Tab stop is visible, named, and on screen when focused.
import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(process.argv[2] || 'http://localhost:4173/'); await p.waitForTimeout(3000);
const stops = [];
for (let i = 0; i < 20; i++) {
  await p.keyboard.press('Tab'); await p.waitForTimeout(250);
  const s = await p.evaluate(() => {
    const e = document.activeElement; if (!e || e === document.body) return null;
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    const name = (e.getAttribute('aria-label') || e.textContent || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return { tag: e.tagName.toLowerCase(), name, onScreen: r.bottom > 0 && r.top < innerHeight && r.width > 0, ring: cs.outlineStyle !== 'none' || cs.boxShadow !== 'none' };
  });
  if (!s) break; stops.push(s);
  if (s.tag === 'button') { await p.screenshot({ path: 'shots/review/keys-button.png' }); break; }
}
console.table(stops); await b.close();
