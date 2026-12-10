"""The AURA wordmark: Bodoni Moda outlines, spaced by eye rather than by the font's metrics.
Run: python scripts/wordmark.py  -> prints the <path d> of the word and of the arch symbol (both in cap-height units)."""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import RecordingPen

f = TTFont(sys.argv[1] if len(sys.argv) > 1 else "blender/fonts/BodoniModa-400-normal.ttf")
gs, cmap = f.getGlyphSet(), f.getBestCmap()
CAP = f["OS/2"].sCapHeight
# gaps between letter boxes, in cap heights: diagonals next to a round leave visual air, so the boxes sit closer;
# the R's leg reaches under the last A's diagonal
GAPS = {"AU": 0.07, "UR": 0.13, "RA": 0.025}
word, x, d = "AURA", 0.0, []
for i, ch in enumerate(word):
    g = gs[cmap[ord(ch)]]
    bp = BoundsPen(gs); g.draw(bp); x0, _, x1, _ = bp.bounds
    rec = RecordingPen(); g.draw(rec)
    contours, cur = [], []
    for op in rec.value:
        cur.append(op)
        if op[0] in ("closePath", "endPath"): contours.append(cur); cur = []
    if ch == "A":  # the house's own A: no crossbar, a peak of light like the blade of sun in the hero
        def height(c):
            ys = [pt[1] for _, args in c for pt in args]
            return max(ys) - min(ys) if ys else 0
        contours = [c for c in contours if height(c) > 0.06 * CAP]
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.4f}".rstrip("0").rstrip("."))
    tp = TransformPen(pen, (1 / CAP, 0, 0, -1 / CAP, x - x0 / CAP, 1.0))  # y flipped, baseline at 1
    for c in contours:
        for op, args in c: getattr(tp, op)(*args)
    d.append(pen.getCommands())
    x += (x1 - x0) / CAP
    if i < len(word) - 1: x += GAPS[word[i] + word[i + 1]]
r = lambda v: f"{v:.4f}".rstrip("0").rstrip(".")
print(f'viewBox="0 -0.03 {r(x)} 1.04"')  # the apexes of the A overshoot the cap height
print(" ".join(d))
