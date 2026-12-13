"""blender -b -t 2 -P tools/build-arena-frames.py -- OUT
gltf-transform draco OUT/arena-frames-raw.glb public/models/arena-frames.glb
The origin is the ramp footprint centre, grade level. Launch toward Blender -Y (glTF +Z).
"""
from math import cos, sin, tau
from pathlib import Path
import sys
import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'


def finish(name, color, roughness, metallic):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*color, 1)
    shader = m.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    return m


materials = (
    finish('Galvanized steel', (.37, .41, .44), .39, .65),
    finish('Charcoal hardware', (.042, .052, .057), .70, .24),
    finish('Roadside signal orange', (.77, .18, .051), .46, .12),
    finish('Reflective ivory', (.9, .94, .91), .26, .12),
)
STEEL, DARK, PAINT, WHITE = range(len(materials))


def make_frame(name, width, length, height, bays, tiers):
    verts, faces, finishes = [], [], []

    def extrusion(a, b, profile, material):
        axis = Vector(b) - Vector(a)
        orientation = axis.to_track_quat('Z', 'Y')
        n = len(profile)
        k = len(verts)
        for point in (a, b):
            for u, v in profile:
                verts.append(Vector(point) + orientation @ Vector((u, v, 0)))
        faces.extend((tuple(reversed(range(k, k + n))), tuple(range(k + n, k + 2*n))))
        for i in range(n):
            j = (i + 1) % n
            faces.append((k+i, k+j, k+n+j, k+n+i))
        finishes.extend([material] * (n+2))

    def tube(a, b, radius, material, sides=8):
        extrusion(a, b, [(radius*cos(tau*i/sides), radius*sin(tau*i/sides))
                         for i in range(sides)], material)

    def box(x, y, z, dx, dy, dz, material):
        w, d = dx / 2, dy / 2
        c = min(w, d, .022) * .65
        extrusion((x, y, z-dz/2), (x, y, z+dz/2),
                  [(-w+c, -d), (w-c, -d), (w, -d+c), (w, d-c),
                   (w-c, d), (-w+c, d), (-w, d-c), (-w, -d+c)], material)

    # Every station follows the same quadratic rise as the playable deck.
    stations = [(length*(.5-i/bays), height*(.45*(i/bays)**2 + .55*i/bays) - .33)
                for i in range(1, bays+1)]
    half = width/2
    for i, (y, h) in enumerate(stations):
        # Recessed transverse deck ribs, with longitudinal under-deck stringers.
        box(0, y, h-.08, width+.24, .18, .14, DARK)
        if i:
            py, ph = stations[i-1]
            for x in (-.54*half, .54*half):
                tube((x, py, ph-.13), (x, y, h-.13), .089, STEEL)
        for side in (-1, 1):
            x = (half+.1)*side
            box(x, y, h/2, .19, .21, h, STEEL)
            box(x, y, .06, .32, .47, .12, DARK)
            box(x, y, .14, .26, .31, .053, PAINT)
            box(x, y, h-.02, .24, .32, .2, PAINT)
            tube((x+.11*side, y, h), (x+.15*side, y, h), .071, STEEL, 6)
            if i:
                tube((x, py, ph), (x, y, h), .094, PAINT)
                tube((x, py, .13), (x, y, .13), .078, STEEL)
                # Double-Warren web on the taller sky vault, alternating on the corner jump.
                if tiers == 3 or i % 2:
                    tube((x, py, .15), (x, y, h), .072, STEEL)
                if tiers == 3 or not i % 2:
                    tube((x, py, ph), (x, y, .15), .062, STEEL)
                if h > 2.3:
                    box(x+.108*side, y, .92, .028, .16, .38, WHITE)
    # Full-width launch-end gantry, knee braces, cap plates, bolts and marker slats.
    end = -length/2-.116
    xs = [-half + i*width/4 for i in range(5)]
    levels = [.18 + (height-.56)*j/tiers for j in range(tiers+1)]
    for i, x in enumerate(xs):
        box(x, end, (height-.35)/2, .19, .213, height-.35, STEEL)
        for j, z in enumerate(levels):
            box(x, end-.114, z, .34, .06, .32, DARK)
            for dx in (-.092, .092):
                tube((x+dx, end-.14, z), (x+dx, end-.18, z), .043, STEEL, 6)
            if i < 4 and j < tiers:
                a, b = (x, xs[i+1]) if (i+j) % 2 else (xs[i+1], x)
                tube((a, end, z), (b, end, levels[j+1]), .095, STEEL)
    for z in levels:
        box(0, end, z, width+.23, .198, .215, PAINT)
    for x in (-half+.58, half-.58):
        for i in range(3):
            box(x + (i-1)*.221, end-.107, levels[-1], .124, .018, .155, WHITE)

    mesh = bpy.data.meshes.new(name + ' geometry')
    mesh.from_pydata(verts, [], faces)
    for material in materials:
        mesh.materials.append(material)
    mesh.polygons.foreach_set('material_index', finishes)
    mesh.update()
    assert not mesh.validate()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj['deck_width_m'], obj['deck_length_m'], obj['deck_height_m'] = width, length, height
    obj['launch_axis'] = '-Y'
    obj.asset_mark()
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')), use_selection=True,
                              export_format='GLB', export_extras=True)
    return obj


corner = make_frame('arena_diagonal_frame', 9.5, 22, 7.2, 6, 2)
vault = make_frame('arena_vault_frame', 10, 26, 9.5, 8, 3)
bpy.ops.export_scene.gltf(filepath=str(out/'arena-frames-raw.glb'), export_format='GLB', export_extras=True)
corner.location.x = -8
vault.location.x = 8
bpy.ops.wm.save_as_mainfile(filepath=str(out/'arena-frames.blend'), compress=True)
