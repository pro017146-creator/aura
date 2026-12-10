// Reference study: for each page, a viewport screenshot every screen while scrolling, plus its visible text.
// Output stays in research/refs (gitignored: third-party material, studied locally, never published).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const pages = [
  ['troa-br540', 'https://www.troa.fr/realisations/baccarat-rouge-540'],
  ['ig-dioriviera', 'https://immersive-g.com/projects/dioriviera-1/'],
  ['ig-herrera', 'https://immersive-g.com/projects/Carolina-Herrera/'],
  ['dd-aesop', 'https://dutchdigital.design/cases/aesop'],
  ['helmut-diptyque', 'https://helmutagency.com/project/diptyque-orpheon/'],
  ['nocturne-site', 'https://nocturne-black-two.vercel.app/'],
  ['nocturne-case', 'https://gsdigitalstudio.com/work/nocturne-no-9'],
  ['immersive-g', 'https://immersive-g.com/'],
  ['lusion', 'https://lusion.co/'],
  ['obys', 'https://obys.agency/'],
  ['locomotive', 'https://locomotive.ca/'],
  ['activetheory', 'https://activetheory.net/'],
];
const only = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu'] });
for (const [name, url] of pages) {
  if (only.length && !only.includes(name)) continue;
  const dir = `research/refs/${name}`;
  mkdirSync(dir, { recursive: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await p.waitForTimeout(9000);
    for (let i = 0; i < 8; i++) {
      await p.screenshot({ path: `${dir}/${String(i).padStart(2, '0')}.jpg`, quality: 70 });
      await p.mouse.wheel(0, 900);
      await p.waitForTimeout(2200);
    }
    writeFileSync(`${dir}/text.txt`, (await p.evaluate(() => document.body.innerText)).slice(0, 8000));
    console.log('ok', name);
  } catch (e) {
    console.log('fail', name, e.message.split('\n')[0]);
  }
  await p.close();
}
await b.close();
