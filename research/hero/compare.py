# Side-by-side: AURA comp | reference hero frame, labelled. Local only (third-party images).
import sys
from PIL import Image, ImageDraw, ImageFont
a, r, out, la, lr = sys.argv[1:6]
A, R = Image.open(a).convert("RGB"), Image.open(r).convert("RGB")
h = 720
A = A.resize((round(A.width * h / A.height), h)); R = R.resize((round(R.width * h / R.height), h))
W = A.width + R.width + 24
im = Image.new("RGB", (W, h + 44), "#111")
im.paste(A, (0, 44)); im.paste(R, (A.width + 24, 44))
d = ImageDraw.Draw(im); f = ImageFont.truetype("arial.ttf", 20)
d.text((8, 12), la, fill="#eee", font=f); d.text((A.width + 32, 12), lr, fill="#eee", font=f)
im.save(out, quality=88)
