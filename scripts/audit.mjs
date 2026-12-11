// Reliability / performance audit. node scripts/audit.mjs <label> [url] [browser=chromium]
// Measures, per run: decoded frame memory (every ImageBitmap the page creates, minus the ones it closes),
// frame times during a fast scroll down and back up, bytes of frames fetched, time until the first screen is usable,
// a forced frame failure, reduced motion, JavaScript off, layout overflow at every test size, keyboard order, spray spam.
import { chromium, firefox, webkit } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const [label = 'run', url = 'http://localhost:4173/', engine = 'chromium'] = process.argv.slice(2);
const out = `shots/audit/${label}`;
mkdirSync(out, { recursive: true });
const browser = await { chromium, firefox, webkit }[engine].launch();
const R = { label, engine, url };

// counts decoded pixels held by ImageBitmaps (RGBA, 4 bytes per pixel)
const probe = () => {
  const st = { now: 0, peak: 0, made: 0, closed: 0 };
  window.__mem = st;
  const make = window.createImageBitmap.bind(window);
  window.createImageBitmap = async (...a) => {
    const b = await make(...a);
    st.now += b.width * b.height * 4; st.made++; st.peak = Math.max(st.peak, st.now);
    const close = b.close.bind(b);
    let open = true;
    b.close = () => { if (open) { open = false; st.now -= b.width * b.height * 4; st.closed++; } close(); };
    return b;
  };
  window.__ft = [];
  let last = 0;
  const loop = (t) => { if (last) window.__ft.push(t - last); last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
};
const MiB = (b) => +(b / 2 ** 20).toFixed(1);
const ready = (page) => page.waitForFunction(() => !document.querySelector('[data-blinds] i') && getComputedStyle(document.querySelector('.bar')).opacity > 0.5, null, { timeout: 30000 }).then(() => true, () => false);

async function session(vp, opts = {}) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'no-preference', ...opts });
  await ctx.addInitScript(probe);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  let webpBytes = 0, webpCount = 0;
  page.on('response', async (r) => {
    if (r.url().endsWith('.webp') && r.ok()) { webpCount++; webpBytes += +(r.headers()['content-length'] || (await r.body().catch(() => '')).length || 0); }
  });
  return { ctx, page, errors, net: () => ({ webpCount, webpMiB: MiB(webpBytes) }) };
}

async function fullScroll(page) {
  await page.evaluate(() => { window.__ft.length = 0; });
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 260) { await page.mouse.wheel(0, 260); await page.waitForTimeout(30); }
  await page.waitForTimeout(1500);
  for (let y = H; y > 0; y -= 260) { await page.mouse.wheel(0, -260); await page.waitForTimeout(30); }
  await page.waitForTimeout(1500);
  return page.evaluate(() => {
    const f = window.__ft.slice().sort((a, b) => a - b);
    const q = (p) => +f[Math.floor(f.length * p)].toFixed(1);
    return { frames: f.length, p50ms: q(0.5), p95ms: q(0.95), over50ms: f.filter((x) => x > 50).length, fps: +(1000 / q(0.5)).toFixed(0) };
  });
}

