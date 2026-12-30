"""Build the offline venue with Blender 4.5. Run from the project root."""

import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = 1500
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new("Sky")
scene.world.color = (0.68, 0.76, 0.86)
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


box(0, 0, -0.31, 45, 46, 0.55, "e6d6b9")
# Paved diagonal lane
angle = math.atan2(4, 12)
box(0, -1, -0.025, 32, 2.95, 0.05, "bec2b5", angle)
for side in (-1, 1):
    box(0, -1 + side * 1.46, 0.01, 32, 0.08, 0.025, white, angle)
for y in (-8, 8):
    box(0, y, -0.055, 40, 5, 0.15, grass)
for x, y in [
    (-10, -4),
    (-9, 4),
    (-7, 6),
    (-4, 5),
    (1, 7),
    (10, 4),
    (9, -4),
    (6, -5),
    (-3, -7),
    (0, -8),
    (3, -7),
    (-8, -8),
    (10, 9),
    (-1, 8),
]:
    tree(x, y, random.uniform(2.1, 3.7))
# Gate truss, striped awning and turnstiles
for x in (-8, -4):
    for y in (-1.15, 0.35):
        box(x, y, 1.55, 0.23, 0.23, 3.1, steel)
        box(x, y, 0.36, 0.48, 0.48, 0.72, ink)
box(-6, -0.4, 3.2, 4.65, 2, 0.26, white)
box(-6, -1.41, 2.94, 4.62, 0.23, 0.95, ink)
sign(-6, -1.55, 2.94, "GATE 3", 0.72)
for i in range(9):
    box(-8 + i * 0.5, -0.4, 3.36, 0.49, 1.95, 0.09, orange if i % 2 == 0 else white)
for x in (-7.5, -6.5, -5.5, -4.5):
    box(x, -0.7, 0.47, 0.36, 1.3, 0.94, steel)
    box(x, -0.7, 0.98, 0.4, 1.32, 0.1, orange)
for i in range(5):
    box(-9.9 + i * 1.3, 0.9, 0.55, 1.22, 0.14, 1.1, white)
    box(-9.9 + i * 1.3, 0.9, 0.7, 1.22, 0.16, 0.24, orange)
# Depot loading bay
box(6, 4.3, 1.53, 5.6, 3.9, 3.06, "92a196")
for i in range(16):
    box(3.38 + i * 0.35, 4.3, 3.17, 0.32, 4.23, 0.23, steel)
box(6, 2.17, 3.04, 5.9, 0.33, 0.84, orange)
sign(6, 1.99, 3.04, "SUPPLIES", 0.63)
box(5.53, 2.3, 1.2, 3.2, 0.14, 2.4, ink)
for i in range(4):
    box(5.53, 2.18, 2.33 - i * 0.15, 3.24, 0.14, 0.13, "82908b")
for x, y, z in [
    (4.5, 1.9, 0),
    (5.4, 1.9, 0),
    (4.55, 1.9, 0.76),
    (7.8, 1.4, 0),
    (8.65, 1.4, 0),
    (8.1, 1.4, 0.76),
    (8.6, 0.5, 0),
]:
    crate(x, y, z)
for x, y in [(-3, -4.5), (2, -3.4), (3, -3.4), (8, -1.45), (-1, 1.45), (0, 1.75)]:
    box(x, y, 0.055, 0.46, 0.46, 0.11, ink)
    bpy.ops.mesh.primitive_cone_add(
        vertices=16, radius1=0.21, radius2=0.05, depth=0.58, location=(x, y, 0.4)
    )
    finish(bpy.context.object, orange)
    post(x, y, 0.43, 0.139, 0.09, white)
for x, y in [(-1.3, 4), (1, 4), (-6, -6), (5, -6)]:
    for i in range(4):
        box(x, y + i * 0.15, 0.5, 1.9, 0.13, 0.11, wood)
    for off in (-0.7, 0.7):
        box(x + off, y + 0.23, 0.24, 0.1, 0.59, 0.48, ink)
for x, y in [(-2.9, 1), (2.4, 2.9), (8, -3), (-9.2, -2.6)]:
    post(x, y, 1.32, 0.046, 2.64, ink)
    post(x, y, 2.7, 0.24, 0.21, white)
    post(x, y, 2.84, 0.3, 0.09, ink)
bpy.ops.object.light_add(type="SUN", rotation=(0.45, -0.54, -0.3))
sun = bpy.context.object
sun.data.energy = 3.6
sun.data.angle = 0.14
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
