# AURA: photoreal still-life in Cycles. Real-world scale (metres).
# Run: blender --background --python blender/scene.py -- --sun 0.0 --out shots/render.png [--samples 256] [--res 1600 1000] [--save]
import bpy, bmesh, math, os, sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default, n=1, cast=float):
    if name not in argv:
        return default
    i = argv.index(name)
    v = [cast(x) for x in argv[i + 1:i + 1 + n]]
    return v[0] if n == 1 else v
SUN = arg("--sun", 0.0)
OUT = os.path.abspath(arg("--out", os.path.join(ROOT, "..", "shots", "render.png"), cast=str))
SAMPLES = int(arg("--samples", 256))
PORTRAIT = "--portrait" in argv
RES = arg("--res", [1000, 1800] if PORTRAIT else [1600, 1000], 2, int)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)

# ---------------------------------------------------------------- materials
def principled(name, **kw):
    m = bpy.data.materials.new(name)
    n = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        n.inputs[k].default_value = v
    return m, n

def add_absorption(m, color, density):
    nt = m.node_tree
    a = nt.nodes.new("ShaderNodeVolumeAbsorption")
    a.inputs["Color"].default_value = color
    a.inputs["Density"].default_value = density
    nt.links.new(a.outputs[0], nt.nodes["Material Output"].inputs["Volume"])

glass, _ = principled("Glass", **{"Base Color": (1, 1, 1, 1), "Transmission Weight": 1.0, "Roughness": 0.0, "IOR": 1.52})
add_absorption(glass, (0.9, 0.96, 0.93, 1), 6.0)  # faint green in thick glass, like real flint

frost, _ = principled("Frosted", **{"Base Color": (1, 1, 1, 1), "Transmission Weight": 1.0, "Roughness": 0.45, "IOR": 1.52})

liquid, _ = principled("Liquid", **{"Base Color": (1, 1, 1, 1), "Transmission Weight": 1.0, "Roughness": 0.0, "IOR": 1.36})
add_absorption(liquid, (0.98, 0.5, 0.34, 1), 26.0)  # rose-amber

tube, _ = principled("Tube", **{"Base Color": (1, 1, 1, 1), "Transmission Weight": 1.0, "Roughness": 0.0, "IOR": 1.37})  # ~ the liquid: the block's lens no longer draws it as a seam

metal, mn = principled("BrushedMetal", **{"Base Color": srgb("#D8C3A0"), "Metallic": 1.0, "Roughness": 0.16, "Anisotropic": 0.7})
# fine lathe marks
nt = metal.node_tree
wave = nt.nodes.new("ShaderNodeTexNoise")
wave.inputs["Scale"].default_value = 2500.0
wave.inputs["Detail"].default_value = 2.0
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.05
bump.inputs["Distance"].default_value = 0.0002
mapping = nt.nodes.new("ShaderNodeMapping")
mapping.inputs["Scale"].default_value = (1.0, 1.0, 60.0)
coord = nt.nodes.new("ShaderNodeTexCoord")
nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
nt.links.new(mapping.outputs[0], wave.inputs["Vector"])
nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs[0], mn.inputs["Normal"])

dark_metal, _ = principled("DarkMetal", **{"Base Color": srgb("#3A3631"), "Metallic": 1.0, "Roughness": 0.35})

paper, pn = principled("Paper", **{"Base Color": srgb("#EFE8DE"), "Roughness": 0.92, "Subsurface Weight": 0.05, "Subsurface Radius": (0.002, 0.0015, 0.001)})
nt = paper.node_tree
fib = nt.nodes.new("ShaderNodeTexNoise")
fib.inputs["Scale"].default_value = 900.0
fib.inputs["Detail"].default_value = 8.0
fib.inputs["Roughness"].default_value = 0.7
pb = nt.nodes.new("ShaderNodeBump")
pb.inputs["Strength"].default_value = 0.08
pb.inputs["Distance"].default_value = 0.0002
pc = nt.nodes.new("ShaderNodeTexCoord")
nt.links.new(pc.outputs["Object"], fib.inputs["Vector"])
nt.links.new(fib.outputs["Fac"], pb.inputs["Height"])
nt.links.new(pb.outputs[0], pn.inputs["Normal"])

ink, _ = principled("Ink", **{"Base Color": srgb("#1C1A17"), "Roughness": 0.85})

# ---------------------------------------------------------------- geometry helpers
def rounded_box(name, w, d, h, z0, r_side, r_cap, seg=16):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= w; v.co.y *= d; v.co.z = v.co.z * h + z0 + h / 2
    vert_edges = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) > 0.99]
    bmesh.ops.bevel(bm, geom=vert_edges, offset=r_side, segments=seg, profile=0.5, affect="EDGES")
    if r_cap > 0:
        cap_edges = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) < 0.01]
        bmesh.ops.bevel(bm, geom=cap_edges, offset=r_cap, segments=6, profile=0.5, affect="EDGES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o

def cylinder(name, r, h, z0, verts=128, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=h)
    for v in bm.verts:
        v.co.z += z0 + h / 2
    if bevel > 0:
        rim = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).normalized().z) < 0.01]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=4, profile=0.5, affect="EDGES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    return o

def boolean(target, cutter, op="DIFFERENCE"):
    m = target.modifiers.new("bool", "BOOLEAN")
    m.operation, m.object, m.solver = op, cutter, "EXACT"
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter)

def smooth_by_angle(o, deg=35):
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))
    o.select_set(False)

def give(o, mat):
    o.data.materials.clear()
    o.data.materials.append(mat)

# ---------------------------------------------------------------- the flacon (50 ml)
# Signature shape: a heavy chamfered glass block holding an arched "window" of liquid (the brand's window of light).
W, D, H = 0.090, 0.046, 0.112
BASE, TOPW = 0.022, 0.010
CW, CD = 0.076, 0.035                 # cavity: thick 7 mm side walls, 5.5 mm front/back
AR = CW / 2                           # arch radius
AZ = H - TOPW - AR                    # arch centre height
BX = 0.0 if PORTRAIT else 0.075  # desktop: bottle sits right of centre

def ycyl(name, r, depth, zc, verts=128):
    """Cylinder whose axis runs front-to-back (Y)."""
    o = cylinder(name, r, depth, -depth / 2, verts=verts)
    for v in o.data.vertices:
        x, y, z = v.co
        v.co = (x, z, y + zc)
    return o

def soften(o, width, seg=4, angle=30):
    m = o.modifiers.new("bev", "BEVEL")
    m.width, m.segments, m.limit_method, m.angle_limit = width, seg, "ANGLE", math.radians(angle)
    m.harden_normals = False
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)

