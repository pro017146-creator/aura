// Self-check for the bounded frame cache: node scripts/frames.test.mjs
import assert from 'node:assert/strict';

let open = 0;
globalThis.fetch = async (url) => (url.includes('missing') ? { ok: false, status: 404 } : { ok: true, blob: async () => ({ url }) });
globalThis.createImageBitmap = async () => { open++; let o = true; return { width: 10, height: 10, close() { if (o) { o = false; open--; } } }; };
const { Seq } = await import('../src/frames.js');

const urls = Array.from({ length: 20 }, (_, i) => (i === 5 ? 'missing' : `f${i}`));
const s = new Seq(urls, { keep: 4 });
assert.equal(await s.load({ limit: 3 }), 19, 'a missing frame is skipped, the rest load');
assert.equal(await s.at(5), null, 'the missing frame has no bitmap');

for (let p = 0; p < 20; p += 0.5) { s.want(p); await new Promise((r) => setTimeout(r)); }
assert.ok(s.bmp.size <= 4, `at most keep frames stay decoded (${s.bmp.size})`);
assert.equal(open, s.bmp.size, 'every evicted bitmap was closed');
assert.ok(s.near(5), 'a neighbour stands in for the missing frame');

s.release();
assert.equal(open, 0, 'release closes everything');
s.want(3); await new Promise((r) => setTimeout(r));
assert.ok(s.bmp.size > 0, 'it can decode again after a release');
s.dispose();
assert.equal(open, 0, 'dispose closes everything');

const w = new Seq(Array.from({ length: 8 }, (_, i) => `w${i}`), { keep: 3, wrap: true });
await w.load();
w.want(7); await new Promise((r) => setTimeout(r));
assert.ok([...w.bmp.keys()].every((k) => [6, 7, 0, 1].includes(k)), 'a looping film keeps the frames across the seam');
console.log('frames.js: all checks passed');
