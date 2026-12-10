// Rendered PNG sequences -> WebP in public/. Run: npm run frames
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';

const SETS = [
  ['renders/hero-desktop', 'public/hero/desktop'],
  ['renders/hero-mobile', 'public/hero/mobile'],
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

// ingredient fragments: one sprite strip per ingredient, 12 tumbling frames side by side, with alpha
if (existsSync('renders/ingredients')) {
  mkdirSync('public/notes', { recursive: true });
  for (const name of ['petal', 'peel', 'berry', 'wood', 'amber']) {
    const out = `public/notes/${name}.webp`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `renders/ingredients/${name}_%02d.png`,
      '-vf', 'scale=160:160,tile=12x1', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86', '-pix_fmt', 'yuva420p', out]);
    console.log(out, `${(statSync(out).size / 1e3).toFixed(0)} kB`);
  }
}

// macro details: single stills
if (existsSync('renders/macro')) {
  mkdirSync('public/detail', { recursive: true });
  for (const name of ['cap', 'base']) {
    const out = `public/detail/${name}.webp`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `renders/macro/${name}.png`, '-c:v', 'libwebp', '-quality', '82', out]);
    console.log(out, `${(statSync(out).size / 1e3).toFixed(0)} kB`);
  }
}

// the shop still: the flacon with its box
if (existsSync('renders/shop/shop.png')) {
  mkdirSync('public/shop', { recursive: true });
  const out = 'public/shop/shop.webp';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'renders/shop/shop.png', '-c:v', 'libwebp', '-quality', '82', out]);
  console.log(out, `${(statSync(out).size / 1e3).toFixed(0)} kB`);
}