def arch(name, cw, cd, z0, zc, r, seg=96):
    """Arched window prism: straight sides from z0 to zc, a semicircle on top, extruded cd deep along Y."""
    pts = [(-cw / 2, z0), (cw / 2, z0)]
    pts += [(r * math.cos(math.pi * i / seg), zc + r * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    bm = bmesh.new()
    front = bm.faces.new([bm.verts.new((x, -cd / 2, z)) for x, z in pts])
    ext = bmesh.ops.extrude_face_region(bm, geom=[front])
    for v in ext["geom"]:
        if isinstance(v, bmesh.types.BMVert):
            v.co.y += cd
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o

body = rounded_box("Glass", W, D, H, 0.0, 0.010, 0.0, seg=1)   # chamfered vertical edges
soften(body, 0.0016, seg=5)
neck = cylinder("neck", 0.0092, 0.009, H - 0.001, bevel=0.0008)
boolean(body, neck, "UNION")
cav = arch("cav", CW, CD, BASE, AZ, AR)
soften(cav, 0.0055, seg=6, angle=40)
bore = cylinder("bore", 0.0052, 0.03, H - TOPW - 0.004)
boolean(cav, bore, "UNION")
boolean(body, cav, "DIFFERENCE")
give(body, glass)
smooth_by_angle(body)

# liquid fills the arch to just above its spring line, a hair inside the glass
FILL = AZ + AR * 0.55
liq = arch("Liquid", CW - 0.0006, CD - 0.0006, BASE + 0.0003, AZ, AR - 0.0003)
soften(liq, 0.0052, seg=6, angle=40)
lid = rounded_box("lid", 0.2, 0.2, 0.2, FILL, 0.0001, 0.0, seg=1)
boolean(liq, lid, "DIFFERENCE")
smooth_by_angle(liq)
give(liq, liquid)

dip = cylinder("DipTube", 0.00045, H - BASE - 0.006, BASE + 0.002, verts=24)
give(dip, tube)

collar = cylinder("Collar", 0.0118, 0.0085, H + 0.004, bevel=0.0009)
give(collar, metal)
for i in range(24):  # crimp ridges
    a = i / 24 * math.tau
    rib = cylinder(f"rib{i}", 0.0007, 0.006, H + 0.005, verts=8)
    rib.location = (math.cos(a) * 0.0118, math.sin(a) * 0.0118, 0)
    boolean(collar, rib, "UNION")
smooth_by_angle(collar)
actuator = cylinder("Actuator", 0.0078, 0.010, H + 0.0125, bevel=0.0012)
give(actuator, dark_metal)
cap = cylinder("Cap", 0.0182, 0.044, H + 0.0115, verts=192, bevel=0.0016)
for i in range(36):  # vertical flutes catch the light like a column
    a = i / 36 * math.tau
    fl = cylinder(f"flute{i}", 0.0013, 0.036, H + 0.0155, verts=12)
    fl.location = (math.cos(a) * 0.0191, math.sin(a) * 0.0191, 0)
    boolean(cap, fl, "DIFFERENCE")
smooth_by_angle(cap, 40)
give(cap, metal)

# etched lettering on the front face
def text(name, body_txt, size, font, z, mat, extrude=0.00012, spacing=1.0, align="CENTER"):
    bpy.ops.object.text_add()
    t = bpy.context.object
    t.name = name
    t.data.body = body_txt
    t.data.font = bpy.data.fonts.load(os.path.join(ROOT, "fonts", font))
    t.data.size = size
    t.data.space_character = spacing
    t.data.align_x = align
    t.data.extrude = extrude
    t.rotation_euler = (math.radians(90), 0, 0)
    t.location = (0, 0, z)
    bpy.ops.object.convert(target="MESH")
    give(t, mat)
    return t

# etched into the thick clear base, under the liquid
et1 = text("EtchName", "AURA", 0.0086, "BodoniModa-400-normal.ttf", 0.0105, frost, spacing=1.6)
et2 = text("EtchSub", "N° 01  ·  EAU DE PARFUM  ·  50 ML", 0.0019, "IBMPlexMono-Regular.ttf", 0.0052, frost, spacing=1.2)
for t in (et1, et2):
    t.location.y = -D / 2 + 0.00006

flacon = [body, liq, dip, collar, actuator, cap, et1, et2]
if os.environ.get("NO_TUBE"): dip.hide_render = True  # test switch
for o in (body, liq):
    o.cycles.is_caustics_caster = True
root = bpy.data.objects.new("Flacon", None)
scene.collection.objects.link(root)
for o in flacon:
    o.parent = root
root.location = (BX, 0.0, 0.0)
root.rotation_euler.z = math.radians(-14)

# ---------------------------------------------------------------- paper sweep + printed title
WALL_Y, R = 0.30, 0.035
prof = [(-1.2, 0.0), (WALL_Y - R, 0.0)]
for i in range(1, 24):
    t = i / 24 * math.pi / 2
    prof.append((WALL_Y - R + R * math.sin(t), R - R * math.cos(t)))
prof += [(WALL_Y, R), (WALL_Y, 1.5)]
bm = bmesh.new()
for y, z in prof:
    bm.verts.new((-1.5, y, z)); bm.verts.new((1.5, y, z))
bm.verts.ensure_lookup_table()
for i in range(len(prof) - 1):
    a = i * 2
    bm.faces.new((bm.verts[a], bm.verts[a + 1], bm.verts[a + 3], bm.verts[a + 2]))
me = bpy.data.meshes.new("Sweep")
bm.to_mesh(me); bm.free()
for p in me.polygons:
    p.use_smooth = True
sweep = bpy.data.objects.new("Sweep", me)
scene.collection.objects.link(sweep)
give(sweep, paper)
sweep.cycles.is_caustics_receiver = True

title = text("Title", "AURA", 0.125 if PORTRAIT else 0.155, "CormorantGaramond-Light.ttf", 0.0, ink, extrude=0.00005, spacing=0.92)
title.location = (0.0, WALL_Y - 0.0012, 0.19) if PORTRAIT else (-0.052, WALL_Y - 0.0012, 0.03)

# ---------------------------------------------------------------- light: a low sun through venetian blinds
def sun_dir(s):
    el = math.radians(30 + 6 * s)
    az = math.radians(28 + 22 * s)  # from the left, slightly in front
    return Vector((-math.cos(el) * math.cos(az), -math.cos(el) * math.sin(az), math.sin(el))).normalized()
to_sun = sun_dir(SUN)
sun = bpy.data.lights.new("Sun", "SUN")
sun.energy = 4.5
sun.angle = math.radians(0.35)
sun.color = (1.0, 0.93, 0.84)
sun_o = bpy.data.objects.new("Sun", sun)
scene.collection.objects.link(sun_o)
sun_o.rotation_euler = to_sun.to_track_quat("Z", "Y").to_euler()
sun.cycles.is_caustics_light = True  # MNEE: focused light through the liquid onto the paper

# blinds: a window opening in a dark wall, with tilted slats, held perpendicular to the sun
win = bpy.data.objects.new("Window", None)
scene.collection.objects.link(win)
win.location = Vector((0.0, 0.2, 0.12)) + to_sun * 0.55
win.rotation_euler = to_sun.to_track_quat("Z", "Y").to_euler()
blk, _ = principled("Blocker", **{"Base Color": (0.05, 0.05, 0.05, 1), "Roughness": 1.0})
def slab(name, sx, sy, loc, rot_x=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx; v.co.y *= sy; v.co.z *= 0.002
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.parent = win
    o.location = loc
    o.rotation_euler.x = rot_x
    give(o, blk)
    o.visible_camera = False
    o.visible_glossy = False
    return o
WW, WH = 0.42, 0.40
slab("WallL", 1.5, 1.5, (-WW / 2 - 0.75, 0, 0)); slab("WallR", 1.5, 1.5, (WW / 2 + 0.75, 0, 0))
slab("WallT", WW, 1.5, (0, WH / 2 + 0.75, 0)); slab("WallB", WW, 1.5, (0, -WH / 2 - 0.75, 0))
slab("Mullion", 0.012, WH, (0.05, 0, 0.002))
pitch = 0.016
for i in range(int(WH / pitch)):
    slab(f"Slat{i}", WW, 0.0075, (0, -WH / 2 + i * pitch, 0.004), math.radians(20))

# room bounce
world = bpy.data.worlds.new("Room")
scene.world = world
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = srgb("#D8C6B0")
bg.inputs["Strength"].default_value = 0.55

# studio strips: reflected in glass and metal only (the paper keeps the pure blinds light)
strips = []
lit = bpy.data.collections.new("FlaconOnly")  # light linking: the strips light only the flacon
for o in flacon:
    lit.objects.link(o)
for name, x, y, e in (("StripL", -0.34, -0.22, 60.0), ("StripR", 0.42, -0.16, 40.0), ("Rim", 0.12, 0.22, 25.0)):
    L = bpy.data.lights.new(name, "AREA")
    L.shape, L.size, L.size_y, L.energy = "RECTANGLE", 0.05, 0.5, e
    L.color = (1.0, 0.97, 0.93)
    o = bpy.data.objects.new(name, L)
    scene.collection.objects.link(o)
    o.location = (BX + x, y, 0.1)
    o.rotation_euler = (Vector((BX, 0, 0.07)) - o.location).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    o.light_linking.receiver_collection = lit
    o["base"] = e
    strips.append(o)

# ---------------------------------------------------------------- camera
cam = bpy.data.cameras.new("Cam")
cam.lens = 64 if PORTRAIT else 100
cam.dof.use_dof = True
cam.dof.aperture_fstop = 8.0
cam_o = bpy.data.objects.new("Cam", cam)
scene.collection.objects.link(cam_o)
cam_o.location = (0.0, -0.66, 0.12) if PORTRAIT else (0.0, -0.98, 0.125)
target = Vector((0.0, 0.1, 0.125)) if PORTRAIT else Vector((0.0, 0.05, 0.078))
cam_o.rotation_euler = (target - cam_o.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.focus_distance = (Vector((BX, 0, 0.06)) - cam_o.location).length
scene.camera = cam_o

# ---------------------------------------------------------------- render
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for dev in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = dev
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = "GPU"
        break
    except Exception:
        continue
c = scene.cycles
c.samples = SAMPLES
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.01
c.use_denoising = True
c.max_bounces = 24
c.transmission_bounces = 24
c.transparent_max_bounces = 24
c.glossy_bounces = 8
c.caustics_reflective = True
c.caustics_refractive = True
c.blur_glossy = 0.2
c.sample_clamp_indirect = 12.0
scene.render.resolution_x, scene.render.resolution_y = RES
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.5
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = OUT
print("DEVICE", scene.cycles.device, prefs.compute_device_type)

if "--save" in argv:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "aura.blend"))
FRAMES = int(arg("--frames", 0))
liq_bsdf = liquid.node_tree.nodes["Principled BSDF"]
liq_bsdf.inputs["Emission Color"].default_value = (1.0, 0.32, 0.1, 1)

def place_sun(d):
    rot = d.to_track_quat("Z", "Y").to_euler()
    sun_o.rotation_euler = rot
    win.rotation_euler = rot
    win.location = Vector((0.0, 0.2, 0.12)) + d * 0.55

def lerp(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b))

# One day in the room: (t, elevation, azimuth, sun colour, energy, room colour, room strength, liquid glow)
DAY = [
    (0.0, 30, 28, (1.0, 0.93, 0.84), 4.5, srgb("#C4B6A4"), 1.0, 0.0),   # 07:12, same light as the hero
    (0.5, 58, 62, (1.0, 0.98, 0.95), 5.5, srgb("#CFC6B8"), 1.1, 0.0),   # noon: high, short shadows
    (1.0, 9, 14, (1.0, 0.5, 0.22), 4.0, srgb("#8E7462"), 0.55, 0.22),    # dusk: low, orange, the liquid glows
]
def set_day(t):
    a, b = (DAY[0], DAY[1]) if t <= 0.5 else (DAY[1], DAY[2])
    k = (t - a[0]) / (b[0] - a[0])
    k = k * k * (3 - 2 * k)
    el, az = math.radians(a[1] + (b[1] - a[1]) * k), math.radians(a[2] + (b[2] - a[2]) * k)
    place_sun(Vector((-math.cos(el) * math.cos(az), -math.cos(el) * math.sin(az), math.sin(el))).normalized())
    sun.color = lerp(a[3], b[3], k)
    sun.energy = a[4] + (b[4] - a[4]) * k
    bg.inputs["Color"].default_value = lerp(a[5], b[5], k)
    bg.inputs["Strength"].default_value = a[6] + (b[6] - a[6]) * k
    liq_bsdf.inputs["Emission Strength"].default_value = a[7] + (b[7] - a[7]) * k
    dusk = max(0.0, t - 0.5) * 2  # studio highlights warm up and fade with the evening
    for o in strips:
        o.data.energy = o["base"] * (1 - 0.65 * dusk)
        o.data.color = lerp((1.0, 0.97, 0.93), (1.0, 0.72, 0.5), dusk)

def render_to(path):
    for n in filter(None, os.environ.get("HIDE", "").split(",")):  # look-dev: leave named objects or lights out
        for o in bpy.data.objects:
            if o.name.startswith(n): o.hide_render = True
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("WROTE", path, flush=True)

def finale(focus):
    """Dusk light through the flacon lands on the paper in front of it and gathers into the word AURA."""
    global gobo
    if "gobo" not in globals():
        title.hide_render = True
        set_day(1.0)
        sun.energy *= 0.6
        root.location = (0, 0.05, 0)
        root.rotation_euler.z = 0
        for o in strips:
            o.location.x -= BX
        cam.lens = 46 if PORTRAIT else 58
        scene.view_settings.exposure += 0.3
        cam.dof.aperture_fstop = 5.6
        cam_o.location = (0.0, -0.68, 0.40)
        aim = Vector((0.0, -0.03, 0.07))
        cam_o.rotation_euler = (aim - cam_o.location).to_track_quat("-Z", "Y").to_euler()
        cam.dof.focus_distance = (Vector((0, -0.09, 0)) - cam_o.location).length
        L = bpy.data.lights.new("Caustic", "SPOT")
        L.spot_size, L.spot_blend, L.shadow_soft_size, L.energy = math.radians(44), 1.0, 0.0, 6.0
        L.color = (1.0, 0.55, 0.26)
        L.use_nodes = True
        o = bpy.data.objects.new("Caustic", L)
        scene.collection.objects.link(o)
        o.location = (0.0, 0.16, 0.30)
        o.rotation_euler = (Vector((0, -0.075, 0)) - o.location).to_track_quat("-Z", "Y").to_euler()
        o.visible_camera = False
        shadowless = bpy.data.collections.new("CausticBlockers")  # the word is light that already passed the glass
        shadowless.objects.link(sweep)
        o.light_linking.blocker_collection = shadowless
        nt = L.node_tree; N = nt.nodes.new; ln = nt.links.new
        tc = N("ShaderNodeTexCoord"); sep = N("ShaderNodeSeparateXYZ"); ln(tc.outputs["Normal"], sep.inputs[0])
        dx = N("ShaderNodeMath"); dx.operation = "DIVIDE"; ln(sep.outputs[0], dx.inputs[0]); ln(sep.outputs[2], dx.inputs[1])
        dy = N("ShaderNodeMath"); dy.operation = "DIVIDE"; ln(sep.outputs[1], dy.inputs[0]); ln(sep.outputs[2], dy.inputs[1])
        comb = N("ShaderNodeCombineXYZ"); ln(dx.outputs[0], comb.inputs[0]); ln(dy.outputs[0], comb.inputs[1])
        # wobble: caustic noise that bends the letters until the light comes into focus
        nz = N("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 9.0; nz.inputs["Detail"].default_value = 3.0
        ln(comb.outputs[0], nz.inputs["Vector"])
        cen = N("ShaderNodeVectorMath"); cen.operation = "SUBTRACT"; ln(nz.outputs["Color"], cen.inputs[0]); cen.inputs[1].default_value = (0.5, 0.5, 0.5)
        amt = N("ShaderNodeVectorMath"); amt.operation = "SCALE"; ln(cen.outputs[0], amt.inputs[0])
        add = N("ShaderNodeVectorMath"); add.operation = "ADD"; ln(comb.outputs[0], add.inputs[0]); ln(amt.outputs[0], add.inputs[1])
        mp = N("ShaderNodeMapping"); ln(add.outputs[0], mp.inputs["Vector"])
        mp.inputs["Scale"].default_value = (1.7, 3.4, 1); mp.inputs["Location"].default_value = (0.5, 0.5, 0)
        img = N("ShaderNodeTexImage"); img.image = bpy.data.images.load(os.path.join(ROOT, "gobo_aura.png")); img.extension = "CLIP"
        ln(mp.outputs[0], img.inputs["Vector"])
        # the caustic network itself: bright cells that sharpen with the letters
        vor = N("ShaderNodeTexVoronoi"); vor.feature = "DISTANCE_TO_EDGE"; vor.inputs["Scale"].default_value = 40.0
        ln(add.outputs[0], vor.inputs["Vector"])
        net = N("ShaderNodeMapRange"); ln(vor.outputs["Distance"], net.inputs[0])
        net.inputs[1].default_value, net.inputs[2].default_value, net.inputs[3].default_value, net.inputs[4].default_value = 0.0, 0.06, 1.5, 0.55
        haze = N("ShaderNodeMath"); haze.operation = "MULTIPLY"; ln(net.outputs[0], haze.inputs[0])
        word = N("ShaderNodeMath"); word.operation = "MULTIPLY"; ln(img.outputs["Color"], word.inputs[0]); ln(net.outputs[0], word.inputs[1])
        wk = N("ShaderNodeMath"); wk.operation = "MULTIPLY"; ln(word.outputs[0], wk.inputs[0])
        mix = N("ShaderNodeMath"); mix.operation = "ADD"; ln(haze.outputs[0], mix.inputs[0]); ln(wk.outputs[0], mix.inputs[1])
        st = N("ShaderNodeMath"); st.operation = "MULTIPLY"; ln(mix.outputs[0], st.inputs[0]); st.inputs[1].default_value = 6.0
        em = nt.nodes["Emission"]; ln(st.outputs[0], em.inputs["Strength"])
        gobo = (amt, haze, wk)
    amt, haze, wk = gobo
    k = focus * focus * (3 - 2 * focus)
    amt.inputs["Scale"].default_value = 0.9 * (1 - k) + 0.025  # a little life left in the focused word
    haze.inputs[1].default_value = 0.06 * (1 - k)
    wk.inputs[1].default_value = 0.15 + 0.85 * k

BLADE = None
BLADE_TILT = arg("--tilt", 35.0)
SLIDE = arg("--slide", 0.0)
def concept(which):
    """Three candidate first screens for the art-direction review."""
    root.location = (0.06 if which == "A" and not PORTRAIT else 0.0, 0, 0)
    for o in strips:
        o.location.x -= BX - root.location.x
    title.hide_render = True
    paper_bsdf = paper.node_tree.nodes["Principled BSDF"]
    if which == "A":  # the blade: a dark paper room, one slit of sun cuts across the flacon and the word on the wall
        for o in win.children:
            o.hide_render = True
        d = Vector((-0.50, -0.72, 0.48)).normalized() if BLADE is None else BLADE
        place_sun(d)
        from mathutils import Quaternion
        win.rotation_euler = (d.to_track_quat("Z", "Y") @ Quaternion((0, 0, 1), math.radians(BLADE_TILT))).to_euler()
        win.location = Vector((root.location.x - 0.01, 0.0, 0.07)) + d * 0.55  # the beam goes through the flacon
        global slits
        slits = [(slab(n, 1.5, 3.0, (x * 0.80, 0, 0)), x * 0.80) for n, x in (("SlitL", -1), ("SlitR", 1))]
        sun.energy, sun.angle = 11.0, math.radians(0.3)
        bg.inputs["Color"].default_value = srgb("#5A4636")
        bg.inputs["Strength"].default_value = 0.014
        for o in strips:
            o.data.energy = o["base"] * 0.15
        title.hide_render = False
        title.scale = (2.1, 2.1, 2.1)
        title.location = (-0.24, WALL_Y - 0.0012, 0.035)
        cam.lens, cam.dof.aperture_fstop = 50, 8.0
        cam_o.location = (-0.04, -0.78, 0.16)
        aim = Vector((0.0, 0.05, 0.11))
        if PORTRAIT:  # the word over the flacon, cropped by the narrow frame
            title.scale = (1.5, 1.5, 1.5)
            title.location = (-0.17, WALL_Y - 0.0012, 0.17)
            cam.lens = 46
            cam_o.location = (0.0, -0.70, 0.15)
            aim = Vector((0.0, 0.05, 0.135))
        scene.view_settings.exposure = -0.5
    elif which == "B":  # macro: inside the rose, the meniscus and the blinds bent through the glass
        place_sun(sun_dir(0.35))
        title.hide_render = False
        title.location = (-0.14, WALL_Y - 0.0012, 0.02)
        bg.inputs["Strength"].default_value = 0.12
        cam.lens, cam.dof.aperture_fstop = 100, 3.5
        cam_o.location = (0.045, -0.21, 0.118)
        aim = Vector((0.0, 0.0, 0.095))
        scene.view_settings.exposure = -0.2
    else:  # colour field: rose-clay sweep washed from behind, the flacon backlit like a lantern
        for o in win.children:
            o.hide_render = True
        sun.energy = 0.0
        paper_bsdf.inputs["Base Color"].default_value = srgb("#C98E7C")
        bg.inputs["Color"].default_value = srgb("#B57A68")
        bg.inputs["Strength"].default_value = 0.35
        L = bpy.data.lights.new("Wash", "AREA")
        L.shape, L.size, L.size_y, L.energy = "RECTANGLE", 0.5, 0.06, 10.0
        L.color = (1.0, 0.86, 0.74)
        wo = bpy.data.objects.new("Wash", L); scene.collection.objects.link(wo)
        wo.location = (0.0, 0.12, 0.012)
        wo.rotation_euler = (Vector((0.0, WALL_Y, 0.16)) - wo.location).to_track_quat("-Z", "Y").to_euler()
        wo.visible_camera = False
        cam.lens, cam.dof.aperture_fstop = 100, 8.0
        cam_o.location = (0.0, -0.98, 0.06)
        aim = Vector((0.0, 0.05, 0.085))
        scene.view_settings.exposure = -0.3
    cam_o.rotation_euler = (aim - cam_o.location).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = (Vector((root.location.x, -0.02, 0.07 if which != "B" else 0.085)) - cam_o.location).length
    if which == "A" and FRAMES:  # the blade slides across the room: the site maps the cursor (and the intro) onto it
        for i in range(FRAMES):
            slide(-1 + 2 * i / (FRAMES - 1))
            render_to(OUT.replace("#", f"{i:02d}"))
        return
    if which == "A":
        slide(SLIDE)
    render_to(OUT)

def slide(k):
    for o, x in slits:
        o.location.x = x + k * 0.30

# ---------------------------------------------------------------- lookdev for the campaign frames
def lookdev():
    """Glass that reads as glass: dispersion, faint handling marks; a deeper, cleaner rose; a richer brass."""
    g = glass.node_tree.nodes["Principled BSDF"]
    g.inputs["Transmission Dispersion Scale"].default_value = 0.6
    g.inputs["Transmission Dispersion Abbe Number"].default_value = 38.0
    nt = glass.node_tree
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 140.0; nz.inputs["Detail"].default_value = 6.0
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = 0.52, 0.8, 0.0, 0.045
    nt.links.new(nz.outputs["Fac"], mr.inputs[0]); nt.links.new(mr.outputs[0], g.inputs["Roughness"])
    a = liquid.node_tree.nodes["Volume Absorption"]
    a.inputs["Color"].default_value = (0.99, 0.40, 0.36, 1)
    a.inputs["Density"].default_value = 42.0
    mn.inputs["Base Color"].default_value = srgb("#E2C79A")
    mn.inputs["Roughness"].default_value = 0.12

def plane(name, sx, sy, loc, rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = (sx, sy, 1)
    if mat: give(o, mat)
    return o

def area(name, size, size_y, energy, loc, aim, color=(1, 0.97, 0.93), cam=False, spot=None):
    L = bpy.data.lights.new(name, "AREA")
    L.shape, L.size, L.size_y, L.energy, L.color = "RECTANGLE", size, size_y, energy, color
    if spot: L.spread = math.radians(spot)
    o = bpy.data.objects.new(name, L); scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = cam
    return o

WIDE = "--wide" in argv  # desktop hero at 2:1: the same vertical framing as 16:10, more room at the sides for any screen
def aim_cam(loc, aim, lens, fstop, focus):
    cam.lens, cam.dof.aperture_fstop = lens, fstop
    if WIDE: cam.sensor_fit, cam.sensor_height = "VERTICAL", cam.sensor_width / 1.6
    cam_o.location = loc
    cam_o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = (Vector(focus) - Vector(loc)).length

def softbox(name, w, h, loc, aim, strength, color=(1.0, 0.95, 0.9)):
    """A softbox with falloff, not a hard light: its reflection is a sheen that fades at both edges, never a white block."""
    sbm, sbn = principled(name, **{"Base Color": (0, 0, 0, 1), "Emission Color": (*color, 1), "Emission Strength": 1.0})
    st = sbm.node_tree; tc = st.nodes.new("ShaderNodeTexCoord"); sx = st.nodes.new("ShaderNodeSeparateXYZ")
    st.links.new(tc.outputs["Generated"], sx.inputs[0])
    prof = st.nodes.new("ShaderNodeFloatCurve")  # 0 at the edges, 1 in the middle, soft shoulders
    cv = prof.mapping.curves[0]; cv.points[0].location = (0, 0); cv.points[1].location = (1, 0)
    cv.points.new(0.5, 1.0); cv.points.new(0.25, 0.35); cv.points.new(0.75, 0.35); prof.mapping.update()
    st.links.new(sx.outputs[0], prof.inputs["Value"])
    profy = st.nodes.new("ShaderNodeFloatCurve")  # and along the length: the reflection fades at its ends, no square corners
    cy = profy.mapping.curves[0]; cy.points[0].location = (0, 0); cy.points[1].location = (1, 0)
    cy.points.new(0.5, 1.0); cy.points.new(0.15, 0.6); cy.points.new(0.85, 0.6); profy.mapping.update()
    st.links.new(sx.outputs[1], profy.inputs["Value"])
    both = st.nodes.new("ShaderNodeMath"); both.operation = "MULTIPLY"
    st.links.new(prof.outputs[0], both.inputs[0]); st.links.new(profy.outputs[0], both.inputs[1])
    mul = st.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = strength
    st.links.new(both.outputs[0], mul.inputs[0]); st.links.new(mul.outputs[0], sbn.inputs["Emission Strength"])
    o = plane(name, w, h, loc, mat=sbm)
    o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("Z", "Y").to_euler()  # the plane's front faces the glass
    o.visible_camera = False; o.visible_shadow = False
    return o

def a_light(v):
    """Hero A lighting, three set-ups for the review. Common: no square reflections, deeper rose, warmer brushed brass."""
    O = bpy.data.objects
    capcol = bpy.data.collections.new("CapOnly")  # the cap light never draws a square on the glass
    for o in O:
        if o.name.startswith(("Cap", "Collar", "Neck", "Crimp")) and o.type == "MESH":
            capcol.objects.link(o)
    O["CapL"].light_linking.receiver_collection = capcol
    mn.inputs["Base Color"].default_value = srgb("#D9B37A")  # brass, not chrome: warmer and a touch darker
    mn.inputs["Roughness"].default_value = 0.2
    mn.inputs["Anisotropic"].default_value = 0.85
    a = liquid.node_tree.nodes["Volume Absorption"]
    a.inputs["Color"].default_value = (0.96, 0.33, 0.31, 1); a.inputs["Density"].default_value = 58.0  # deeper, clearer rose
    cardo = O["Card"]; cardo.scale = (0.075, 0.08, 1)  # wider than the window: no inner rectangle shows through
    for n in A_CARD[0].node_tree.nodes:
        if n.type == "MATH" and n.operation == "POWER": n.inputs[1].default_value = 2.4
        if n.type == "MATH" and n.operation == "MULTIPLY": n.inputs[1].default_value = 2.2
    # the etched name reads against the clear base
    fb = frost.node_tree.nodes["Principled BSDF"]  # frosted glass scatters the light already inside the base: a faint warm glow
    fb.inputs["Emission Color"].default_value = (1.0, 0.86, 0.74, 1); fb.inputs["Emission Strength"].default_value = float(os.environ.get("ETCH_E", "0.5"))
    if v == "1":  # one tall softbox high on the left, a dark side on the right: Byredo-like stillness
        O["Top"].hide_render = True
        softbox("KeyL", 0.12, 0.55, (-0.30, -0.12, 0.22), (0, 0, 0.09), 4.5)
    elif v == "2":  # backlight: the liquid is lit by what is behind it, the front stays almost black
        cardo.hide_render = True
        area("Back", 0.08, 0.10, 9.0, (0.0, 0.16, 0.07), (0, 0, 0.07), (1.0, 0.62, 0.45)).light_linking.receiver_collection = lit
        O["Wash"].data.energy *= 1.6
    elif v == "3":  # the classic pack shot: two narrow strips behind the edges, gradient walls of light in the glass
        O["Top"].hide_render = True; O["RimL"].hide_render = True; O["RimR"].hide_render = True
        for x in (-1, 1):
            softbox(f"Strip{x}", 0.05, 0.6, (0.20 * x, 0.10, 0.12), (0, 0, 0.09), 14.0)

def hero(which):
    lookdev()
    root.location = (0, 0, 0)
    root.rotation_euler.z = math.radians(-18)
    for o in strips:
        o.location.x -= BX
    title.hide_render = True
    for o in win.children:
        o.hide_render = True
    sun.energy = 0.0
    if which == "A":  # CINEMATIC: black stone, the flacon as large as the frame allows, backlit so the rose burns
        sweep.hide_render = True
        global A_STONE
        stone, sn = A_STONE = principled("Stone", **{"Base Color": srgb("#0E0C0B"), "Roughness": 0.2, "Coat Weight": 0.0})
        plane("Floor", 4, 4, (0, 0, 0), mat=stone)
        global A_WALL, A_CARD
        back, A_WALL = principled("Backdrop", **{"Base Color": srgb("#2A211B"), "Roughness": 0.9})
        plane("Wall", 4, 4, (0, 0.9, 0), (math.radians(90), 0, 0), back)
        bg.inputs["Color"].default_value = srgb("#140F0C"); bg.inputs["Strength"].default_value = 0.02
        # a warm pool of light on the wall right behind the glass: the liquid is lit from behind
        area("Wash", 1.2, 0.05, 6.0, (0.04, 0.75, 0.002), (0.04, 0.9, 0.35), (1.0, 0.58, 0.38))
        # a lit card hidden right behind the liquid, as in a pack shot: the rose glows through, the card is never seen
        card_m, cn = A_CARD = principled("Card", **{"Base Color": (0, 0, 0, 1), "Emission Color": (1.0, 0.74, 0.60, 1), "Emission Strength": 2.2})
        card = plane("Card", 0.05, 0.055, (0.006, 0.05, 0.052), (math.radians(90), 0, math.radians(-18)), card_m)
        card.parent = None
        # brighter at the centre, falling off to the walls: the liquid reads as depth, not as a pink sticker
        ct = card_m.node_tree; tc = ct.nodes.new("ShaderNodeTexCoord"); gr = ct.nodes.new("ShaderNodeTexGradient")
        gr.gradient_type = "SPHERICAL"; mul = ct.nodes.new("ShaderNodeMath"); mul.operation = "POWER"; mul.inputs[1].default_value = 1.6
        sc = ct.nodes.new("ShaderNodeMath"); sc.operation = "MULTIPLY"; sc.inputs[1].default_value = 3.4
        ct.links.new(tc.outputs["Object"], gr.inputs[0]); ct.links.new(gr.outputs["Fac"], mul.inputs[0])
        ct.links.new(mul.outputs[0], sc.inputs[0]); ct.links.new(sc.outputs[0], cn.inputs["Emission Strength"])
        for o in (area("RimL", 0.10, 0.5, 16.0, (-0.26, 0.16, 0.20), (0, 0, 0.08)),
                  area("RimR", 0.08, 0.5, 11.0, (0.26, 0.12, 0.14), (0, 0, 0.08))):
            o.light_linking.receiver_collection = lit  # rims draw the glass edges, never the floor
        area("Top", 0.35, 0.16, 7.0, (0.0, 0.08, 0.40), (0, 0, 0.13))
        area("CapL", 0.12, 0.12, 1.7, (-0.16, -0.12, 0.16), (0, 0, 0.135))  # brass, not chrome white
        for o in strips:
            o.hide_render = True
        # the cursor's light: one tall soft strip that only the glass and the cap see, sliding left to right
        global SWEEP
        SWEEP = softbox("Sweep", float(os.environ.get("SWEEP_W", "0.035")), 0.5, (0.0, -0.30, 0.12), (0, 0, 0.09), float(os.environ.get("SWEEP_E", "8")))
        glass_only = bpy.data.collections.new("SweepReceivers")  # the sweep lights the flacon only: no white streak on the stone
        for ob in bpy.data.objects:
            if ob.type in {"MESH", "CURVE", "FONT"} and ob.name not in {"Floor", "Wall"} and ob is not SWEEP and not ob.name.startswith(("Key", "Cap", "Fill", "Sweep")):
                glass_only.objects.link(ob)
        SWEEP.light_linking.receiver_collection = glass_only
        scene.view_settings.exposure = -0.4
        a_light(os.environ.get("LIGHT", "1"))  # set-up 1 chosen: research/hero/L.png
        if PORTRAIT:
            aim_cam((0.0, -0.56, 0.05), (0.0, 0.0, 0.088), 50, 5.6, (0.0, -0.02, 0.08))
        else:
            aim_cam((-0.075, -0.78, 0.055), (-0.075, 0.0, 0.082), 85, 5.6, (0.0, -0.02, 0.08))
    elif which == "B":  # EDITORIAL: hard noon sun on paper, the flacon on a stack of folded sheets, the shadow writes across the word
        for i, (w, d, h, rz, c) in enumerate(((0.21, 0.15, 0.006, -4, "#EDE5D9"), (0.19, 0.14, 0.005, 7, "#E6DCCD"), (0.17, 0.12, 0.007, -2, "#F2ECE3"))):
            pm, _ = principled(f"Sheet{i}", **{"Base Color": srgb(c), "Roughness": 0.9})
            o = rounded_box(f"Sheet{i}", w, d, h, 0.0, 0.0006, 0.0, seg=1); give(o, pm)
            o.location.z = sum(x[2] for x in ((0.006,), (0.005,), (0.007,))[:0]) if False else 0
            o.location = (0.01 * (i - 1), 0.0, 0.006 * i)
            o.rotation_euler.z = math.radians(rz)
        root.location = (0, 0, 0.018)
        big = text("Word", "AURA", 0.30, "BodoniModa-400-normal.ttf", 0.0, ink, extrude=0.00005, spacing=0.86)
        big.location = (float(os.environ.get("BX_B", "0.0")), WALL_Y - 0.0012, 0.03)
        place_sun(Vector((-0.42, -0.80, 0.42)).normalized())
        sun.energy, sun.angle, sun.color = 7.5, math.radians(0.4), (1.0, 0.95, 0.88)
        bg.inputs["Color"].default_value = srgb("#D9CDBE"); bg.inputs["Strength"].default_value = 0.22
        scene.view_settings.exposure = 0.2
        if PORTRAIT:
            big.location = (-0.02, WALL_Y - 0.0012, 0.10); big.scale = (0.62, 0.62, 0.62)
            aim_cam((0.0, -0.62, 0.17), (0.0, 0.08, 0.115), 50, 8.0, (0.0, -0.02, 0.09))
        else:
            aim_cam((0.05, -0.70, 0.16), (0.05, 0.10, 0.115), 60, 8.0, (0.0, -0.02, 0.09))
    else:  # PRISM: the flacon as an optical object; a low sun behind it throws a rose caustic and a spectrum toward us
        plaster, _ = principled("Clay", **{"Base Color": srgb("#C99A86"), "Roughness": 0.92})
        give(sweep, plaster)
        sweep.visible_shadow = False  # the sun comes through the backdrop, from behind the flacon
        # the light that went through the liquid: a rose pool inside the shadow (Cycles cannot trace it through two glass walls)
        paper_only = bpy.data.collections.new("PaperOnly"); paper_only.objects.link(sweep)
        L = bpy.data.lights.new("Through", "SPOT")
        L.energy, L.color, L.spot_size, L.spot_blend, L.shadow_soft_size = 0.55, (1.0, 0.42, 0.36), math.radians(22), 0.85, 0.002
        o = bpy.data.objects.new("Through", L); scene.collection.objects.link(o)
        o.location = (0.0, -0.035, 0.026)
        o.rotation_euler = (Vector((-0.035, -0.13, 0.0)) - o.location).to_track_quat("-Z", "Y").to_euler()
        o.scale = (0.55, 1.0, 1.0)
        o.light_linking.receiver_collection = paper_only

        L.energy = float(os.environ.get("THRU", "1.8"))
        place_sun(Vector((0.18, 1.0, 0.30)).normalized())
        sun.energy, sun.angle, sun.color = 9.0, math.radians(0.25), (1.0, 0.86, 0.72)
        bg.inputs["Color"].default_value = srgb("#7A4E44"); bg.inputs["Strength"].default_value = 0.35
        for o in strips:
            o.data.energy = o["base"] * 0.25
        scene.view_settings.exposure = -0.3
        if PORTRAIT:
            aim_cam((-0.015, -0.50, 0.125), (-0.01, -0.06, 0.06), 40, 8.0, (0.0, -0.02, 0.07))
        else:
            aim_cam((0.10, -0.62, 0.17), (0.02, -0.08, 0.05), 45, 8.0, (0.0, -0.04, 0.07))
    if which == "A" and "--finale" in argv:  # the last light: dusk through the flacon spells AURA on the stone
        SWEEP.hide_render = True
        finale(0.0)  # builds the caustic spot and the high camera
        a_day(1.0)
        A_STONE[1].inputs["Base Color"].default_value = srgb("#2B1D15")  # warm dusk stone, dark enough to hold the word
        A_STONE[1].inputs["Roughness"].default_value = 0.35
        bpy.data.lights["Caustic"].energy = float(os.environ.get("CAUSTIC_E", "11"))
        O = bpy.data.objects; O["KeyL"].hide_render = True
        far_loc, far_aim, far_lens = cam_o.location.copy(), Vector((0.0, -0.03, 0.07)), cam.lens
        near_loc, near_aim = Vector((0.012, -0.095, 0.072)), Vector((0.0, 0.0, 0.07))
        for i in range(max(FRAMES, 1)):
            f = i / max(FRAMES - 1, 1) if FRAMES else float(os.environ.get("FOCUS", "1"))
            finale(f)
            # the camera starts against the glass, inside the rose light, and pulls back and up as the word gathers
            t = min(1.0, f / 0.75); t = t * t * (3 - 2 * t)
            loc = near_loc.lerp(far_loc, t); aim = near_aim.lerp(far_aim, t)
            aim_cam(loc, aim, 85 + (far_lens - 85) * t, 1.8 + (5.6 - 1.8) * t,
                    Vector((0, -0.02, 0.07)).lerp(Vector((0, -0.09, 0.0)), t))
            render_to(OUT.replace("#", f"{i:02d}"))
        return
    if which == "A" and "--acquire" in argv:  # the shop still: the flacon in front of its own box, a new angle
        SWEEP.hide_render = True
        bx, by, bz = 0.112, 0.066, 0.19
        pm, pn = principled("Board", **{"Base Color": srgb("#E9E1D4"), "Roughness": 0.75})
        nt = pm.node_tree; nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 2500.0
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.05
        nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], pn.inputs["Normal"])
        box = rounded_box("Box", bx, by, bz, 0.0, 0.0008, 0.0008, seg=3); give(box, pm)
        foil, _ = principled("Foil", **{"Base Color": srgb("#C9A36A"), "Metallic": 1.0, "Roughness": 0.28})
        # the brand's arch, hot-foiled on the front: the window of the flacon drawn as one line
        cu = bpy.data.curves.new("ArchLine", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 0.00035
        sp = cu.splines.new("POLY"); r, base, top = 0.03, 0.045, 0.125
        pts = [(-r, base)] + [(-r * math.cos(a), top + r * math.sin(a)) for a in [math.pi * j / 48 for j in range(49)]] + [(r, base)]
        sp.points.add(len(pts) - 1)
        for pt, (x, z) in zip(sp.points, pts): pt.co = (x, -by / 2 - 0.0002, z, 1)
        arch = bpy.data.objects.new("ArchLine", cu); scene.collection.objects.link(arch); cu.materials.append(foil)
        name = text("BoxName", "AURA", 0.016, "BodoniModa-400-normal.ttf", 0.108, ink, extrude=0.00002, spacing=1.5)
        sub = text("BoxSub", "N° 01 · EAU DE PARFUM · 50 ML", 0.0032, "IBMPlexMono-Regular.ttf", 0.022, ink, extrude=0.00002, spacing=1.3)
        for o in (arch, name, sub):
            if o is not arch: o.location.y = -by / 2 - 0.0002
            o.parent = box
        box.location = (-0.105, 0.09, 0.0); box.rotation_euler.z = math.radians(14)  # the flacon keeps the hero's pose and backlight card
        bpy.data.objects["KeyL"].hide_render = True
        softbox("BoxKey", 0.4, 0.5, (-0.35, -0.25, 0.35), (-0.04, 0.03, 0.09), 3.0)
        A_WALL.inputs["Base Color"].default_value = srgb("#30241C")
        aim_cam((-0.015, -0.72, 0.16), (-0.045, 0.02, 0.088), 85, 8.0, (0.0, -0.01, 0.08))
        render_to(OUT)
        return
    if which == "A" and "--macro" in argv:  # details for the editorial pair, in the studio light
        SWEEP.hide_render = True
        if argv[argv.index("--macro") + 1] == "cap":
            # product-photo light on the brass: two big soft sources make long gradients down the flutes, not white lines
            bpy.data.objects["CapL"].hide_render = True; bpy.data.objects["KeyL"].hide_render = True
            softbox("CapBoxL", 0.25, 0.35, (-0.16, -0.10, 0.20), (0, 0, 0.135), 2.6)
            softbox("CapBoxR", 0.10, 0.35, (0.15, -0.02, 0.18), (0, 0, 0.135), 1.4, (1.0, 0.85, 0.7))
            # turned brass: fine circular tooling marks break up the reflections
            nt = metal.node_tree; nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 900.0
            mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.0, 1.0, 0.02)
            tc = nt.nodes.new("ShaderNodeTexCoord"); nt.links.new(tc.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], nz.inputs[0])
            bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.08; bp.inputs["Distance"].default_value = 0.00002
            nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], mn.inputs["Normal"])
            aim_cam((0.06, -0.20, 0.175), (0.0, 0.0, 0.135), 100, 4.0, (0.0, -0.016, 0.135))
            scene.view_settings.exposure -= 0.2
        else:
            # straight on, so the whole etched line sits in the focal plane; f/8 for crisp letters
            aim_cam((0.0, -0.20, 0.022), (0.0, -0.02, 0.0105), 100, 8.0, (0.0, -0.0225, 0.0105))
        render_to(OUT)
        return
    if which == "A" and "--turn" in argv:  # the object chapter: the same studio, centred, the flacon turns once
        SWEEP.hide_render = True
        aim_cam((0.0, -0.52, 0.08), (0.0, 0.0, 0.082), 100, 11, (0.0, -0.02, 0.08))
        for i in range(FRAMES):
            root.rotation_euler.z = math.radians(-18) + i / FRAMES * math.tau
            render_to(OUT.replace("#", f"{i:02d}"))
        return
    if which == "A" and "--day" in argv:  # the chapters: one room, three set-ups: wide morning, noon macro, low dusk
        n = max(FRAMES, 1)
        cuts = (0, round(n / 3), round(2 * n / 3), n)
        for i in range(n):
            if FRAMES:
                ch = 0 if i < cuts[1] else 1 if i < cuts[2] else 2
                k = (i - cuts[ch]) / max(cuts[ch + 1] - cuts[ch] - 1, 1)
            else:
                ch, k = int(os.environ.get("SHOT", "0")), float(os.environ.get("SHOT_K", "0.5"))
            if FRAMES and os.environ.get("ONLY_SHOT") and int(os.environ["ONLY_SHOT"]) != ch: continue  # re-render one chapter
            a_shot(ch, k)
            render_to(OUT.replace("#", f"{i:02d}"))
        return
    if which == "A" and FRAMES:  # the site maps the cursor (and the intro) onto these
        arch_light()
        for i in range(FRAMES):
            arch_to(-1 + 2 * i / (FRAMES - 1))
            sweep_to(-1 + 2 * i / (FRAMES - 1))
            render_to(OUT.replace("#", f"{i:02d}"))
        return
    if which == "A":
        sweep_to(float(os.environ.get("SWEEP_K", "0.2")))
        if os.environ.get("ARCH"): arch_light(); arch_to(float(os.environ.get("SWEEP_K", "0.2")))
    render_to(OUT)

