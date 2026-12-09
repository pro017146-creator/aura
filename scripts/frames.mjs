// Rendered PNG sequences -> WebP in public/. Run: npm run frames
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';

const SETS = [
  ['renders/desktop', 'public/hero/desktop'],
  ['renders/mobile', 'public/hero/mobile'],
  ['renders/day-desktop', 'public/day/desktop'],
  ['renders/day-mobile', 'public/day/mobile'],
  ['renders/turn', 'public/turn'],
  ['renders/finale-desktop', 'public/finale/desktop'],
  ['renders/finale-mobile', 'public/finale/mobile'],
];

for (const [src, dst] of SETS) {
  if (!existsSync(src)) continue;
  mkdirSync(dst, { recursive: true });
  let total = 0;
  for (const f of readdirSync(src).filter((n) => n.endsWith('.png'))) {
    const out = `${dst}/${f.replace('.png', '.webp')}`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${src}/${f}`, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', out]);
    total += statSync(out).size;
  }
  console.log(dst, `${(total / 1e6).toFixed(1)} MB`);
}
