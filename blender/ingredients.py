# Ingredient fragments that fall through the light in the chapters: each one tumbles through 12 frames, rendered on transparency.
# Run: blender --background --python blender/ingredients.py -- --out renders/ingredients
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, noise

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(argv[argv.index("--out") + 1]) if "--out" in argv else os.path.abspath("renders/ingredients")
FRAMES, RES, SAMPLES = 12, 320, 64

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)

def mat(name, **kw):
    m = bpy.data.materials.new(name)
    n = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        n.inputs[k].default_value = v
    return m, n

def bumpy(m, n, scale, strength, coloured=None):
    """Fine surface texture (pores, grain); optionally streaks of a second colour."""
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value = scale; tex.inputs["Detail"].default_value = 6
    b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = strength
    nt.links.new(tex.outputs["Fac"], b.inputs["Height"]); nt.links.new(b.outputs[0], n.inputs["Normal"])
    if coloured:
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = coloured
        nt.links.new(tex.outputs["Fac"], ramp.inputs[0]); nt.links.new(ramp.outputs[0], n.inputs["Base Color"])

def two_sided(m, n, inner):
    """Peel and shavings: the inside face is pale pith / fresh-cut wood."""
    nt = m.node_tree
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs[6].default_value = n.inputs["Base Color"].default_value
    mix.inputs[7].default_value = inner
    nt.links.new(geo.outputs["Backfacing"], mix.inputs[0]); nt.links.new(mix.outputs[2], n.inputs["Base Color"])

def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return o

def solidify(o, t):
    m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = t; m.offset = 0