# One day on the stone: (t, wall colour, liquid glow, exposure). Sun and blinds come from set_day().
# Sun (elevation, azimuth): in front of the flacon so the blinds fall on the glass and the wall behind it.
A_DAY = [(0.0, "#6F716F", 1.3, -0.1, 18, 60), (0.5, "#A08A72", 1.9, -0.25, 34, 88), (1.0, "#5A3825", 3.4, 0.1, 10, 116)]
def a_day(t):
    for o in win.children:
        o.hide_render = False
    SWEEP.hide_render = True
    bpy.data.objects["Wall"].location.y = 0.26  # the wall comes close enough to catch the blinds
    set_day(t)
    a, b = (A_DAY[0], A_DAY[1]) if t <= 0.5 else (A_DAY[1], A_DAY[2])
    k = (t - a[0]) / (b[0] - a[0]); k = k * k * (3 - 2 * k)
    el, az = math.radians(a[4] + (b[4] - a[4]) * k), math.radians(a[5] + (b[5] - a[5]) * k)
    d = Vector((-math.cos(el) * math.cos(az), -math.cos(el) * math.sin(az), math.sin(el))).normalized()
    place_sun(d)
    win.location = Vector((0.03, 0.26, 0.11)) + d * 0.8  # aimed at the wall right behind the flacon: the patch frames it
    win.scale = (0.62, 0.62, 1.0)  # a small window: a patch of striped light in a dark room, not a lit wall
    for n in ("Wash", "Top"):  # studio fill off: the window is the only light on the wall
        bpy.data.objects[n].hide_render = True
    bg.inputs["Strength"].default_value *= 0.07  # chiaroscuro: the room is dark, only the window's light is bright
    sun.energy *= 1.0 + 0.6 * max(0.0, t - 0.5) * 2
    A_WALL.inputs["Base Color"].default_value = lerp(srgb(a[1]), srgb(b[1]), k)
    for n in A_CARD[0].node_tree.nodes:  # the falloff multiplier is the card's brightness
        if n.type == "MATH" and n.operation == "MULTIPLY":
            n.inputs[1].default_value = a[2] + (b[2] - a[2]) * k
    scene.view_settings.exposure = a[3] + (b[3] - a[3]) * k

