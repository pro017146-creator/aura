# AURA bottle: procedural model -> public/models/bottle.glb (Draco).
# Run: npm run bottle
import bpy, bmesh, os, math

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models", "bottle.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)


def box(name, w, h, d, y0, bevel, bulge, seg=5):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.name = name
    o.scale = (w, d, h)  # Blender Z-up; glTF exporter converts to Y-up
    o.location = (0, 0, y0 + h / 2)
    bpy.ops.object.transform_apply(scale=True, location=True)
    # Lens-like front/back: the swell is what magnifies the text behind the bottle
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=20, use_grid_fill=True)
    zc = y0 + h / 2
    for v in bm.verts:
        u, k = v.co.x / (w / 2), (v.co.z - zc) / (h / 2)
        v.co.y *= 1 + bulge * max(0.0, 1 - u * u) * max(0.0, 1 - k * k)
    bm.to_mesh(o.data)
    bm.free()
    m = o.modifiers.new("bevel", "BEVEL")
    m.width, m.segments, m.harden_normals = bevel, seg, True
    m.limit_method = "ANGLE"
    bpy.ops.object.shade_smooth()
    return o


def cyl(name, r, h, z0, bevel, verts=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=(0, 0, z0 + h / 2))
    o = bpy.context.object
    o.name = name
    m = o.modifiers.new("bevel", "BEVEL")
    m.width, m.segments, m.harden_normals = bevel, 4, True
    m.limit_method = "ANGLE"
    bpy.ops.object.shade_smooth()
    return o


def mat(o, name, color, rough=0.1, metal=0.0):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes["Principled BSDF"] if m.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
    o.data.materials.append(m)


# Glass: wide, shallow slab with a heavy base (the liquid floats above 0.16 of solid glass)
W, H, D = 0.92, 1.18, 0.46
glass = box("Glass", W, H, D, 0.0, 0.07, 0.45)
mat(glass, "glass", (1, 1, 1), 0.05)

liquid = box("Liquid", W - 0.16, 0.78, D - 0.14, 0.16, 0.05, 0.4)
mat(liquid, "liquid", (0.91, 0.62, 0.48), 0.2)

neck = cyl("Neck", 0.085, 0.08, H, 0.01)
mat(neck, "glass", (1, 1, 1), 0.05)

collar = cyl("Collar", 0.13, 0.035, H + 0.06, 0.008)
mat(collar, "metal", (0.78, 0.74, 0.68), 0.32, 1.0)

cap = cyl("Cap", 0.19, 0.42, H + 0.095, 0.02, verts=96)
mat(cap, "metal", (0.78, 0.74, 0.68), 0.32, 1.0)

# Engraving: letter-spaced AURA, frosted, sits just proud of the front face
bpy.ops.object.text_add(location=(0, -D / 2 - 0.0015, 0.08))
t = bpy.context.object
t.name = "Engrave"
t.data.body = "A U R A"
t.data.align_x = "CENTER"
t.data.size = 0.075
t.data.extrude = 0.0012
t.rotation_euler = (math.radians(90), 0, 0)
bpy.ops.object.convert(target="MESH")
mat(t, "engrave", (1, 1, 1), 0.6)

for o in bpy.data.objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = glass
bpy.ops.object.convert(target="MESH")  # apply bevels

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_apply=True,
)
print("WROTE", OUT, os.path.getsize(OUT))