def grid(nu, nv, fn):
    """Surface from a function (u, v) -> point, u and v in [0, 1]."""
    bm = bmesh.new()
    vs = [[bm.verts.new(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    return bm

# ---------------------------------------------------------------- the fragments (unit ~ 0.03 m, the camera frames each)
def gradient_v(m, n, low, high, attr="v"):
    """Colour along the fragment: pale at the base, deep at the edge (stored per vertex as a UV)."""
    nt = m.node_tree
    uv = nt.nodes.new("ShaderNodeUVMap")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(uv.outputs[0], sep.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = low, high
    ramp.color_ramp.elements[0].position = 0.05
    nt.links.new(sep.outputs[1], ramp.inputs[0])
    # fine veins running along the petal
    wave = nt.nodes.new("ShaderNodeTexWave"); wave.inputs["Scale"].default_value = 18; wave.inputs["Distortion"].default_value = 4
    wave.bands_direction = "X"
    nt.links.new(uv.outputs[0], wave.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"; mix.inputs[0].default_value = 0.12
    nt.links.new(ramp.outputs[0], mix.inputs[6]); nt.links.new(wave.outputs["Color"], mix.inputs[7])
    nt.links.new(mix.outputs[2], n.inputs["Base Color"])
    b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = 0.06
    nt.links.new(wave.outputs["Fac"], b.inputs["Height"]); nt.links.new(b.outputs[0], n.inputs["Normal"])

def grid_uv(o, nu, nv):
    uvl = o.data.uv_layers.new()
    for poly in o.data.polygons:
        for li in poly.loop_indices:
            vi = o.data.loops[li].vertex_index
            uvl.data[li].uv = ((vi // (nv + 1)) / nu, (vi % (nv + 1)) / nv)

def petal():
    m, n = mat("Petal", **{"Roughness": 0.75, "Subsurface Weight": 0.6, "Subsurface Radius": (0.006, 0.0015, 0.0015),
                           "Sheen Weight": 1.0, "Sheen Roughness": 0.35, "Sheen Tint": srgb("#F7D2DA")})
    gradient_v(m, n, srgb("#F1D9C9"), srgb("#B8395C"))
    def f(u, v):
        a = (u - 0.5) * math.pi * 0.98               # angle across the petal
        v = v * 0.96                                  # stop short of a degenerate tip: the top stays broad
        r = 0.017 * v ** 0.5 * max(0.0, 1 - v ** 6) ** 0.5 + 0.0008
        x, y = math.sin(a) * r * 1.25, -0.012 + v * 0.026 + 0.004 * v ** 4 * math.cos(a)
        z = 0.006 * (x / 0.02) ** 2 + 0.003 * v * v - 0.0025 * math.sin(math.pi * v)
        z += 0.0014 * math.sin(u * math.pi * 7 + 1.3) * v ** 2.5      # a ruffled rim
        z += 0.0015 * noise.noise(Vector((u * 2.2, v * 2.2, 0.5)))
        return (x, y, z)
    o = mesh_obj("petal", grid(48, 48, f)); grid_uv(o, 48, 48); o.data.materials.append(m); solidify(o, 0.00025)
    return o

def peel():
    """A curved piece of bergamot zest: a patch of a sphere, dimpled outside, white pith inside."""
    m, n = mat("Peel", **{"Base Color": srgb("#D2C846"), "Roughness": 0.38, "Coat Weight": 0.3, "Subsurface Weight": 0.1})
    bumpy(m, n, 3200, 0.7, (srgb("#B4B436"), srgb("#E0D457")))
    two_sided(m, n, srgb("#F3EAD2"))
    def f(u, v):
        t = (v - 0.5) * 2
        th = (u - 0.5) * 1.9 * math.sqrt(max(0.0, 1 - 0.92 * t * t))   # an oval of peel, not a rectangle
        ph = t * 0.42
        R = 0.015 * (1 + 0.05 * noise.noise(Vector((u * 3, v * 3, 2))))
        edge = 1
        return (math.sin(th) * math.cos(ph) * R * edge, math.cos(th) * math.cos(ph) * R - 0.018, math.sin(ph) * R)
    o = mesh_obj("peel", grid(48, 24, f)); o.data.materials.append(m); solidify(o, 0.0022)
    return o

def wood():
    """A curl of sandalwood shaving with grain running along it."""
    m, n = mat("Wood", **{"Roughness": 0.7})
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave"); wave.inputs["Scale"].default_value = 260; wave.inputs["Distortion"].default_value = 3
    wave.inputs["Detail"].default_value = 4
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = srgb("#B98D62"), srgb("#D6B48A")
    nt.links.new(wave.outputs["Fac"], ramp.inputs[0]); nt.links.new(ramp.outputs[0], n.inputs["Base Color"])
    def f(u, v):  # a strip curled into a loose spiral
        t = u * math.pi * 1.7
        R = 0.011 - 0.0045 * u
        w = (v - 0.5) * 0.011 * (1 - 0.3 * u)
        return (math.cos(t) * R, math.sin(t) * R, w + u * 0.007 - 0.0035)
    o = mesh_obj("wood", grid(90, 8, f)); o.data.materials.append(m); solidify(o, 0.0005)
    return o

def berry():
    m, n = mat("Pepper", **{"Base Color": srgb("#B8343F"), "Roughness": 0.3, "Coat Weight": 0.4})
    bumpy(m, n, 90, 0.3)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=0.0045)
    for v in bm.verts:
        v.co *= 1 + 0.06 * noise.noise(v.co * 400)
    o = mesh_obj("berry", bm); o.data.materials.append(m)
    return o

def amber():
    """A smooth pebble of resin that glows when the light passes through."""
    m, n = mat("Amber", **{"Base Color": srgb("#F0A640"), "Transmission Weight": 1.0, "Roughness": 0.12, "IOR": 1.54, "Coat Weight": 0.3})
    a = m.node_tree.nodes.new("ShaderNodeVolumeAbsorption")
    a.inputs["Color"].default_value = srgb("#E48A2A"); a.inputs["Density"].default_value = 45
    m.node_tree.links.new(a.outputs[0], m.node_tree.nodes["Material Output"].inputs["Volume"])
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=0.008)
    for v in bm.verts:
        v.co = Vector((v.co.x * 1.25, v.co.y, v.co.z * 0.75)) * (1 + 0.3 * noise.noise(v.co * 70) + 0.08 * noise.noise(v.co * 260))
    o = mesh_obj("amber", bm); o.data.materials.append(m)
    return o

pieces = {
    "petal": petal(),
    "peel": peel(),
    "berry": berry(),
    "wood": wood(),
    "amber": amber(),
}

# ---------------------------------------------------------------- light, camera, render
sun = bpy.data.lights.new("Sun", "SUN"); sun.energy = 4.0; sun.angle = math.radians(2); sun.color = (1.0, 0.94, 0.86)
so = bpy.data.objects.new("Sun", sun); scene.collection.objects.link(so)
so.rotation_euler = Vector((-0.6, -0.5, 0.65)).to_track_quat("Z", "Y").to_euler()
world = bpy.data.worlds.new("Room"); scene.world = world
world.node_tree.nodes["Background"].inputs["Color"].default_value = srgb("#D8C6B0")
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
cam = bpy.data.cameras.new("Cam"); cam.type = "ORTHO"; cam.ortho_scale = 0.042
co = bpy.data.objects.new("Cam", cam); scene.collection.objects.link(co)
co.location = (0, -0.3, 0); co.rotation_euler = (math.radians(90), 0, 0)
scene.camera = co

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for dev in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = dev; prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = "GPU"; break
    except Exception:
        continue
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = RES
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

axis = Vector((0.7, 0.4, 1.0)).normalized()  # a lazy, off-axis tumble
for name, o in pieces.items():
    for other in pieces.values():
        other.hide_render = other is not o
    o.location = (0, 0, 0)
    bpy.context.view_layer.update()
    c = sum((Vector(v) for v in o.bound_box), Vector()) / 8
    for v in o.data.vertices:
        v.co -= c
    base = o.rotation_euler.to_matrix()
    for i in range(FRAMES):
        o.rotation_euler = (Matrix.Rotation(i / FRAMES * math.tau, 3, axis) @ base).to_euler()
        scene.render.filepath = os.path.join(OUT, f"{name}_{i:02d}.png")
        bpy.ops.render.render(write_still=True)
        print("WROTE", scene.render.filepath, flush=True)
