// Judge hero compositions with the real interface: every hero frame request is answered with one test render.
// node scripts/comps.mjs <name=png>... -> research/hero/ui-<name>.jpg (1440x900)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const b = await chromium.launch();
for (const arg of process.argv.slice(2)) {
  const [name, file] = arg.split('=');
  const body = readFileSync(file);
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.route('**/hero/desktop/sun_*.webp', (r) => r.fulfill({ body, contentType: 'image/png' }));
  await p.goto('http://localhost:4173/'); await p.mouse.move(1000, 450); await p.waitForTimeout(6000);
  await p.screenshot({ path: `research/hero/ui-${name}.jpg`, quality: 85 });
  await p.close();
}
await b.close();
