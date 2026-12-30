"""Flood valley | Blender 4.2+. Run from the text editor or with blender -b -P.
Builds a new scene. Pass -- --site to create the offline web assets as well.
"""

import gzip
import itertools
import json
import math
import random
import struct
import sys
from math import cos, exp, hypot, pi, sin
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

PREVIEW_MODE = True
SHOW_ROUTE_OVERLAY = False
# Optional local Poly Haven CC0 environment. Leave blank for the procedural sky.
HDRI = ""
# Optional local base color maps, e.g. {"Timber": "/path/wood_diffuse.jpg"}
CC0_TEXTURES = {}
SITE = "--site" in sys.argv
OUT = Path(bpy.path.abspath("//")) if bpy.data.filepath else Path.cwd()
random.seed(42)
r = random.uniform
s = bpy.data.scenes.new("Flood valley")
bpy.context.window.scene = s
s.unit_settings.system = "METRIC"
s.unit_settings.scale_length = 1
s.render.engine = "CYCLES"
s.cycles.samples = 64 if PREVIEW_MODE else 256
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.025
s.cycles.use_denoising = True
s.cycles.denoiser = "OPENIMAGEDENOISE"
s.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
s.cycles.max_bounces = 5
s.cycles.device = "CPU"
for backend in ("OPTIX", "CUDA"):
    try:
        pref = bpy.context.preferences.addons["cycles"].preferences
        pref.compute_device_type = backend
        pref.get_devices()
        if any(d.type == backend for d in pref.devices):
            for d in pref.devices:
                d.use = d.type == backend
            s.cycles.device = "GPU"
            print("Cycles", backend)
            break
    except (TypeError, RuntimeError, KeyError):
        pass
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = 0.45
s.render.resolution_x, s.render.resolution_y = (
    (1280, 720) if PREVIEW_MODE else (1920, 1080)
)
s.render.resolution_percentage = 100
C = {}
for name in [
    "Terrain",
    "Water",
    "Architecture",
    "Bridge",
    "Vehicles",
    "Characters",
    "Props",
    "Vegetation",
    "Signage",
    "Lighting_Cameras",
    "Route_Overlay",
]:
    C[name] = bpy.data.collections.new(name)
    s.collection.children.link(C[name])
C["Route_Overlay"].hide_render = C[
    "Route_Overlay"
].hide_viewport = not SHOW_ROUTE_OVERLAY
layer = "Terrain"


# All coordinates in metres, Z up.
def clamp(t):
    return max(0, min(1, t))


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def channel(y):
    return 0.72 * sin(y * 0.19) + 0.26 * sin(y * 0.31)


def bank(x, y):
    return abs(x - channel(y)) - 5.12 - 0.29 * sin(y * 0.42)


def road(x, y):
    west = abs(y + 0.045 * max(0, -x - 6) ** 2)
    if x < 6:
        return west
    return min(
        abs(y) + max(0, x - 8),
        abs(x - 6 - 5.8 * (1 - exp(-abs(y) * 0.27)))
        + max(0, abs(y) - (6 if y > 0 else 5)),
    )


def terrain_height(x, y):
    d = bank(x, y)
    a = road(x, y)
    hill = (
        smooth((x - 5) / 4)
        * smooth((-y - 1) / 5)
        * smooth((23 - x) / 6)
        * smooth((21 + y) / 6)
    )
    wave = (
        0.13 * sin(0.61 * x + 0.19 * y)
        + 0.09 * cos(y * 0.75)
        + 0.04 * sin(1.7 * x) * cos(1.32 * y)
    )
    pad = max(
        smooth((abs(y) - 3) / 2)
        * smooth((18 - abs(y)) / 3)
        * smooth((abs(x) - 6) / 2)
        * smooth((20 - abs(x)) / 3),
        smooth((2.6 - abs(y)) / 0.6),
    )
    z = 1.39 + hill * 0.96 + wave * (1 - pad)
    z -= 0.064 * exp(-(((a - 0.84) / 0.23) ** 2)) * smooth((abs(x) - 6) / 2)
    z += smooth((hypot(x, y) - 20) / 34) * (4 + 2 * sin(x * 0.2) * cos(y * 0.17))
    return (-1.24 + 0.19 * cos(x * 1.3 + y * 0.3)) * (
        1 - smooth((d + 1.22) / 2.5)
    ) + z * smooth((d + 1.22) / 2.5)


H = terrain_height


