"""Build the flood relief exercise with Blender 4.5. Run from the project root."""

import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 36
scene.cycles.use_denoising = True
scene.render.resolution_x = 1500
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new("Sky")
scene.world.color = (0.29, 0.36, 0.46)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
materials = {}


def finish(o, c, bevel=0):
    if c not in materials:
        m = bpy.data.materials.new(c)
        m.diffuse_color = tuple(
            (int(c[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)
        ) + (1,)
        materials[c] = m
    o.data.materials.append(materials[c])
    if bevel:
        mod = o.modifiers.new("Rounded edges", "BEVEL")
        mod.width = bevel
        mod.segments = 3
    return o


white = "fff6dc"
ink = "233333"
orange = "ff5312"
steel = "526668"
grass = "96ab72"
wood = "cf904c"


def box(x, y, z, w, d, h, c, r=0, b=0.035):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    o = bpy.context.object
    o.dimensions = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler.z = r
    return finish(o, c, b)


def post(x, y, z, r, h, c):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=16, radius=r, depth=h, location=(x, y, z)
    )
    return finish(bpy.context.object, c, 0.02)


def sign(x, y, z, text, size):
    bpy.ops.object.text_add(location=(x, y, z), rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object
    o.data.body = text
    o.data.align_x = "CENTER"
    o.data.align_y = "CENTER"
    o.data.size = size
    o.data.extrude = 0.012
    finish(o, white)


def tree(x, y, h):
    post(x, y, h * 0.3, 0.12, h * 0.6, wood)
    for i in range(3):
        bpy.ops.mesh.primitive_ico_sphere_add(
            subdivisions=2,
            radius=h * (0.31 - i * 0.04),
            location=(
                x + random.uniform(-0.34, 0.34),
                y + random.uniform(-0.35, 0.35),
                h * (0.65 + i * 0.104),
            ),
        )
        finish(bpy.context.object, ["34634c", "537c47", "71924a"][i])


def crate(x, y, z):
    box(x, y, z + 0.38, 0.8, 0.75, 0.76, wood)
    box(x, y, z + 0.4, 0.135, 0.77, 0.78, "ffcf84")
    box(x + 0.19, y - 0.38, z + 0.5, 0.21, 0.02, 0.13, white)


# Flood channel, raised banks and a footbridge
box(0, 0, -0.48, 50, 55, 0.6, "488fa0")
for i in range(210):
    x = random.uniform(-12, 12)
    y = random.uniform(-12, 12)
    box(
        x,
        y,
        -0.17,
        random.uniform(0.14, 0.94),
        0.038,
        0.018,
        random.choice(["85bfc4", "68a6b6", "347c8c"]),
        b=0,
    )
for side in (-1, 1):
    box(side * 10, 0, -0.28, 14, 15, 0.55, "afbd8b", b=0.23)
    box(side * 10, 0, -0.41, 14.5, 15.5, 0.5, "937754", b=0.17)
    for i in range(18):
        x = side * random.uniform(2.75, 3.3)
        y = random.uniform(-7, 7)
        if abs(y + 1 - x / 3) > 1.4:
            bpy.ops.mesh.primitive_ico_sphere_add(
                subdivisions=1,
                radius=random.uniform(0.13, 0.42),
                location=(x, y, -0.07),
            )
            finish(bpy.context.object, "77826b")
angle = math.atan2(4, 12)
box(0, -1, 0.01, 19, 2.4, 0.05, "d9c59d", angle)
for i in range(-12, 13):
    x = i * 0.29
    box(
        x,
        -1 + x / 3,
        0.065,
        0.293,
        2.45,
        0.085,
        "a87950" if i % 2 else "b58860",
        angle,
        b=0.01,
    )
for side in (-1, 1):
    for i in range(-4, 5):
        x = i * 0.85
        post(x, -1 + x / 3 + side * 1.25, 0.24, 0.07, 0.92, ink)
    box(0, -1 + side * 1.25, 0.7, 7.5, 0.085, 0.085, "f7b944", angle)


def tent(x, y, c):
    box(x, y, 0.6, 3, 2.55, 1.2, c)
    for side in (-1, 1):
        roof = box(x + side * 0.8, y, 1.64, 1.94, 2.85, 0.105, c)
        roof.rotation_euler.y = side * 0.52
        box(x + side * 0.91, y - 1.29, 0.57, 0.58, 0.035, 0.5, steel)
    box(x, y - 1.3, 0.52, 0.88, 0.055, 1.08, ink)
    for offset in (-1.45, 1.45):
        post(x + offset, y - 1.34, 0.63, 0.04, 1.34, steel)


for x, y in [(-8.8, 4.4), (-5.4, 4.4), (-6.6, 1.1), (-8, -6.05)]:
    tent(x, y, white)
box(-6.6, -0.35, 1.65, 3.55, 0.15, 0.74, ink)
sign(-6.6, -0.44, 1.65, "RIVER CAMP", 0.425)
for x, y in [(5, -5), (8.4, -5)]:
    tent(x, y, "e5b762")
box(6.7, -6.47, 1.6, 3.5, 0.15, 0.74, ink)
sign(6.7, -6.57, 1.6, "HILL CAMP", 0.46)
box(6.7, 4.65, 1.34, 5.7, 3.22, 2.68, "8c9890")
for i in range(17):
    box(4 + i * 0.34, 4.65, 2.76, 0.32, 3.6, 0.18, steel)
box(6.7, 2.85, 2.5, 5.8, 0.25, 0.85, orange)
sign(6.7, 2.7, 2.5, "WAREHOUSE", 0.58)
box(6.4, 3, 1, 3.5, 0.15, 2, ink)
for x, y, z in [
    (4.6, 2.55, 0),
    (5.45, 2.55, 0),
    (4.75, 2.55, 0.76),
    (8.1, 2.6, 0),
    (8.96, 2.6, 0),
    (8.3, 2.6, 0.76),
    (-4.4, 0.75, 0),
    (-4.6, 1.62, 0),
    (4, -3.3, 0),
]:
    crate(x, y, z)
for x, y in [
    (-10, 0),
    (-4, 6),
    (4, 7),
    (9.7, 1),
    (10, -3),
    (-10, -6),
    (-4, -6),
    (9, 7),
    (-10, 7),
]:
    tree(x, y, random.uniform(2.1, 3.2))
for x, y in [(-4, -3.6), (3.7, 1.65), (-9, 1.45)]:
    post(x, y, 1.55, 0.045, 3.1, ink)
    box(x + 0.6, y, 2.75, 1.2, 0.055, 0.64, orange)
for x, y in [(-0.3, 5.3), (1.1, -6.2)]:
    box(x, y, 0.06, 0.97, 2.22, 0.39, orange, b=0.19)
    box(x, y, 0.26, 0.68, 1.87, 0.08, ink, b=0.04)
    for d in (-0.54, 0.54):
        box(x, y + d, 0.36, 0.9, 0.25, 0.08, wood)


def field_mesh():
    """Bake evaluated world-space triangles into compact millimetre coordinates."""
    import gzip
    import struct

    # Add depth behind the original fixed-camera crop for the orbit view.
    for side in (-1, 1):
        for i in range(9):
            tree(
                side * random.uniform(11.4, 16),
                random.uniform(-7, 7),
                random.uniform(2, 4),
            )
    # Relief truck beside the warehouse, parked clear of the footbridge.
    box(10.5, 0.7, 0.88, 1.5, 2.35, 1.42, white, b=0.11)
    box(10.5, -1.1, 0.73, 1.5, 1.2, 1.1, orange, b=0.12)
    box(10.5, -1.68, 0.94, 1.24, 0.08, 0.45, ink)
    box(10.5, -1.75, 0.34, 1.6, 0.14, 0.16, steel)
    for side in (-1, 1):
        box(10.5 + side * 0.52, -1.72, 0.54, 0.25, 0.06, 0.14, white)
        box(10.5 + side * 0.76, 0.65, 0.97, 0.04, 2.2, 0.24, orange)
        for y in (-1.1, 1.23):
            wheel = post(10.5 + side * 0.73, y, 0.31, 0.32, 0.19, ink)
            wheel.rotation_euler.y = math.pi / 2
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    data = bytearray()
    for obj in scene.objects:
        if obj.type not in {"MESH", "FONT"}:
            continue
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        color = bytes.fromhex(obj.data.materials[0].name)
        points = []
        for vertex in mesh.vertices:
            x, y, z = obj.matrix_world @ vertex.co
            points.append(
                struct.pack("<hhh", round(x * 1000), round(z * 1000), round(-y * 1000))
            )
        for triangle in mesh.loop_triangles:
            data.extend(color)
            for index in triangle.vertices:
                data.extend(points[index])
        evaluated.to_mesh_clear()
    print("Blender objects", len(scene.objects), "triangles", len(data) // 21)
    Path("public/field.mesh").write_bytes(gzip.compress(data, compresslevel=6, mtime=0))


if __name__ == "__main__":
    import sys

    if "--mesh" in sys.argv:
        field_mesh()
        raise SystemExit(0)

bpy.ops.object.light_add(type="SUN", rotation=(0.52, -0.82, -0.28))
sun = bpy.context.object
sun.data.energy = 3.1
sun.data.color = (1, 0.78, 0.52)
sun.data.angle = 0.19

# Broad reflected sky and warm, soft foreground illumination.
for xyz, power, size, tint in [
    ((-6, -6, 12), 1050, 9, (1, 0.88, 0.73)),
    ((4, 8, 6), 1700, 8, (0.59, 0.81, 1)),
    ((10, -4, 8), 540, 9, (0.75, 0.86, 1)),
]:
    bpy.ops.object.light_add(type="AREA", location=xyz)
    lamp = bpy.context.object
    lamp.rotation_euler = (-Vector(xyz)).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy = power
    lamp.data.color = tint
    lamp.data.shape = "DISK"
    lamp.data.size = size

for color, m in materials.items():
    water = color == "488fa0"
    metal = color in (ink, steel)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    link = m.node_tree.links.new
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = m.diffuse_color
    shader.inputs["Metallic"].default_value = 0.54 if metal else 0
    coords = nodes.new("ShaderNodeTexCoord")
    scaling = nodes.new("ShaderNodeVectorMath")
    scaling.operation = "MULTIPLY"
    scaling.inputs[1].default_value = (
        (0.44, 1.85, 1) if water or color in ("a87950", "b58860", wood) else (1, 1, 1)
    )
    link(coords.outputs["Object"], scaling.inputs[0])
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.5 if water else 22 if color == white else 6
    noise.inputs["Detail"].default_value = 4
    link(scaling.outputs[0], noise.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.38 if water else 0.24
    bump.inputs["Distance"].default_value = 0.095 if water else 0.025
    link(noise.outputs["Fac"], bump.inputs["Height"])
    link(bump.outputs["Normal"], shader.inputs["Normal"])
    rough = nodes.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.08 if water else 0.35
    rough.inputs["To Max"].default_value = 0.31 if water else 0.85
    link(noise.outputs["Fac"], rough.inputs["Value"])
    link(rough.outputs["Result"], shader.inputs["Roughness"])
    ramp = nodes.new("ShaderNodeValToRGB")
    for idx, gain in enumerate((0.36, 1.42) if water else (0.55, 1.23)):
        ramp.color_ramp.elements[idx].color = tuple(
            v * gain for v in m.diffuse_color[:3]
        ) + (1,)
    link(noise.outputs["Fac"], ramp.inputs[0])
    link(ramp.outputs[0], shader.inputs["Base Color"])
bpy.ops.object.camera_add(location=(0, -22, 18.6))
cam = bpy.context.object
cam.rotation_euler = (
    (Vector((0, 0, 0.6)) - cam.location).to_track_quat("-Z", "Y").to_euler()
)
cam.data.type = "ORTHO"
cam.data.ortho_scale = 21
scene.camera = cam
scene.render.filepath = str(Path("public/venue.webp").resolve())
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 91
bpy.ops.render.render(write_still=True)