def a_shot(ch, k):
    """Chapter ch (0 morning, 1 noon, 2 dusk), k 0..1 inside it: light moves a little, the camera drifts a little."""
    O = bpy.data.objects
    O["KeyL"].hide_render = True  # the studio key would show as a streak on the floor in the wide and low shots
    if "Fill" in O: O["Fill"].hide_render = ch != 0
    if ch == 0:  # MORNING, the wide shot: cool, diffuse, a lot of air; the flacon small on the right third
        a_day(0.05 + 0.2 * k)
        sun.angle = math.radians(1.2)  # a hazy sun: soft-edged blinds
        if "Fill" not in O:  # cool skylight from behind the camera: the room has air, the blinds stay the brightest thing
            f = area("Fill", 1.2, 0.8, 1.0, (-0.3, -1.6, 0.6), (0.0, 0.26, 0.1), (0.78, 0.86, 1.0))
            room = bpy.data.collections.new("RoomOnly")  # it lights the room, never mirrors as a square in the glass
            room.objects.link(O["Wall"]); room.objects.link(O["Floor"])
            f.light_linking.receiver_collection = room
        O["Fill"].data.energy = float(os.environ.get("FILL_E", "40"))
        A_WALL.inputs["Base Color"].default_value = srgb("#9A9C9A")
        if PORTRAIT: aim_cam((0.0, -0.95, 0.16 - 0.01 * k), (0.0, 0.0, 0.105), 55, 8.0, (0, -0.02, 0.08))
        else: aim_cam((-0.15 + 0.01 * k, -1.25, 0.11), (-0.15 + 0.01 * k, 0.0, 0.085), 70, 8.0, (0, -0.02, 0.08))
    elif ch == 1:  # NOON, macro through the glass: the arch, the rose, refractions; the camera breathes closer
        a_day(0.45 + 0.1 * k)
        if PORTRAIT: aim_cam((0.014, -0.16 + 0.01 * k, 0.092), (0.0, 0.0, 0.088), 85, 3.2, (0.0, -0.012, 0.09))  # the arch, high in the frame
        else: aim_cam((0.028, -0.17 + 0.012 * k, 0.07), (0.012, 0.0, 0.082), 85, 3.2, (0.0, -0.012, 0.075))
    else:  # DUSK, the low shot: sun behind the flacon, long shadow towards us, dark stone, amber backlight
        a_day(1.0)
        O["Wall"].location.y = 0.9
        O["Wall"].visible_shadow = False  # the low sun comes from behind the wall: only the blinds may cut it
        A_WALL.inputs["Base Color"].default_value = srgb("#2A1A12")
        A_STONE[1].inputs["Base Color"].default_value = srgb("#1E140F"); A_STONE[1].inputs["Roughness"].default_value = 0.3
        d = Vector((-0.14 + 0.2 * k, 0.94, 0.30 - 0.06 * k)).normalized()
        place_sun(d)
        win.location = Vector((0.0, 0.0, 0.06)) + d * 0.5
        win.scale = (0.8, 0.8, 1.0)
        sun.energy = 9.0; sun.color = (1.0, 0.40, 0.14)
        for n in A_CARD[0].node_tree.nodes:  # the liquid holds the last light
            if n.type == "MATH" and n.operation == "MULTIPLY": n.inputs[1].default_value = 3.6
        O["Wash"].hide_render = False; O["Wash"].data.energy = 2.5; O["Wash"].data.color = (1.0, 0.45, 0.22)  # a last ember on the wall
        scene.view_settings.exposure = 0.2
        if PORTRAIT: aim_cam((0.03, -0.42, 0.03), (0.0, 0.0, 0.075), 40, 5.6, (0, -0.02, 0.07))
        else: aim_cam((-0.13 - 0.01 * k, -0.5, 0.03), (-0.13, 0.0, 0.06), 40, 5.6, (0, -0.02, 0.07))

