// Frame sequences that never hold the whole film decoded.
// The compressed WebP files (40–90 KB each) are kept as Blobs; only the few frames around the current
// position are decoded to ImageBitmaps, at the size they are drawn, and every other bitmap is closed.
// A decoded 1440×900 frame is ~5 MB, so a sequence costs ~20 MB while on screen and nothing when off it.

const TIMEOUT = 15000;

async function fetchBlob(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT);
    try {
      const r = await fetch(url, { signal: ac.signal });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.blob();
    } catch (e) {
      if (attempt) throw e;
    } finally {
      clearTimeout(timer);
    }
  }
}

async function decode(blob, width) {
  try {
    return await createImageBitmap(blob, width ? { resizeWidth: width, resizeQuality: 'high' } : undefined);
  } catch {
    return createImageBitmap(blob); // engines without resize options
  }
}

export class Seq {
  /** urls: one per frame; keep: decoded frames allowed at once; wrap: the sequence loops (turntable) */
  constructor(urls, { keep = 4, wrap = false } = {}) {
    this.urls = urls;
    this.n = urls.length;
    this.keep = keep;
    this.wrap = wrap;
    this.blobs = new Array(this.n);
    this.bmp = new Map();
    this.busy = new Map();
    this.width = 0;        // decode width in device pixels (0 = natural size)
    this.version = 0;      // bumps when a frame becomes drawable, so callers know to redraw
    this.alive = true;
  }

  /** Fetch every file, at most `limit` at a time, nearest-to-`first` first. Resolves with the number loaded; never rejects. */
  async load({ first = 0, limit = 4, onEach } = {}) {
    const order = [...this.urls.keys()].sort((a, b) => Math.abs(a - first) - Math.abs(b - first));
    let done = 0, ok = 0;
    const worker = async () => {
      while (order.length && this.alive) {
        const i = order.shift();
        try {
          this.blobs[i] = await fetchBlob(this.urls[i]);
          ok++;
        } catch { /* a missing frame is skipped: its neighbours stand in */ }
        onEach?.(++done / this.n);
      }
    };
    await Promise.all(Array.from({ length: limit }, worker));
    return ok;
  }

  idx(i) {
    return this.wrap ? ((i % this.n) + this.n) % this.n : Math.min(Math.max(i, 0), this.n - 1);
  }

  /** Decoded frame i, decoding it now if needed. Resolves null if the file is missing. */
  at(i) {
    i = this.idx(i);
    if (this.bmp.has(i)) return Promise.resolve(this.bmp.get(i));
    if (this.busy.has(i)) return this.busy.get(i);
    const blob = this.blobs[i];
    if (!blob) return Promise.resolve(null);
    const width = this.width;
    const p = decode(blob, width).then((b) => {
      this.busy.delete(i);
      if (!this.alive || width !== this.width) { b.close(); return null; } // released or resized meanwhile
      this.bmp.set(i, b);
      this.version++;
      return b;
    }, () => { this.busy.delete(i); return null; });
    this.busy.set(i, p);
    return p;
  }

  /** Ask for the frames around `pos`, close the far ones. */
  want(pos) {
    const i = Math.floor(pos);
    for (const k of [i, i + 1, i - 1, i + 2]) this.at(k);
    if (this.bmp.size <= this.keep) return;
    const dist = (k) => {
      const d = Math.abs(k - this.idx(i));
      return this.wrap ? Math.min(d, this.n - d) : d;
    };
    for (const k of [...this.bmp.keys()].sort((a, b) => dist(b) - dist(a))) {
      if (this.bmp.size <= this.keep) break;
      this.bmp.get(k).close();
      this.bmp.delete(k);
    }
  }

  /** The decoded frame closest to i, or undefined while nothing is decoded yet. */
  near(i) {
    i = this.idx(i);
    if (this.bmp.has(i)) return this.bmp.get(i);
    let best, bd = Infinity;
    for (const [k, b] of this.bmp) {
      const d = Math.abs(k - i);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  /** Decode at a new width (after a resize): the old bitmaps are closed and re-decoded on demand. */
  setWidth(w) {
    if (w === this.width) return;
    this.width = w;
    this.release();
  }

  /** Close every decoded frame; the compressed files stay, so it can draw again later. */
  release() {
    for (const b of this.bmp.values()) b.close();
    this.bmp.clear();
    this.version++;
  }

  /** Throw the sequence away (orientation changed). */
  dispose() {
    this.alive = false;
    this.release();
    this.blobs = [];
  }
}
