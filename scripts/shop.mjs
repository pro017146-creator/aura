// The demo shop stays consistent: label, price and button follow the size, again after a second change.
// node scripts/shop.mjs [url]
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(url + '#acquire'); await p.waitForTimeout(3000);
const read = () => p.evaluate(() => [document.querySelector('[data-size-label]').textContent, document.querySelector('[data-price]').textContent, document.querySelector('[data-acquire] span').textContent]);
let bad = 0;
for (const [i, want] of [[1, ['Eau de Parfum · 100 ml', '240']], [2, ['Sample · 2 ml', '8']], [0, ['Eau de Parfum · 50 ml', '165']], [1, ['Eau de Parfum · 100 ml', '240']]]) {
  await p.locator('.sizes label').nth(i).click();
  let r = await read();
  if (r[0] !== want[0] || r[1] !== want[1] || r[2] !== 'Add to bag') { bad++; console.log('after size', r); }
  await p.click('[data-acquire]'); r = await read();
  if (!r[2].includes(want[1]) || !r[2].includes('not charged')) { bad++; console.log('after click', r); }
}
console.log(bad ? `shop: ${bad} mismatches` : 'shop: label, price and button agree through 4 changes');
await b.close(); process.exit(bad ? 1 : 0);
