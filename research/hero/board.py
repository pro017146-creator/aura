# One board per concept: desktop comp + phone comp, plus a three-up overview. Our own renders only.
from PIL import Image, ImageDraw, ImageFont
H = 900; f = ImageFont.truetype("arial.ttf", 22)
names = {"A": "A  Cinematic luxury", "B": "B  Editorial fashion", "C": "C  Prism (abstract sculpture)"}
rows = []
for c, title in names.items():
    d = Image.open(f"research/hero/comp-{c}-desk.png").convert("RGB")
    m = Image.open(f"research/hero/comp-{c}-mob.png").convert("RGB").resize((round(390 * H / 844), H))
    im = Image.new("RGB", (d.width + m.width + 24, H + 48), "#151311")
    im.paste(d, (0, 48)); im.paste(m, (d.width + 24, 48))
    ImageDraw.Draw(im).text((10, 12), title, fill="#EFE8DE", font=f)
    im.save(f"research/concepts/hero2-{c}.jpg", quality=86); rows.append(im)
W = rows[0].width; board = Image.new("RGB", (W, sum(r.height for r in rows) + 40), "#151311")
y = 0
for r in rows:
    board.paste(r, (0, y)); y += r.height + 20
board.resize((W // 2, board.height // 2)).save("research/concepts/hero2-board.jpg", quality=86)