// 1. desktop and phone: first screen, memory over a full scroll down and up, frame times
for (const [name, vp, mobile] of [['desktop', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const { ctx, page, errors, net } = await session(vp, engine === 'chromium' ? { isMobile: mobile, hasTouch: mobile } : {});
  const t0 = Date.now();
  await page.goto(url);
  const ok = await ready(page);
  const firstScreenMs = Date.now() - t0;
  await page.screenshot({ path: `${out}/${name}-hero.png` });
  await page.mouse.move(vp.width / 2, vp.height / 2);
  const scroll = await fullScroll(page);
  await fullScroll(page); // second pass: scrolling back and forth must not keep growing memory
  const mem = await page.evaluate(() => ({ ...window.__mem, heap: performance.memory?.usedJSHeapSize ?? null }));
  R[name] = { firstScreenOk: ok, firstScreenMs, scroll, decodedNowMiB: MiB(mem.now), decodedPeakMiB: MiB(mem.peak), bitmapsMade: mem.made, bitmapsClosed: mem.closed, jsHeapMiB: mem.heap && MiB(mem.heap), ...net(), errors };
  await ctx.close();
}

// 2. one frame fails to load: the site must still open
{
  const { ctx, page, errors } = await session({ width: 1440, height: 900 });
  await page.route('**/hero/desktop/sun_05.webp', (r) => r.abort());
  await page.goto(url);
  const ok = await ready(page);
  await page.screenshot({ path: `${out}/fail-one-frame.png` });
  R.oneFrameFails = { opens: ok, errors };
  await ctx.close();
}
// 2b. every frame fails
{
  const { ctx, page, errors } = await session({ width: 1440, height: 900 });
  await page.route('**/*.webp', (r) => r.abort());
  await page.goto(url);
  const ok = await ready(page);
  await page.screenshot({ path: `${out}/fail-all-frames.png` });
  R.allFramesFail = { opens: ok, errors };
  await ctx.close();
}

// 3. reduced motion: what is fetched, and does it open
{
  const { ctx, page, errors, net } = await session({ width: 1440, height: 900 }, { reducedMotion: 'reduce' });
  await page.goto(url);
  const ok = await ready(page);
  await fullScroll(page);
  await page.screenshot({ path: `${out}/reduced.png` });
  const mem = await page.evaluate(() => window.__mem);
  R.reducedMotion = { opens: ok, decodedPeakMiB: MiB(mem.peak), ...net(), errors };
  await ctx.close();
}

// 4. JavaScript off
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/no-js.png` });
  R.noJs = await page.evaluate(() => ({
    navVisible: getComputedStyle(document.querySelector('.bar')).opacity > 0.5,
    heroImage: [...document.querySelectorAll('.hero__still img')].some((i) => i.complete && i.naturalWidth > 0),
    acquireReachable: !!document.querySelector('#acquire'),
  }));
  await ctx.close();
}

// 5. layout at every size: horizontal overflow, content cut by sticky panels, hidden content, nav present
R.layout = {};
for (const [w, h] of [[320, 568], [360, 640], [390, 844], [768, 1024], [1440, 900], [1920, 1080], [844, 390], [640, 360]]) {
  const { ctx, page } = await session({ width: w, height: h });
  await page.goto(url);
  await ready(page);
  const res = { hOverflow: 0, cut: [], scrollsInside: [], hiddenText: 0, navLinks: 0 };
  const check = () => page.evaluate(() => {
    const cut = [], inner = [];
    for (const el of document.querySelectorAll('.page, .flacon__stage, .finale__stage')) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const name = `${el.className.split(' ')[0]}#${el.closest('section')?.id || ''}`;
      const over = el.scrollHeight - el.clientHeight > 2;
      // cut: content that does not fit and cannot be reached, or a panel taller than the screen
      const pinned = /sticky|fixed/.test(getComputedStyle(el).position); // a panel in the page's own flow may be taller than the screen
      if ((over && getComputedStyle(el).overflowY !== 'auto') || (pinned && r.height > innerHeight + 2)) cut.push(name);
      else if (over) inner.push(name); // fits only by scrolling inside its panel
    }
    return {
      hOverflow: document.documentElement.scrollWidth - innerWidth,
      cut, inner,
      hiddenText: [...document.querySelectorAll('.page__text, .specs, .notes')].filter((e) => getComputedStyle(e).display === 'none').length,
      navLinks: [...document.querySelectorAll('.bar nav a')].filter((a) => a.getBoundingClientRect().width > 0).length,
    };
  });
  for (const sel of ['#morning', '#noon', '#dusk', '#flacon', '[data-finale]', '#acquire']) {
    await page.evaluate((s) => { const el = document.querySelector(s); window.scrollTo(0, el.getBoundingClientRect().top + scrollY + 0.15 * innerHeight); }, sel); // inside the stuck range
    await page.waitForTimeout(500);
    const c = await check();
    res.hOverflow = Math.max(res.hOverflow, c.hOverflow);
    res.cut.push(...c.cut);
    res.scrollsInside.push(...c.inner);
    res.hiddenText = c.hiddenText; res.navLinks = c.navLinks;
  }
  res.cut = [...new Set(res.cut)];
  res.scrollsInside = [...new Set(res.scrollsInside)];
  if (w < 800) await page.screenshot({ path: `${out}/layout-${w}x${h}.png` });
  R.layout[`${w}x${h}`] = res;
  await ctx.close();
}

// 6. orientation change while frames are still loading
{
  const { ctx, page, errors } = await session({ width: 390, height: 844 }, { hasTouch: true });
  await page.goto(url);
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 390, height: 844 });
  const ok = await ready(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/rotate.png` });
  const mem = await page.evaluate(() => window.__mem);
  R.rotateWhileLoading = { opens: ok, decodedNowMiB: MiB(mem.now), errors };
  await ctx.close();
}

// 7. keyboard: tab order reaches the product and every stop is visible
{
  const { ctx, page } = await session({ width: 1440, height: 900 });
  await page.goto(url);
  await ready(page);
  const stops = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    const s = await page.evaluate(() => {
      const a = document.activeElement;
      if (a === document.body) return null; // focus left the page for the browser's own controls
      return { text: (a.closest('label')?.textContent || a.textContent || a.getAttribute('aria-label') || a.tagName).replace(/\s+/g, ' ').trim().slice(0, 28), outline: getComputedStyle(a).outlineStyle !== 'none' };
    });
    if (s) stops.push(s); else break;
  }
  R.keyboard = { stops, reachesAcquire: stops.some((s) => /acquire|add/i.test(s.text)), allVisible: stops.every((s) => s.outline) };
  await ctx.close();
}

// 8. spray spam: 25 presses in two seconds
if (engine === 'chromium') {
  const { ctx, page, errors } = await session({ width: 1440, height: 900 });
  await page.goto(url);
  await ready(page);
  await page.evaluate(() => { window.__ft.length = 0; });
  for (let i = 0; i < 25; i++) { await page.mouse.click(1000, 420); await page.waitForTimeout(80); }
  await page.waitForTimeout(3000);
  R.spraySpam = await page.evaluate(() => {
    const f = window.__ft.slice().sort((a, b) => a - b);
    return { p95ms: +f[Math.floor(f.length * 0.95)].toFixed(1), over50ms: f.filter((x) => x > 50).length };
  });
  R.spraySpam.errors = errors;
  await ctx.close();
}

await browser.close();
writeFileSync(`${out}/result.json`, JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
