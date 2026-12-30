"""Extract a transparent tabletop view of the Cycles scene for the introduction."""

# isort: off
import json
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

root = Path.cwd()
bpy.ops.wm.open_mainfile(filepath=str(root / "artifacts/Flood-valley.blend"))
s = bpy.context.scene
s.render.film_transparent = True
s.collection.children["Characters"].hide_render = True
paths = json.loads((root / "public/paths.json").read_text())


def project():
    bpy.context.view_layer.update()

    def screen(x, y, z):
        v = world_to_camera_view(s, s.camera, Vector((x, y, z)))
        return [round(v.x * 100, 4), round((1 - v.y) * 100, 4)]

    return [[screen(*v) for v in leg] for leg in paths]


drill = project()
s.render.resolution_x = 1360
s.render.resolution_y = 1120
s.render.image_settings.file_format = "WEBP"
s.render.image_settings.color_mode = "RGBA"
s.render.image_settings.quality = 96
s.render.filepath = str(root / "public/island.webp")
s.view_settings.exposure = 0.95
s.camera.data.type = "ORTHO"
s.camera.data.ortho_scale = 59
s.camera.location = (-21, -49, 44)
s.camera.rotation_euler = (
    (Vector((0, 0, 0.55)) - s.camera.location).to_track_quat("-Z", "Y").to_euler()
)
(root / "public/crossing.json").write_text(
    json.dumps({"home": project()[0], "lab": drill}, separators=(",", ":"))
)
for o in list(s.objects):
    if o.type != "MESH":
        continue
    if o.name.startswith(("Valley rim", "Mist")):
        o.hide_render = True
        continue
    if o.name.startswith("Alder"):
        o.hide_render = abs(o.location.x) > 19.3 or abs(o.location.y) > 16.1
        o.scale *= 0.83
        continue
    if o.name in ("Valley", "Downstream"):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for axis, extent in enumerate((19.5, 16.5)):
            for sign in (1, -1):
                n = Vector()
                n[axis] = sign
                bmesh.ops.bisect_plane(
                    bm,
                    geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
                    plane_co=n * extent,
                    plane_no=n,
                    clear_outer=True,
                    dist=0.0001,
                )
        edges = [
            e
            for e in bm.edges
            if e.is_boundary
            and (
                o.name == "Valley"
                or abs(e.verts[0].co.y) > 16.49
                and abs(e.verts[1].co.y) > 16.49
            )
        ]
        depth = -2.8 if o.name == "Valley" else -1.55
        if o.name == "Downstream":
            m = bpy.data.materials.new("River cross section")
            m.diffuse_color = (0.048, 0.06, 0.061, 1)
            o.data.materials.append(m)
        extension = bmesh.ops.extrude_edge_only(bm, edges=edges)
        for v in extension["geom"]:
            if isinstance(v, bmesh.types.BMVert):
                v.co.z = depth
                if o.name == "Downstream":
                    v.co.y *= 1.002
            elif isinstance(v, bmesh.types.BMFace) and o.name == "Downstream":
                v.material_index = 1
        bm.to_mesh(o.data)
        bm.free()
    else:
        verts = [o.matrix_world @ Vector(v) for v in o.bound_box]
        if any(abs(v.x) > 19.6 or abs(v.y) > 16.6 for v in verts):
            o.hide_render = True
s.cycles.samples = 42
s.cycles.device = "GPU"
bpy.ops.render.render(write_still=True)
