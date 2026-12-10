// Screenshots of the static hero comps (research/hero/comps.html) at 1440x900 and 390x844.
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const page_ = pathToFileURL(resolve("research/hero/comps.html")).href;
const b = await chromium.launch();
for (const c of process.argv.slice(2).length ? process.argv.slice(2) : ["A", "B", "C"])
  for (const [m, w, h, s] of [["desk", 1440, 900, 1], ["mob", 390, 844, 2]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s });
    await p.goto(`${page_}?c=${c}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: `research/hero/comp-${c}-${m}.png` }); await p.close();
  }
await b.close();
