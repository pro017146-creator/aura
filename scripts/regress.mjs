// What the other checks leave out: 200% zoom, reload in the middle of the page, direct links to a section,
// a fast scroll back to the top. node scripts/regress.mjs [url] [chromium|webkit|firefox]
import * as pw from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/';
const kind = process.argv[3] ?? 'chromium';
const b = await pw[kind].launch();
const results = [];
const page = async (opts = {}) => {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ...opts });
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
  return p;
};
const ok = (name, pass, note = '') => results.push(`${pass ? 'ok  ' : 'FAIL'} ${name}${note ? ' · ' + note : ''}`);
// page content painted: the canvas or the still has non-black pixels at the centre
const lit = (p) => p.evaluate(() => {
  const c = [...document.querySelectorAll('canvas')].find((c) => c.width && getComputedStyle(c).opacity !== '0');
  if (!c) return null;
  const x = c.getContext('2d')?.getImageData(c.width / 2, c.height / 2, 1, 1).data;
  return x ? x[0] + x[1] + x[2] : null;
});

// 200% zoom = the 1440 window seen as 720x450 CSS px at twice the density
{ const p = await page({ viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 });
  await p.goto(url); await p.waitForTimeout(5000);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  let cut = [];
  for (const id of ['morning', 'noon', 'dusk', 'flacon', 'acquire']) {
    await p.evaluate((id) => document.getElementById(id)?.scrollIntoView(), id); await p.waitForTimeout(1500);
    cut = cut.concat(await p.evaluate(() => [...document.querySelectorAll('h1, h2, p, dd, dt, button, a, label')].filter((e) => {
      const r = e.getBoundingClientRect(); return r.width && (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === 'hidden');
    }).map((e) => e.className || e.tagName)));
  }
  await p.screenshot({ path: `shots/aspects/zoom200-${kind}.jpg`, quality: 70 });
  ok('zoom 200%', over <= 0 && !cut.length && !p.errors.length, `h-overflow ${over}px, clipped ${[...new Set(cut)].join(',') || 'none'}, errors ${p.errors.length}`);
  await p.close(); }

// reload in the middle of the page
{ const p = await page();
  await p.goto(url); await p.waitForTimeout(4000);
  await p.evaluate(() => { const e = document.getElementById('dusk'); scrollTo(0, e.getBoundingClientRect().top + scrollY + 100); });
  await p.waitForTimeout(1500); await p.reload(); await p.waitForTimeout(6000);
  const y = await p.evaluate(() => scrollY), sum = await lit(p);
  ok('reload mid-page', !p.errors.length && sum !== 0, `scrollY ${Math.round(y)}, picture ${sum === null ? 'still' : sum ? 'drawn' : 'black'}, errors ${p.errors.length}`);
  await p.close(); }

// direct links
for (const id of ['noon', 'flacon', 'acquire']) {
  const p = await page();
  await p.goto(url + '#' + id); await p.waitForTimeout(6000);
  const top = await p.evaluate((id) => Math.round(document.getElementById(id).getBoundingClientRect().top), id);
  ok(`direct link #${id}`, !p.errors.length && Math.abs(top) < 900, `section top at ${top}px, errors ${p.errors.length}`);
  await p.close();
}

// fast scroll to the bottom and straight back: the hero is drawn again
{ const p = await page();
  await p.goto(url); await p.waitForTimeout(5000);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 400) { await p.mouse.wheel(0, 400); await p.waitForTimeout(10); }
  for (let y = H; y > 0; y -= 600) { await p.mouse.wheel(0, -600); await p.waitForTimeout(10); }
  await p.waitForTimeout(3000);
  const y = await p.evaluate(() => scrollY), sum = await lit(p);
  ok('fast scroll down and back', !p.errors.length && y < 50 && sum !== 0, `back at ${Math.round(y)}px, picture ${sum ? 'drawn' : sum === null ? 'still' : 'black'}, errors ${p.errors.length}`);
  await p.close(); }

console.log(`${kind}:\n` + results.join('\n'));
await b.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
