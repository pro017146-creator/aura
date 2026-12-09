// renders/<kind>/sun_XX.png -> public/hero/<kind>/sun_XX.webp (ffmpeg). Run: npm run frames
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync } from 'node:fs';

for (const kind of ['desktop', 'mobile']) {
  const src = `renders/${kind}`, dst = `public/hero/${kind}`;
  mkdirSync(dst, { recursive: true });
  let total = 0;
  for (const f of readdirSync(src).filter((n) => n.endsWith('.png'))) {
    const out = `${dst}/${f.replace('.png', '.webp')}`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${src}/${f}`, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', out]);
    total += statSync(out).size;
  }
  console.log(kind, `${(total / 1e6).toFixed(1)} MB`);
}