def rgba(code):
    return tuple((int(code[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)


def ramp(nodes, links, value, a, b, lo=0.16, hi=0.82):
    t = nodes.new("ShaderNodeValToRGB")
    t.color_ramp.elements[0].position = lo
    t.color_ramp.elements[1].position = hi
    t.color_ramp.elements[0].color = a
    t.color_ramp.elements[1].color = b
    links.new(value, t.inputs[0])
    return t.outputs[0]


def mat(name, hexcode, rough=0.75, metal=0, kind="grain"):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = rgba(hexcode)
    m.roughness = rough
    m.metallic = metal
    n = m.node_tree.nodes
    l = m.node_tree.links
    p = n.get("Principled BSDF")

    def val(key, v):
        p.inputs[key].default_value = v

    val("Roughness", rough)
    val("Metallic", metal)
    c = m.diffuse_color
    coords = n.new("ShaderNodeTexCoord")
    v = n.new("ShaderNodeVectorMath")
    v.operation = "MULTIPLY"
    v.inputs[1].default_value = {
        "wood": (2, 16, 5),
        "steel": (3, 3, 0.28),
        "water": (3, 0.6, 1),
    }.get(kind, (1, 1, 1))
    l.new(coords.outputs["Object"], v.inputs[0])
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = {
        "cloth": 95,
        "soil": 2.2,
        "wood": 2,
        "water": 2.7,
    }.get(kind, 6)
    noise.inputs["Detail"].default_value = 5
    l.new(v.outputs[0], noise.inputs[0])
    f = noise.outputs[0]

    def tint(k):
        return tuple(min(1, q * k) for q in c[:3]) + (1,)

    color = ramp(n, l, f, tint(0.44), tint(1.4))
    if name in CC0_TEXTURES:
        tex = n.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(CC0_TEXTURES[name], check_existing=True)
        color = tex.outputs["Color"]
    geo = n.new("ShaderNodeNewGeometry")
    z = n.new("ShaderNodeSeparateXYZ")
    l.new(geo.outputs["Position"], z.inputs[0])

    def mult(a, b):
        mix = n.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        l.new(a, mix.inputs[1])
        l.new(b, mix.inputs[2])
        return mix.outputs[0]

    if kind == "steel":
        rust = ramp(n, l, f, (0, 0, 0, 1), (1, 1, 1, 1), 0.57, 0.72)
        mix = n.new("ShaderNodeMixRGB")
        l.new(rust, mix.inputs[0])
        l.new(color, mix.inputs[1])
        mix.inputs[2].default_value = rgba("88472d")
        color = mix.outputs[0]
        l.new(
            ramp(n, l, f, (0.85,) * 4, (0, 0, 0, 1), 0.57, 0.72), p.inputs["Metallic"]
        )
        l.new(
            ramp(n, l, f, (0.38,) * 4, (0.88,) * 4, 0.57, 0.72), p.inputs["Roughness"]
        )
    if kind in ("wood", "steel", "cloth"):
        h = n.new("ShaderNodeMath")
        h.operation = "SUBTRACT"
        h.inputs[1].default_value = 0 if kind == "wood" else 1.35
        l.new(z.outputs[2], h.inputs[0])
        color = mult(
            color,
            ramp(n, l, h.outputs[0], (0.36, 0.32, 0.28, 1), (1, 1, 1, 1), 0.01, 0.8),
        )
    if kind == "cloth":
        val("Subsurface Weight", 0.06)
    if kind == "soil" and rough < 0.3:
        val("Coat Weight", 0.36)
    if kind == "leaf":
        val("Subsurface Weight", 0.08)
        val("Transmission Weight", 0.035)
    if kind == "water":
        val("IOR", 1.333)
        val("Transmission Weight", 0.15)
        vor = n.new("ShaderNodeTexVoronoi")
        l.new(v.outputs[0], vor.inputs[0])
        vor.inputs["Scale"].default_value = 3.5
        f = mult(f, vor.outputs["Distance"])
        out = n.get("Material Output")
        absorption = n.new("ShaderNodeVolumeAbsorption")
        absorption.inputs["Density"].default_value = 0.32
        absorption.inputs["Color"].default_value = rgba("737050")
        l.new(absorption.outputs[0], out.inputs["Volume"])
    else:
        ao = n.new("ShaderNodeAmbientOcclusion")
        ao.inputs["Distance"].default_value = 0.85
        ao.samples = 3
        color = mult(
            color,
            ramp(
                n, l, ao.outputs["AO"], (0.39, 0.34, 0.32, 1), (1, 1, 1, 1), 0.05, 0.94
            ),
        )
    bump = n.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.07 if kind in ("soil", "water") else 0.013
    bump.inputs["Strength"].default_value = 0.11 if kind == "water" else 0.26
    l.new(f, bump.inputs["Height"])
    l.new(bump.outputs[0], p.inputs["Normal"])
    l.new(color, p.inputs["Base Color"])
    return m


wood = mat("Timber", "886043", 0.72, 0, "wood")
planks = [
    mat("Oak" + str(i), c, 0.68, 0, "wood")
    for i, c in enumerate(["947152", "ab8969", "79593e"])
]
steel = mat("Galvanized", "78838a", 0.43, 0.85, "steel")
rust = mat("Oxide", "9e5433", 0.59, 0.6, "steel")
iron = mat("Hardware", "404441", 0.38, 0.68)
dark = mat("Rubber", "202525", 0.68)
white = mat("Whitewash", "ddd5bc", 0.7, 0, "wood")
ivory = mat("Relief canvas", "eee3c7", 0.9, 0, "cloth")
ochre = mat("Hill canvas", "cfa060", 0.88, 0, "cloth")
red = mat("Signal cloth", "da3222", 0.85, 0, "cloth")
orange = mat("Rescue PVC", "fe5212", 0.34)
kraft = mat("Kraft", "b8844c", 0.86)
tape = mat("Packing tape", "e4bb83", 0.24)
bag = mat("Hessian", "9c906d", 0.89, 0, "cloth")
olive = mat("Jerry cans", "555b3d")
water = mat("Silt water", "514f3d", 0.08, 0, "water")
foam = mat("Foam", "d7d5bd", 0.58)
pool = mat("Standing rain", "564933", 0.04)
mud = mat("Silt", "49362a", 0.16, 0, "soil")
track = mat("Gravel", "92775b", 0.74, 0, "soil")
moss = mat("Sage", "77794a", 0.87, 0, "soil")
earth = mat("Clay", "756246", 0.9, 0, "soil")
rock = mat("Wet shale", "544f45", 0.27)
forest = [
    mat("Leaf" + str(i), c, 0.8, 0, "leaf")
    for i, c in enumerate(["384932", "5b672e", "6d783f", "8b8b42"])
]
glow = mat("Route", "f16522")
bs = glow.node_tree.nodes.get("Principled BSDF")
bs.inputs["Emission Color"].default_value = rgba("ff5416")
bs.inputs["Emission Strength"].default_value = 2

# Mesh primitives. Repeated objects share geometry and planar UVs.
cache = {}


def obj(name, data, pos=(0, 0, 0)):
    o = bpy.data.objects.new(name, data)
    C[layer].objects.link(o)
    o.location = pos
    return o


def mesh(name, verts, faces, m, pos=(0, 0, 0), smooth_shade=False):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.update()
    d.materials.append(m)
    uv = d.uv_layers.new(name="UVMap")
    for poly in d.polygons:
        poly.use_smooth = smooth_shade
        k = max(range(3), key=lambda a: abs(poly.normal[a]))
        for j in poly.loop_indices:
            v = d.vertices[d.loops[j].vertex_index].co
            uv.data[j].uv = (v[(k + 1) % 3], v[(k + 2) % 3])
    return obj(name, d, pos)


def bevel(o, b):
    mod = o.modifiers.new("Edge wear", "BEVEL")
    mod.width = b
    mod.segments = 2
    mod.limit_method = "ANGLE"
    o.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    return o


def box(name, x, y, z, w, d, h, m, b=0.018, rot=0):
    key = (w, d, h, m)
    if key in cache:
        o = obj(name, cache[key], (x, y, z))
    else:
        verts = [
            (i * w / 2, j * d / 2, k * h / 2)
            for k in (-1, 1)
            for j in (-1, 1)
            for i in (-1, 1)
        ]
        o = mesh(
            name,
            verts,
            [
                (0, 2, 3, 1),
                (4, 5, 7, 6),
                (0, 1, 5, 4),
                (2, 6, 7, 3),
                (0, 4, 6, 2),
                (1, 3, 7, 5),
            ],
            m,
            (x, y, z),
        )
        cache[key] = o.data
    o.rotation_euler.z = rot
    return bevel(o, min(b, min(w, d, h) * 0.29)) if b else o


def tube(name, a, b, rad, m, end=None, n=8):
    a, b = Vector(a), Vector(b)
    delta = b - a
    key = ("tube", round(delta.length, 4), rad, end, m, n)
    if key in cache:
        o = obj(name, cache[key], (a + b) / 2)
    else:
        verts = [
            (cos(i * 2 * pi / n) * radius, sin(i * 2 * pi / n) * radius, height)
            for height, radius in [
                (-delta.length / 2, rad),
                (delta.length / 2, end if end is not None else rad),
            ]
            for i in range(n)
        ]
        faces = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [
            tuple(reversed(range(n))),
            tuple(range(n, 2 * n)),
        ]
        o = mesh(name, verts, faces, m, (a + b) / 2, True)
        cache[key] = o.data
    o.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return o


def sheet(name, n, k, fn, m):
    verts = [fn(i / n, j / k) for j in range(k + 1) for i in range(n + 1)]
    faces = [
        (a, a + 1, a + n + 2, a + n + 1)
        for j in range(k)
        for a in range(j * (n + 1), j * (n + 1) + n)
    ]
    return mesh(name, verts, faces, m, smooth_shade=True)


def oval(name, x, y, z, w, d, h, m, jitter=0, n=10):
    key = ("oval", w, d, h, m, jitter, n)
    if key in cache:
        return obj(name, cache[key], (x, y, z))

    def f(u, v):
        a = 2 * pi * u
        t = pi * (v - 0.5)
        q = 1 + jitter * sin(3 * a + v * 7)
        return w * cos(a) * cos(t) * q, d * sin(a) * cos(t) * q, h * sin(t) * q

    o = sheet(name, n, 6, f, m)
    o.location = (x, y, z)
    cache[key] = o.data
    return o


def polyline(name, points, width, m, n=6):
    for a, b in itertools.pairwise(points):
        tube(name, a, b, width, m, n=n)


def rack(x, y, z):
    for a in (-0.42, 0, 0.42):
        box("Skid", x + a, y, z + 0.055, 0.1, 0.93, 0.11, wood)
    for j in range(5):
        box(
            "Pallet",
            x,
            y - 0.4 + j * 0.2,
            z + 0.135,
            1.12,
            0.16,
            0.055,
            planks[1],
            0.01,
        )


def crate(x, y, z):
    box("Relief supplies", x, y, z + 0.29, 0.78, 0.64, 0.58, kraft, 0.025)
    box("Tape", x, y, z + 0.583, 0.105, 0.65, 0.009, tape, 0.002)
    box("Tape", x, y - 0.321, z + 0.5, 0.105, 0.009, 0.16, tape, 0.002)
    box("Label", x + 0.2, y - 0.326, z + 0.32, 0.18, 0.009, 0.102, ivory, 0.002)


def stack(x, y, count=2):
    z = H(x, y)
    rack(x, y, z)
    for j in range(count):
        crate(x, y, z + 0.164 + 0.59 * j)


def sand(x, y, tiers=2):
    z = H(x, y)
    for k in range(tiers):
        o = oval(
            "Sandbag",
            x + 0.045 * k,
            y,
            z + 0.107 + 0.19 * k,
            0.35,
            0.19,
            0.124,
            bag,
            0.08,
        )
        o.rotation_euler.z = r(-0.15, 0.15)


# Riverbed, rolling banks, dirt tracks and ridges.
land = sheet(
    "Valley",
    180,
    180,
    lambda u, v: (60 * u - 30, 60 * v - 30, H(60 * u - 30, 60 * v - 30)),
    moss,
)
# Continuous soil attributes hide the grid and feather the edges of wheel tracks.
soil = moss.copy()
soil.name = "Valley ground"
land.data.materials[0] = soil
attr = land.data.color_attributes.new(name="Soil", type="FLOAT_COLOR", domain="POINT")


def ground_color(x, y, z):
    a = road(x, y)
    rut = exp(-(((a - 0.84) / 0.27) ** 2))
    wet = max(rut, 1 - smooth((z - 0.24) / 0.74))
    gravel = 1 - smooth((a - 1.28 + 0.15 * sin(3 * x + y)) / 0.88)
    patch = smooth(
        (sin(x * 1.23) + cos(y * 1.64) + sin(0.42 * x + y * 0.18) - 0.4) / 1.7
    )

    def blend(c1, c2, q):
        return tuple(a + (b - a) * q for a, b in zip(c1, c2, strict=True))

    rgb = blend(
        blend(
            blend(moss.diffuse_color, earth.diffuse_color, patch),
            track.diffuse_color,
            gravel,
        ),
        mud.diffuse_color,
        wet,
    )
    return (*rgb[:3], 0.84 - 0.68 * wet)


for v in land.data.vertices:
    attr.data[v.index].color = ground_color(*v.co)
nodes = soil.node_tree.nodes
links = soil.node_tree.links
shader = nodes.get("Principled BSDF")
vc = nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Soil"
noise = nodes.get("Noise Texture")
noise.inputs["Scale"].default_value = 3.5
mix = nodes.new("ShaderNodeMixRGB")
mix.blend_type = "MULTIPLY"
mix.inputs[0].default_value = 1
links.new(vc.outputs[0], mix.inputs[1])
links.new(
    ramp(
        nodes,
        links,
        noise.outputs[0],
        (0.24, 0.22, 0.18, 1),
        (1.45, 1.4, 1.26, 1),
        0.25,
        0.77,
    ),
    mix.inputs[2],
)
ao = nodes.get("Ambient Occlusion")
shadow = nodes.new("ShaderNodeMixRGB")
shadow.blend_type = "MULTIPLY"
shadow.inputs[0].default_value = 0.7
links.new(ao.outputs["AO"], shadow.inputs[2])
links.new(mix.outputs[0], shadow.inputs[1])
links.new(shadow.outputs[0], shader.inputs["Base Color"])
links.new(vc.outputs[1], shader.inputs["Roughness"])
shader.inputs["Coat Weight"].default_value = 0.13
# Preserve seeded vegetation layout across terrain material changes.
for poly in land.data.polygons:
    x, y, z = poly.center
    a = road(x, y)
    if (
        z >= 0.38
        and abs(a - 0.84) >= 0.17
        and a >= 1.87 + r(-0.14, 0.14)
        and z >= 0.93
        and poly.normal.z >= 0.87
    ):
        r(-0.4, 0.4)


def ridge(u, v):
    angle = u * 2 * pi
    radius = 28 + 152 * v
    return (
        cos(angle) * radius,
        sin(angle) * radius,
        -1
        + smooth(v * 4)
        * (
            12
            + 7 * cos(9 * angle + v * 4)
            + 3 * sin(23 * angle)
            + v * 28
            + 3 * sin(angle * 38 + v * 19)
        ),
    )


sheet("Valley rim", 132, 19, ridge, forest[0])
layer = "Water"
sheet("Downstream", 12, 100, lambda u, v: (u * 16 - 8, v * 68 - 34, 0), water)


def ring(x, y, rx, ry):
    sheet(
        "Foam",
        16,
        1,
        lambda u, v: (
            x + cos(u * 5.6) * rx * (1 + 0.13 * v),
            y + sin(u * 5.6) * ry * (1 + 0.1 * v),
            0.018 + 0.005 * cos(u * 15),
        ),
        foam,
    )


for side in (-1, 1):
    for _ in range(20):
        y = r(-22, 19)
        sheet(
            "Shore froth",
            8,
            1,
            lambda u, v, side=side, y=y: (
                channel(y + u)
                + side
                * (
                    5.12
                    + 0.29 * sin((y + u) * 0.42)
                    - 0.16
                    + 0.04 * sin(u * 13)
                    + 0.036 * v
                ),
                y + u,
                0.016,
            ),
            foam,
        )
for x, y in [(-8.9, -1.2), (-11, -2), (8.75, -1.3), (9.45, 1.4)]:
    oval("Rain pool", x, y, H(x, y) + 0.013, 0.53, 0.21, 0.009, pool, 0.12)
layer = "Bridge"
for x in (-6.48, 6.48):
    box("Abutment", x, 0, 1.15, 0.64, 4.42, 0.49, rock, 0.04)
    for j in range(4):
        sand(x + (j - 1.5) * 0.55, 2.41)
for y in (-1.7, 0, 1.7):
    box("Stringer", 0, y, 1.15, 13.1, 0.28, 0.42, wood, 0.026)
for x in (-3.8, 3.8):
    for y in (-1.74, 1.74):
        tube(
            "Pile", (x, y, min(-1.48, H(x, y) - 0.25)), (x, y, 1.27), 0.235, wood, n=14
        )
        ring(x, y, 0.28, 0.41)
for i in range(46):
    x = (i - 22.5) * 0.285
    z = 1.431 + 0.08 * cos(x * pi / 13) + r(-0.004, 0.004)
    o = box("Deck", x, 0, z, 0.279, 4.24, 0.157, random.choice(planks), 0.012)
    o.rotation_euler.y = 0.02 * sin(x * 0.24) + r(-0.006, 0.006)
for side in (-1, 1):
    y = side * 2.02
    for i in range(9):
        x = (i - 4) * 1.58
        box("Rail post", x, y, 1.94, 0.145, 0.16, 1.29, wood)
        tube("Bolt", (x, y - 0.1, 2.26), (x, y + 0.1, 2.26), 0.041, iron)
        if i < 8:
            tube("Brace", (x, y, 1.55), (x + 1.58, y, 2.37), 0.052, wood)
    for z in (1.94, 2.5):
        box("Guardrail", 0, y, z, 13, 0.13, 0.12, planks[1])
for side in (-1, 1):
    o = box("Ramp", side * 6.97, 0, 1.425, 1, 4.2, 0.1, wood)
    o.rotation_euler.y = side * 0.14


# Architecture, hand-sewn canvas and signage.
def tent(x, y, m):
    global layer
    layer = "Architecture"
    z = H(x, y)
    for side in (-1, 1):
        sheet(
            "Canvas roof",
            13,
            16,
            lambda u, v, side=side: (
                x + side * 2.04 * u,
                y + (v - 0.5) * 4.7,
                z
                + 3.04
                - 1.37 * u
                - 0.18 * sin(pi * u)
                - 0.16 * sin(v * pi) * (0.5 + u * 0.5)
                + 0.037 * sin(44 * v) * sin(pi * u),
            ),
            m,
        )
        sheet(
            "Skirt",
            15,
            5,
            lambda u, v, side=side: (
                x + side * (1.96 + 0.045 * sin(38 * u) * sin(pi * v)),
                y - 2.24 + 4.48 * u,
                z + 1.64 * v - 0.12 * sin(pi * u) * v,
            ),
            m,
        )
        sheet(
            "Curtain",
            9,
            6,
            lambda u, v, side=side: (
                x + side * (1.96 - u * (1.16 + 0.32 * v)),
                y - 2.24 + 0.07 * sin(22 * u) * v,
                z + 1.67 * v,
            ),
            m,
        )
        for j in (-1, 1):
            xx = x + side * 1.97
            yy = y + j * 2.24
            tube(
                "Tent post", (xx, yy, H(xx, yy) - 0.03), (xx, yy, z + 1.69), 0.041, wood
            )
            ax = xx + side * 0.47
            ay = yy + j * 0.47
            tube(
                "Guy line",
                (xx, yy, z + 1.61),
                (ax, ay, H(ax, ay) + 0.1),
                0.012,
                bag,
                n=5,
            )
            tube("Stake", (ax, ay, H(ax, ay)), (ax, ay, H(ax, ay) + 0.21), 0.03, iron)
        for j in range(2):
            sand(x + side * (1.15 + 0.63 * j), y - 2.48)
    for j in (-1, 1):
        mesh(
            "Gable",
            [
                (x - 2, y + j * 2.25, z + 1.63),
                (x + 2, y + j * 2.25, z + 1.63),
                (x, y + j * 2.25, z + 3.04),
            ],
            [(0, 1, 2)],
            m,
        )
        tube("Ridge", (x, y + j * 2.25, z), (x, y + j * 2.25, z + 3.08), 0.043, wood)
    box("Rear canvas", x, y + 2.2, z + 0.86, 3.95, 0.06, 1.74, m)
    box("Interior", x, y + 0.65, z + 0.74, 3.62, 0.06, 1.46, dark)
    crate(x + 0.41, y - 0.4, z)


def sign(x, y, text, w, m, base=None):
    global layer
    layer = "Signage"
    z = H(x, y) + 1.7 if base is None else base
    if base is None:
        for xx in (x - w * 0.39, x + w * 0.39):
            h = H(xx, y)
            box("Timber upright", xx, y, (h + z) / 2, 0.14, 0.16, z - h + 0.18, wood)
    box("Sign board", x, y, z, w, 0.15, 1.02, m, 0.036)
    d = bpy.data.curves.new(text, "FONT")
    d.body = text
    d.align_x = "CENTER"
    d.align_y = "CENTER"
    d.extrude = 0.013
    d.bevel_depth = 0.004
    d.size = w / (len(text) * 0.74)
    d.materials.append(ivory)
    o = obj(text, d, (x, y - 0.085, z))
    o.rotation_euler.x = pi / 2


def flag(x, y):
    global layer
    layer = "Signage"
    z = H(x, y)
    tube("Flagpole", (x, y, z), (x, y, z + 5), 0.054, iron)
    sheet(
        "Red flag",
        20,
        6,
        lambda u, v: (
            x + u * 1.85,
            y + u * 0.28 * sin(u * 10 + v),
            z + 3.97 + v - 0.16 * u + 0.09 * u * cos(13 * u + v * 2),
        ),
        red,
    )


for x, y in [(-14.7, 8.1), (-9.3, 8.1), (-12.6, 13.62)]:
    tent(x, y, ivory)
for x in (9.32, 14.54):
    tent(x, -9.18, ochre)
sign(-12, 4.26, "RIVER CAMP", 5.62, dark)
sign(12, -12.86, "HILL CAMP", 5.45, dark)
for x, y in [(-8.1, 4.53), (-10.1, -3.13), (7.05, 4.4)]:
    flag(x, y)
layer = "Props"
for x, y in [
    (-16.9, 4.5),
    (-15.66, 4.54),
    (-7.7, 12),
    (7.48, -12.52),
    (16.15, -12.44),
    (9.15, 6.1),
    (8, 6.1),
    (16.8, 6.1),
    (15.57, 6),
    (16.7, 4.92),
    (11, 9),
    (14, 9),
]:
    stack(x, y, random.randint(1, 3))
for x in (8.2, 10.83, 13.55, 15.65):
    y = -12
    z = H(x, y)
    box("Fuel can", x, y, z + 0.285, 0.39, 0.24, 0.56, olive, 0.04)
    tube("Handle", (x - 0.11, y, z + 0.59), (x + 0.11, y, z + 0.59), 0.043, olive)


def building(x, y, w, d, h, shed):
    global layer
    layer = "Architecture"
    floor = H(x, y)
    front = y - d / 2
    wall = white if shed else steel
    roof = rust if shed else steel
    box("Foundation", x, y, floor - 0.18, w + 0.3, d + 0.3, 0.43, rock, 0.035)
    box("Rear wall", x, y + d / 2, floor + h / 2, w, 0.15, h, wall)
    for side in (-1, 1):
        box("Side", x + side * w / 2, y, floor + h / 2, 0.14, d, h, wall)
        span = w / 2 + 0.44
        sheet(
            "Corrugated roof",
            12,
            round(d * 12),
            lambda u, v, side=side, span=span: (
                x + side * u * span,
                y + (v - 0.5) * (d + 0.96),
                floor + h + 1.66 - u * 1.78 + 0.047 * cos(round(d * 6) * 2 * pi * v),
            ),
            roof,
        )
        tube(
            "Fascia",
            (x, front - 0.46, floor + h + 1.65),
            (x + side * span, front - 0.46, floor + h - 0.12),
            0.092,
            wood if shed else steel,
        )
    mesh(
        "Gable",
        [
            (x - w / 2, front, floor + h),
            (x + w / 2, front, floor + h),
            (x, front, floor + h + 1.65),
        ],
        [(0, 1, 2)],
        wall,
    )
    if shed:
        for j in range(25):
            xx = x + (j - 12) * w / 25
            if abs(xx - x + 1) > 0.73:
                box(
                    "Whitewashed boards",
                    xx,
                    front,
                    floor + h / 2,
                    w / 25 - 0.008,
                    0.14,
                    h,
                    white,
                    0.012,
                )
        for j in range(7):
            box(
                "Recessed door",
                x - 1.61 + j * 0.197,
                front + 0.055,
                floor + 1.13,
                0.19,
                0.085,
                2.26,
                wood,
            )
        box("Lintel", x - 1, front, floor + (h + 2.2) / 2, 1.58, 0.2, h - 2.2, white)
        box("Glazing", x + 1.26, front - 0.09, floor + 1.64, 1.43, 0.1, 1.15, iron)
        for j in (-1, 0, 1):
            box(
                "Mullion",
                x + 1.26 + 0.73 * j,
                front - 0.17,
                floor + 1.64,
                0.07,
                0.07,
                1.24,
                wood,
            )
            box(
                "Window frame",
                x + 1.26,
                front - 0.17,
                floor + 1.64 + 0.58 * j,
                1.52,
                0.07,
                0.07,
                wood,
            )
        for j in range(3):
            a = x - 2.88 + j * 0.23
            box(
                "Offcut",
                a,
                front - 0.45,
                H(a, front - 0.9) + 0.87,
                0.17,
                0.08,
                1.95,
                planks[j],
            ).rotation_euler.x = -0.41
        a = x + 2.58
        b = front - 0.8
        z = H(a, b)
        tube("Drum", (a, b, z), (a, b, z + 0.93), 0.37, rust, n=24)
        for h0 in (0.12, 0.77):
            tube(
                "Drum steel band",
                (a, b, z + h0),
                (a, b, z + h0 + 0.05),
                0.39,
                iron,
                n=24,
            )
    else:
        for side in (-1, 1):
            box("Bay flank", x + side * 3.8, front, floor + h / 2, 2.42, 0.2, h, steel)
            for j in range(12):
                box(
                    "Rib",
                    x + side * (2.65 + j * 0.21),
                    front - 0.14,
                    floor + h / 2,
                    0.068,
                    0.075,
                    h,
                    steel,
                    0.012,
                )
        box("Bay shadow", x, front + 2.2, floor + 1.7, 5.6, 0.2, 3.4, dark)
        for j in range(12):
            box(
                "Shutter",
                x,
                front + 0.12,
                floor + h - 0.075 - j * 0.136,
                5.24,
                0.13,
                0.132,
                iron,
                0.01,
            )
        sign(x, front - 0.34, "WAREHOUSE", 8.48, rust, floor + h - 0.35)


building(-12.8, -9.12, 6.55, 5.9, 2.83, True)
building(12.75, 11.4, 10, 7.94, 4.61, False)

# Rescue boats, lifting tubes, rub strakes, outboards and foam.
layer = "Vehicles"


def boat(x, y, angle):
    def pt(a, b, z):
        return (
            x + a * cos(angle) - b * sin(angle),
            y + a * sin(angle) + b * cos(angle),
            z,
        )

    def block(name, a, b, z, w, d, h, m):
        return box(name, *pt(a, b, z), w, d, h, m, 0.035, angle)

    for k in range(12):
        block("Ribbed sole", 0, -1.28 + k * 0.25, 0.154, 1.44, 0.238, 0.14, dark)
    for side in (-1, 1):
        path = [(0.79, 1.87), (0.79, -1.14), (0.68, -1.55), (0.45, -1.85), (0, -2.05)]
        for radius, offset, m in [
            (0.25, 0, orange),
            (0.045, 0.23, dark),
            (0.022, 0.04, ivory),
        ]:
            pts = [
                pt(side * (a + offset), b, 0.28 if m != ivory else 0.53)
                for a, b in path
            ]
            polyline("Pontoon", pts, radius, m, 12)
            if m == orange:
                for p in pts:
                    oval("Tube joint", *p, 0.249, 0.249, 0.249, orange)
        tube(
            "Paddle",
            pt(0.73 * side, -0.8, 0.58),
            pt(0.73 * side, 1.05, 0.58),
            0.03,
            wood,
        )
    for j in (-0.69, 0.56, 1.43):
        block("Thwart", 0, j, 0.4, 1.32, 0.26, 0.1, wood)
    block("Transom", 0, 1.66, 0.28, 1.33, 0.15, 0.45, iron)
    oval("Motor", *pt(0, 1.92, 0.53), 0.31, 0.42, 0.37, dark)
    tube("Prop shaft", pt(0, 2, 0.43), pt(0, 2.18, -0.35), 0.091, steel)
    for side in (-1, 1):
        sheet(
            "Wake",
            18,
            1,
            lambda u, v, side=side: pt(
                side * (0.81 + u * 0.8 + 0.07 * sin(22 * u) + 0.08 * v),
                1.75 + u * 2.38,
                0.023 + 0.009 * cos(33 * u),
            ),
            foam,
        )
        sheet(
            "Bow spray",
            15,
            1,
            lambda u, v, side=side: pt(
                side * (0.23 + 0.94 * sin(1.5 * u) + v * 0.06), -2.25 + u * 1.4, 0.026
            ),
            foam,
        )


boat(0.4, 11.5, 0.14)
boat(0.6, -11, -0.24)

# Instanced deciduous trees and flood debris.
layer = "Vegetation"


def tree_variant(index):
    verts = []
    faces = []
    slots = []

    def limb(a, b, ra, rb):
        d = (b - a).normalized()
        u = d.orthogonal().normalized()
        v = d.cross(u)
        base = len(verts)
        for center, radius in [(a, ra), (b, rb)]:
            for j in range(6):
                angle = j * pi / 3
                verts.append(center + radius * (u * cos(angle) + v * sin(angle)))
        for j in range(6):
            k = (j + 1) % 6
            faces.append((base + j, base + k, base + k + 6, base + j + 6))
            slots.append(0)

    def sprig(point):
        for _ in range(12):
            a = r(0, 2 * pi)
            u = Vector((cos(a), sin(a), r(-0.8, 0.8)))
            v = Vector((-sin(a), cos(a), r(-0.6, 0.6)))
            p = point + Vector((r(-0.44, 0.44), r(-0.44, 0.44), r(-0.54, 0.56)))
            i = len(verts)
            m = random.randint(1, 4)
            verts.extend(
                [
                    p - u * 0.51,
                    p + v * 0.32,
                    p + u * 0.55,
                    p - v * 0.32,
                    p + Vector((0, 0, 0.18)),
                ]
            )
            for j in range(4):
                faces.append((i + j, i + 4, i + (j + 1) % 4))
                slots.append(m)

    height = 5.1 + index * 0.58
    limb(Vector((0, 0, -0.34)), Vector((0, 0, height)), 0.25, 0.045)
    for j in range(10):
        a = j * 2.4 + index
        root = Vector((0, 0, height * (0.36 + j * 0.06)))
        mid = root + Vector((cos(a), sin(a), r(0.65, 1.4)))
        limb(root, mid, 0.112, 0.057)
        for b in (a - 0.57, a + 0.57):
            tip = mid + Vector(
                (cos(b) * r(0.45, 1.34), sin(b) * r(0.45, 1.34), r(0.52, 1.43))
            )
            limb(mid, tip, 0.056, 0.014)
            sprig(tip)
    o = mesh("Alder " + str(index), verts, faces, wood)
    for m in forest:
        o.data.materials.append(m)
    for p, k in zip(o.data.polygons, slots):
        p.material_index = k
    return o


trees = [tree_variant(i) for i in range(3)]
places = [
    (-20, 6),
    (-18, -7),
    (-6.6, 14.9),
    (-17, 13),
    (-9, 16),
    (18, 2),
    (18, -8),
    (7, 16),
    (19, 12),
    (-21, -12),
    (20, -15),
]
for side in (-1, 1):
    for i in range(24):
        places.append((side * r(7, 29), r(18, 29)))
    for i in range(18):
        places.append((side * r(21, 29), r(-22, 18)))
for i, (x, y) in enumerate(places):
    o = trees[i] if i < 3 else obj("Alder", random.choice(trees).data)
    o.location = (x, y, H(x, y))
    o.scale = (r(0.75, 1.2),) * 3
    o.rotation_euler.z = r(0, 6.28)


def tuft(name, height):
    v = []
    f = []
    for j in range(8):
        a = j * 2.4
        x, y = r(-0.14, 0.14), r(-0.14, 0.14)
        v.extend(
            [
                (x, y, -0.05),
                (x + 0.052, y, 0.01),
                (x + 0.17 * cos(a), y + 0.17 * sin(a), height * r(0.61, 1.29)),
            ]
        )
        f.append((3 * j, 3 * j + 1, 3 * j + 2))
    return mesh(name, v, f, forest[2])


for kind, height in [("Reeds", 0.84), ("Grass", 0.37)]:
    t = tuft(kind, height)
    for j in range(340):
        y = r(-25, 25)
        if abs(y) < 2.6:
            y += 5.5
        x = (
            channel(y) + random.choice([-1, 1]) * r(5.1, 5.66)
            if height > 0.6
            else random.choice([-1, 1]) * r(6, 26)
        )
        if road(x, y) < 2 or (7 < abs(x) < 17 and 5 < abs(y) < 14):
            continue
        o = t if t.location.length == 0 else obj(kind, t.data)
        o.location = (x, y, H(x, y))
        o.rotation_euler.z = r(0, 6.28)
for j in range(310):
    y = r(-28, 28)
    side = random.choice([-1, 1])
    x = channel(y) + side * r(4.75, 5.99)
    if abs(y) < 2.6:
        continue
    size = r(0.12, 1.15)
    o = oval("Bank stone", x, y, H(x, y), 0.46, 0.36, 0.32, rock, 0.17, 7)
    o.scale = (size,) * 3
    o.rotation_euler.z = r(0, 6)
    if abs(H(x, y)) < 0.11 and size > 0.76:
        ring(x, y, 0.46 * size, 0.48 * size)
for j in range(24):
    y = r(-21, 21)
    x = channel(y) + random.choice([-5, 5])
    if abs(y) < 3:
        continue
    z = max(0.045, H(x, y) + 0.048)
    tube("Driftwood", (x, y, z), (x + 0.25, y + 0.95, z + 0.05), 0.067, wood, 0.028)
    tube(
        "Fork",
        (x + 0.12, y + 0.5, z),
        (x - 0.22, y + 0.89, z + 0.08),
        0.033,
        wood,
        0.009,
    )

layer = "Characters"
skin = mat("Skin", "a56a4b")
x, y = -7.5, 0.3
z = H(x, y)


def body(name, a, b, c, w, d, h, m):
    return oval(name, x + a, y + b, z + c, w, d, h, m)


body("Shell", 0, 0, 1.14, 0.179, 0.252, 0.355, orange)
body("Reflector", 0, 0, 1.13, 0.185, 0.257, 0.043, ivory)
body("Head", 0.038, 0, 1.56, 0.123, 0.109, 0.168, skin)
body("Helmet", 0.03, 0, 1.691, 0.154, 0.138, 0.095, orange)
body("Peak", 0.084, 0, 1.661, 0.15, 0.141, 0.022, orange)
box("Pack", x - 0.198, y, z + 1.21, 0.188, 0.34, 0.432, dark, 0.04)
box("Safety band", x - 0.298, y, z + 1.25, 0.018, 0.33, 0.06, ivory)
for k in (-1, 1):
    ankle = (x + 0.23 * k, y + 0.11 * k, z + 0.125)
    knee = (x + 0.13 + 0.09 * k, y + 0.1 * k, z + 0.5)
    tube("Thigh", (x, y + 0.11 * k, z + 0.93), knee, 0.117, dark, 0.09)
    tube("Shin", knee, ankle, 0.096, dark, 0.068)
    body("Boot", 0.23 * k + 0.052, 0.11 * k, 0.084, 0.158, 0.093, 0.088, dark)
    elbow = (x - 0.16 * k, y + 0.238 * k, z + 1.06)
    tube("Sleeve", (x, y + 0.19 * k, z + 1.34), elbow, 0.094, orange, 0.082)
    tube(
        "Forearm",
        elbow,
        (x + 0.11 - 0.25 * k, y + 0.24 * k, z + 0.88),
        0.08,
        orange,
        0.059,
    )
    body("Glove", 0.11 - 0.25 * k, 0.24 * k, 0.85, 0.07, 0.06, 0.088, dark)
layer = "Route_Overlay"


def route(t):
    if t <= 1:
        x = -7.5 + 15 * t
        y = 0.3 * (1 - t)
    else:
        q = t - 1
        x = 7.5 + 4.1 * (1 - (1 - q) ** 2)
        y = -5.45 * q
    return (
        x,
        y,
        (1.515 + 0.08 * cos(pi * x / 13) if abs(x) < 6.64 else max(H(x, y), 1.39))
        + 0.092,
    )


for j in range(43):
    oval("Handoff", *route(j / 28), 0.078, 0.078, 0.078, glow, n=6)

# World, soft sunlight and distant atmosphere.
layer = "Lighting_Cameras"
s.world = bpy.data.worlds.new("After rain")
s.world.use_nodes = True
n = s.world.node_tree.nodes
l = s.world.node_tree.links
bg = n.get("Background")
coords = n.new("ShaderNodeTexCoord")
sep = n.new("ShaderNodeSeparateXYZ")
l.new(coords.outputs["Normal"], sep.inputs[0])
sky = ramp(
    n, l, sep.outputs["Z"], (0.91, 0.95, 0.99, 1), (0.36, 0.48, 0.62, 1), 0, 0.92
)
cloud = n.new("ShaderNodeTexNoise")
cloud.inputs["Scale"].default_value = 4
l.new(coords.outputs["Normal"], cloud.inputs[0])
mix = n.new("ShaderNodeMixRGB")
mix.blend_type = "MULTIPLY"
mix.inputs[0].default_value = 0.36
l.new(sky, mix.inputs[1])
l.new(cloud.outputs[0], mix.inputs[2])
sky = mix.outputs[0]
if HDRI:
    env = n.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(HDRI)
    sky = env.outputs[0]
l.new(sky, bg.inputs[0])
bg.inputs[1].default_value = 1.22
sun = bpy.data.lights.new("Late light", "SUN")
sun.energy = 1.92
sun.color = (1, 0.865, 0.715)
sun.angle = math.radians(12)
obj("Cloud break", sun).rotation_euler = (0.63, -0.74, -0.32)
haze = bpy.data.materials.new("Valley air")
haze.use_nodes = True
nodes = haze.node_tree.nodes
vol = nodes.new("ShaderNodeVolumeScatter")
vol.inputs["Density"].default_value = 0.0014
vol.inputs["Color"].default_value = (0.8, 0.88, 0.97, 1)
output = nodes.get("Material Output")
nodes.remove(nodes.get("Principled BSDF"))
haze.node_tree.links.new(vol.outputs[0], output.inputs["Volume"])
box("Mist", 0, 0, 40, 345, 345, 94, haze, 0)


def camera(name, loc, target, lens):
    c = bpy.data.cameras.new(name)
    c.lens = lens
    c.clip_end = 500
    c.dof.use_dof = False
    o = obj(name, c, loc)
    o.rotation_euler = (
        (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    )
    return o


s.camera = camera("Cam_Overview", (-2, -39, 36), (0, 0, 1.1), 36)
camera("Cam_RiverCamp", (-13, -10, 10), (-12, 8, 2.15), 39)
camera("Cam_Warehouse", (5, -11, 10), (12, 8, 3), 39)
camera("Cam_HillCamp", (1, -26, 10), (9, -10, 3), 36)
bpy.context.view_layer.update()
graph = bpy.context.evaluated_depsgraph_get()
layer = "Signage"
for o in list(C["Signage"].objects):
    if o.type == "FONT":
        d = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
        copy = obj(o.name + " letters", d, o.location)
        copy.rotation_euler = o.rotation_euler
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()


# Web export. Bake to non-overlapping UVs before exporting procedural surface maps.
def prepare_and_export_glb(filepath, bake_res=1024, draco=True):
    """Export the active valley with modifiers. For textured exports, duplicate hero
    meshes, pack a second UV atlas with padding, then bake in Cycles at bake_res.
    Give each material a selected image texture target per bake. Bake AO, DIFFUSE
    (COLOR only), ROUGHNESS and NORMAL (tangent). Combine AO/Roughness/Metallic
    in RGB, use non-color data for ORM and normals, connect the baked base color
    in sRGB to Principled. Use an HDR environment in Three.js. The direct export
    retains geometry and constant materials, not the Cycles procedural graphs."""
    if bake_res < 1:
        raise ValueError("Invalid bake resolution")
    fog = next(o for o in C["Lighting_Cameras"].objects if o.name.startswith("Mist"))
    visible = fog.hide_get()
    materials = {
        m
        for o in s.objects
        if o.type == "MESH"
        for m in o.data.materials
        if m and m.use_nodes
    }
    try:
        fog.hide_set(True)
        for material in materials:
            material.use_nodes = False
        return bpy.ops.export_scene.gltf(
            filepath=str(filepath),
            export_format="GLB",
            export_apply=True,
            export_draco_mesh_compression_enable=draco,
            use_active_scene=True,
            use_visible=True,
            export_cameras=True,
        )
    finally:
        fog.hide_set(visible)
        for material in materials:
            material.use_nodes = True


# Quantized triangle stream for the offline viewer, in centimetres.
def sample_paths():
    paths = [[], []]
    for i in range(81):
        t = i / 80
        for j, q in enumerate([t * 1.45, 0.45 - 1.45 * t]):
            x, y, z = route(min(q, 1))
            if q > 1 or j == 1:
                x = 7.5 + 3.25 * (1 - (1 - abs(q - 1 if j == 0 else q)) ** 2)
                y = 4.7 * (q - 1) / 0.45 if j == 0 else 4.7 * q
                z = H(x, y) + 0.092
            paths[j].append([round(x, 4), round(y, 4), round(z - 0.092, 4)])
    return paths


def export_world():
    data = bytearray()
    count = 0
    for group, collection in C.items():
        if group in {"Lighting_Cameras", "Route_Overlay"}:
            continue
        for o in collection.objects:
            if o.type != "MESH":
                continue
            eo = o.evaluated_get(graph)
            d = eo.to_mesh()
            d.calc_loop_triangles()
            count += len(d.loop_triangles)
            if SITE and group != "Characters":
                colors = [
                    bytes(
                        round(255 * clamp(q) ** (1 / 2.2)) for q in m.diffuse_color[:3]
                    )
                    for m in d.materials
                ]
                points = []
                for v in d.vertices:
                    x, y, z = o.matrix_world @ v.co
                    points.append(
                        struct.pack(
                            "<hhh", round(x * 100), round(z * 100), round(-y * 100)
                        )
                    )
                if o == land:
                    palette = [
                        bytes(
                            round(255 * clamp(q) ** (1 / 2.2))
                            for q in ground_color(*v.co)[:3]
                        )
                        for v in d.vertices
                    ]
                for tri in d.loop_triangles:
                    for k in tri.vertices:
                        data.extend(
                            palette[k] if o == land else colors[tri.material_index]
                        )
                        data.extend(points[k])
            eo.to_mesh_clear()
    if SITE:
        (OUT / "public").mkdir(exist_ok=True)
        (OUT / "public/paths.json").write_text(json.dumps(sample_paths()))
        (OUT / "public/field.mesh").write_bytes(gzip.compress(data, 6, mtime=0))
    print(
        "Scene",
        len(s.objects),
        "objects",
        count,
        "triangles",
        s.camera.name,
        flush=True,
    )
    print({k: len(c.objects) for k, c in C.items()})
    for pt in [route(0), route(1), route(1.55), (-12, 8, 4), (12, 9, 6), (12, -10, 5)]:
        uv = world_to_camera_view(s, s.camera, Vector(pt))
        print("Screen", round(uv.x, 3), round(1 - uv.y, 3))


export_world()
s.render.image_settings.file_format = "PNG"
s.render.filepath = str(OUT / "flood-valley.png")
if SITE:
    (OUT / "artifacts").mkdir(exist_ok=True)
    s.render.filepath = str(OUT / "artifacts/flood-valley.png")
    C["Characters"].hide_render = True


def save_web(name):
    s.render.image_settings.file_format = "WEBP"
    s.render.image_settings.quality = 94
    bpy.data.images["Render Result"].save_render(
        str(OUT / "public" / (name + ".webp")), scene=s
    )
    s.render.image_settings.file_format = "PNG"


def render():
    try:
        bpy.ops.render.render(write_still=True)
    except RuntimeError:
        if s.cycles.device == "CPU":
            raise
        s.cycles.device = "CPU"
        bpy.ops.render.render(write_still=True)


render()
if SITE:
    save_web("venue")
    C["Characters"].hide_render = False
    s.render.filepath = str(OUT / "artifacts/rescue.png")
    render()
    save_web("overview")
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "artifacts/Flood-valley.blend"))
    for view in ("Cam_RiverCamp", "Cam_Warehouse", "Cam_HillCamp"):
        s.camera = next(
            o for o in C["Lighting_Cameras"].objects if o.name.startswith(view)
        )
        s.render.filepath = str(OUT / "artifacts" / (view + ".png"))
        render()
        save_web(view[4:])
    s.camera = next(
        o for o in C["Lighting_Cameras"].objects if o.name.startswith("Cam_Overview")
    )

if "--glb" in sys.argv:
    prepare_and_export_glb(
        OUT / ("artifacts" if SITE else ".") / "Flood-valley.glb", draco=False
    )