ARCH = None
ARCH_K = float(os.environ.get("ARCH_K", "0.45"))  # where on the cursor's path the light comes into focus
def arch_light():
    """The signature: light passing through the flacon throws its arched window onto the wall; only at one angle of
    the light does the caustic come into focus as the AURA arch. A gobo spot that only the wall receives."""
    global ARCH
    O = bpy.data.objects
    wy = float(os.environ.get("WALL_Y", "0.09"))  # the wall comes closer: the arch must be sharp enough to read
    O["Wall"].location.y = wy
    L = bpy.data.lights.new("ArchSpot", "SPOT")
    L.spot_size, L.spot_blend, L.shadow_soft_size, L.energy = math.radians(60), 0.0, 0.0, 1.0  # the mask, not the cone, shapes the light
    L.color = (1.0, 0.9, 0.82); L.use_nodes = True; L.use_shadow = False
    o = bpy.data.objects.new("ArchSpot", L); scene.collection.objects.link(o)
    # desktop: the light portrait stands beside the flacon, behind the wordmark; phone: behind the flacon, a niche
    px, pz = ("-0.04", "0.08") if PORTRAIT else ("-0.105", "0.08")
    tgt = Vector((float(os.environ.get("ARCH_X", px)), O["Wall"].location.y, float(os.environ.get("ARCH_Z", pz))))
    o.location = Vector((0.16, -0.9, 0.2))
    o.rotation_euler = (tgt - o.location).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    wall = bpy.data.collections.new("WallOnly"); wall.objects.link(O["Wall"])
    o.light_linking.receiver_collection = wall
    nt = L.node_tree; N = nt.nodes.new; ln = nt.links.new
    tc = N("ShaderNodeTexCoord"); sep = N("ShaderNodeSeparateXYZ"); ln(tc.outputs["Normal"], sep.inputs[0])
    dx = N("ShaderNodeMath"); dx.operation = "DIVIDE"; ln(sep.outputs[0], dx.inputs[0]); ln(sep.outputs[2], dx.inputs[1])
    dy = N("ShaderNodeMath"); dy.operation = "DIVIDE"; ln(sep.outputs[1], dy.inputs[0]); ln(sep.outputs[2], dy.inputs[1])
    comb = N("ShaderNodeCombineXYZ"); ln(dx.outputs[0], comb.inputs[0]); ln(dy.outputs[0], comb.inputs[1])
    nz = N("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 30.0; nz.inputs["Detail"].default_value = 3.0
    ln(comb.outputs[0], nz.inputs["Vector"])
    cen = N("ShaderNodeVectorMath"); cen.operation = "SUBTRACT"; ln(nz.outputs["Color"], cen.inputs[0]); cen.inputs[1].default_value = (0.5, 0.5, 0.5)
    amt = N("ShaderNodeVectorMath"); amt.operation = "SCALE"; ln(cen.outputs[0], amt.inputs[0])
    add = N("ShaderNodeVectorMath"); add.operation = "ADD"; ln(comb.outputs[0], add.inputs[0]); ln(amt.outputs[0], add.inputs[1])
    mp = N("ShaderNodeMapping"); ln(add.outputs[0], mp.inputs["Vector"])
    sx = float(os.environ.get("ARCH_S", "6")); mp.inputs["Scale"].default_value = (sx, -sx * 0.72, 1); mp.inputs["Location"].default_value = (0.5, 0.5, 0)  # flipped so it stands; centred on the aim point
    style = os.environ.get("ARCH_STYLE", "5")  # the light pattern: scripts/gobo.py
    img = N("ShaderNodeTexImage"); img.image = bpy.data.images.load(os.path.join(ROOT, f"gobo_arch_{style}.png")); img.extension = "CLIP"
    ln(mp.outputs[0], img.inputs["Vector"])
    soft = N("ShaderNodeTexImage"); soft.image = bpy.data.images.load(os.path.join(ROOT, f"gobo_arch_{style}_soft.png")); soft.extension = "CLIP"
    ln(mp.outputs[0], soft.inputs["Vector"])
    foc = N("ShaderNodeMix"); foc.data_type = "RGBA"; ln(soft.outputs["Color"], foc.inputs[6]); ln(img.outputs["Color"], foc.inputs[7])
    halo = N("ShaderNodeMix"); halo.data_type = "RGBA"; halo.blend_type = "ADD"; halo.inputs[0].default_value = 0.22  # light spills past the edge
    ln(foc.outputs[2], halo.inputs[6]); ln(soft.outputs["Color"], halo.inputs[7])
    ln(halo.outputs[2], nt.nodes["Emission"].inputs["Color"])  # the pattern carries its own colour (prismatic fringes)
    st = N("ShaderNodeMath"); st.operation = "MULTIPLY"; st.inputs[0].default_value = 1.0
    ln(st.outputs[0], nt.nodes["Emission"].inputs["Strength"])
    ARCH = (o, amt, st, foc, tgt.copy())

def arch_to(k):
    """Focus of the arch for the cursor's position k (-1..1): sharp at ARCH_K, a loose caustic either side."""
    o, amt, st, foc, tgt = ARCH
    # moving the sun moves its picture: the light portrait travels along the wall and lands, in focus, at its place
    aim = tgt + Vector(((k - ARCH_K) * float(os.environ.get("ARCH_TRAVEL", "0.11")), 0, -abs(k - ARCH_K) * 0.02))
    o.rotation_euler = (aim - o.location).to_track_quat("-Z", "Y").to_euler()
    f = max(0.0, 1.0 - abs(k - ARCH_K) / 0.6); f = f * f * (3 - 2 * f)
    amt.inputs["Scale"].default_value = 0.012 * (1 - f)  # a faint shimmer while out of focus
    foc.inputs[0].default_value = f  # lens focus: blurred glow -> sharp arch
    st.inputs[1].default_value = float(os.environ.get("ARCH_E", "480")) * (0.35 + 0.65 * f)

SWEEP = None
def sweep_to(k):
    """k in -1..1: the strip travels on an arc in front of the flacon, from the left to the right of the camera."""
    a = math.radians(-54 + 26 * (k + 1))  # -54 .. -2 deg: the glint crosses the whole front face
    SWEEP.location = (0.30 * math.sin(a), -0.30 * math.cos(a), 0.12)
    SWEEP.rotation_euler = (Vector((0, 0, 0.09)) - SWEEP.location).to_track_quat("Z", "Y").to_euler()  # the plane's front faces the glass

if "--hero" in argv:
    hero(argv[argv.index("--hero") + 1])
elif "--concept" in argv:
    concept(argv[argv.index("--concept") + 1])
elif "--macro" in argv:
    # Close details for the editorial pair: the fluted cap, and the name etched into the thick base, in blinds light
    which = argv[argv.index("--macro") + 1]
    title.hide_render = True
    root.location = (0, 0, 0)
    for o in strips:
        o.location.x -= BX
    place_sun(sun_dir(0.35))
    cam.lens = 100
    cam.dof.aperture_fstop = 2.8
    if which == "cap":
        cam_o.location, aim, focus = (0.07, -0.19, 0.19), Vector((0.0, 0.0, 0.133)), Vector((0.0, -0.012, 0.135))
        scene.view_settings.exposure -= 0.6  # brushed brass clips before the glass does
    else:
        cam_o.location, aim, focus = (-0.05, -0.20, 0.03), Vector((0.0, -0.02, 0.012)), Vector((0.0, -0.023, 0.010))
    cam_o.rotation_euler = (aim - cam_o.location).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = (focus - cam_o.location).length
    render_to(OUT)
elif "--finale" in argv:
    for i in range(max(FRAMES, 1)):
        finale(i / max(FRAMES - 1, 1))
        render_to(OUT.replace("#", f"{i:02d}"))
elif "--turntable" in argv:
    # Close-up for the flacon chapter: soft studio light on paper, the bottle turns 360 degrees
    for o in win.children:
        o.hide_render = True
    title.hide_render = True
    sun.energy, sun.angle = 3.0, math.radians(8)
    place_sun(sun_dir(0.2))
    root.location = (0, 0, 0)
    for o in strips:
        o.location.x -= BX
    cam.lens = 100
    cam.dof.aperture_fstop = 11
    cam_o.location = (0.0, -0.62, 0.09)
    aim = Vector((0.0, 0.0, 0.078))
    cam_o.rotation_euler = (aim - cam_o.location).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = (aim - cam_o.location).length
    for i in range(FRAMES):
        root.rotation_euler.z = math.radians(-14) + i / FRAMES * math.tau
        render_to(OUT.replace("#", f"{i:02d}"))
elif "--day" in argv:
    for i in range(FRAMES):
        set_day(i / (FRAMES - 1))
        render_to(OUT.replace("#", f"{i:02d}"))
elif FRAMES:  # hero: the sun sweeps from s=-1 to s=1; the site maps the cursor onto it
    for i in range(FRAMES):
        place_sun(sun_dir(-1 + 2 * i / (FRAMES - 1)))
        render_to(OUT.replace("#", f"{i:02d}"))
else:
    bpy.ops.render.render(write_still=True)
    print("WROTE", OUT)
