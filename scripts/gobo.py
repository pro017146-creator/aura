"""The arch of light, drawn as a light pattern for the gobo spot in blender/scene.py (arch_light).
Three looks for iteration 6: 1 clean light with a bright rim, 2 light refracted through the liquid
(wavy edge, vertical caustic filaments), 3 prismatic (colour fringes and a faint ghost of the glass block).
python scripts/gobo.py -> blender/gobo_arch_{1,2,3}.png and _soft (the out-of-focus state)."""
import numpy as np
from PIL import Image, ImageFilter

N = 1024
rng = np.random.default_rng(7)

def smooth_noise(rows, cols, seed):
    r = np.random.default_rng(seed).random((rows, cols)).astype(np.float32)
    return np.asarray(Image.fromarray((r * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC), np.float32) / 255

def arch_mask(dx=None, dy=None):
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    if dx is not None: x, y = x + dx, y + dy
    x0, x1, yb = 262, 762, 940; r = (x1 - x0) / 2; cx, yc = (x0 + x1) / 2, 84 + r
    inside = ((x >= x0) & (x <= x1) & (y >= yc) & (y <= yb)) | (((x - cx) ** 2 + (y - yc) ** 2) <= r * r)
    m = Image.fromarray((inside * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))
    return np.asarray(m, np.float32) / 255

def blur(a, s):
    return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), np.float32) / 255

def rim_of(m, w=9):
    return np.clip(m - blur(m, w), 0, 1) * 2.2  # light piles up at the inner edge, as in a real caustic

def save(rgb, name):
    rgb = np.clip(rgb, 0, 1)
    Image.fromarray((rgb * 255).astype(np.uint8)).save(f"blender/{name}.png")
    soft = Image.fromarray((rgb * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60))
    soft = np.clip(np.asarray(soft, np.float32) / 255 * 1.3, 0, 1)
    Image.fromarray((soft * 255).astype(np.uint8)).save(f"blender/{name}_soft.png")

low = smooth_noise(5, 5, 1)  # broad, uneven brightness: never a flat fill
y = np.mgrid[0:N, 0:N][0].astype(np.float32) / N
pool = 0.75 + 0.35 * y  # light pools towards the foot of the arch

# 1: clean light
m = arch_mask(); body = m * pool * (0.62 + 0.3 * low) + rim_of(m) * 0.55
save(np.dstack([body] * 3), "gobo_arch_1")

# 2: refracted through the liquid: the edge wavers, fine vertical filaments run through the light
wx = (smooth_noise(9, 4, 3) - 0.5) * 16; wy = (smooth_noise(4, 9, 4) - 0.5) * 10
m2 = arch_mask(wx, wy)
fil = 1 - np.abs(smooth_noise(5, 46, 5) * 2 - 1); fil = fil ** 16  # thin bright ridges, long and vertical
fil2 = (1 - np.abs(smooth_noise(3, 24, 6) * 2 - 1)) ** 24
body2 = m2 * pool * (0.5 + 0.28 * low) + m2 * (0.4 * fil + 0.3 * fil2) * (0.6 + 0.6 * y) + rim_of(m2) * 0.5
save(np.dstack([body2] * 3), "gobo_arch_2")

# 3: prismatic: the glass block splits the edge into colour and leaves a faint ghost of itself
def shifted(dx):
    return arch_mask(np.full((N, N), dx, np.float32), np.zeros((N, N), np.float32))
base = m * pool * (0.6 + 0.3 * low)
R = base + rim_of(shifted(-7)) * 0.55; G = base + rim_of(m) * 0.5; B = base + rim_of(shifted(7)) * 0.6
ghost = arch_mask(np.full((N, N), 38, np.float32), np.full((N, N), -22, np.float32)) * 0.12
save(np.dstack([R + ghost, G + ghost, B + ghost * 1.1]), "gobo_arch_3")
print("ok")

# 4 (chosen): refracted light with a calm edge: soft caustic filaments, a bright rim split into colour at the edge
wx4 = (smooth_noise(9, 4, 3) - 0.5) * 5; wy4 = (smooth_noise(4, 9, 4) - 0.5) * 3
m4 = arch_mask(wx4, wy4)
f4 = (1 - np.abs(smooth_noise(4, 30, 8) * 2 - 1)) ** 14
f5 = (1 - np.abs(smooth_noise(6, 14, 9) * 2 - 1)) ** 9
core = m4 * pool * (0.42 + 0.45 * low) + m4 * (0.5 * f4 + 0.3 * f5) * (0.5 + 0.7 * y)
def edge(dx):
    return rim_of(arch_mask(wx4 + dx, wy4), 7)
save(np.dstack([core + edge(-5) * 0.75, core + edge(0) * 0.7, core + edge(5) * 0.8]), "gobo_arch_4")
print("4 ok")

# 5 (chosen): the flacon's own light portrait. Light through the clear glass block leaves a faint rectangle with
# bright caustic lines along its chamfered edges (split into colour); through the liquid, a saturated rose arch.
def rect_mask(x0, y0, x1, y1, soft=1.4):
    yy, xx = np.mgrid[0:N, 0:N]
    r = ((xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)).astype(np.float32)
    return blur(r, soft)
blk = rect_mask(170, 40, 854, 975)
glass = blk * (0.16 + 0.1 * low) * (0.8 + 0.4 * y)
def blk_edge(dx):
    return rim_of(rect_mask(170 + dx, 40, 854 + dx, 975), 5)
ma = arch_mask()
rose = np.array([1.0, 0.5, 0.44], np.float32)
arch_l = ma * pool * (0.62 + 0.38 * low) + rim_of(ma, 8) * 0.45
img = glass[..., None] * np.array([1.0, 0.92, 0.84]) + arch_l[..., None] * rose
img[..., 0] += blk_edge(-4) * 0.55; img[..., 1] += blk_edge(0) * 0.45; img[..., 2] += blk_edge(4) * 0.5
save(img, "gobo_arch_5")
print("5 ok")

# 6 (iteration 7): the same portrait without the block's rectangle, which read as a stand behind the flacon.
# What is left of the glass is a soft spill around the arch; the arch's edge is bent by the thick glass
# (low-frequency wobble, never a pattern), its foot is brighter where the light passes the heavy base,
# and only the rim splits into colour, as real refraction does.
wob = (smooth_noise(4, 3, 11) - 0.5) * 22, (smooth_noise(3, 4, 12) - 0.5) * 14
ma6 = arch_mask(*wob)
side = 0.82 + 0.3 * np.clip(1 - np.mgrid[0:N, 0:N][1] / N * 1.4, 0, 1)  # the sun comes from the left: that side burns a little hotter
foot = 1 + 0.55 * np.clip((y - 0.78) / 0.14, 0, 1) * np.clip((0.93 - y) / 0.03, 0, 1)  # the base's band of light
streak = 1 + 0.05 * (smooth_noise(2, 40, 13) - 0.5)  # faint vertical refraction from the fluted walls
core = ma6 * pool * side * foot * streak * (0.6 + 0.4 * low)
spill = blur(ma6, 70) * 0.13 * (0.7 + 0.6 * low)
img6 = core[..., None] * rose + spill[..., None] * np.array([1.0, 0.8, 0.68])
for c, dx in ((0, -5), (1, 0), (2, 5)):
    img6[..., c] += rim_of(arch_mask(wob[0] + dx, wob[1]), 7) * (0.38, 0.22, 0.26)[c]
save(img6, "gobo_arch_6")
print("6 ok")
