"""Five original 1:1 mountain-road prefabs. No external fonts or textures.
blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/build-mountain-kit.py -- /tmp/mountain
npx --yes @gltf-transform/cli@4.5.1 draco /tmp/mountain/mountain-kit.raw.glb public/models/mountain-kit.glb
"""
import json
import sys
from pathlib import Path
from math import pi, atan, hypot
import bpy
from mathutils import Vector

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
for sub in ('Blender', 'GLB', 'Metadata', 'Source'):
    (out / sub).mkdir(parents=True, exist_ok=True)
(out / 'Source' / Path(__file__).name).write_bytes(Path(__file__).read_bytes())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
paint = bpy.data.materials.new('Alpine / vertex colours')
paint.use_nodes = True
nodes = paint.node_tree.nodes
tint = nodes.new('ShaderNodeVertexColor')
tint.layer_name = 'Tint'
shader = nodes.get('Principled BSDF')
shader.inputs['Roughness'].default_value = .78
paint.node_tree.links.new(tint.outputs['Color'], shader.inputs['Base Color'])
oak, cedar, timber = '88522d', 'bc8050', '473127'
ink, steel, cream, teal, gold = '222c32', '6c8085', 'fcf1d4', '155752', 'ffc54e'
snow, ice, red = 'f1fbff', 'b6d2e1', 'bd3931'
parts, models, inventory = [], [], []


# Coordinates are in glTF space: +Y up, +Z towards the road.
def p(x, y, z):
    return Vector((x, -z, y))


def finish(color):
    obj = bpy.context.object
    obj.data.materials.append(paint)
    attr = obj.data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
    rgba = tuple(c / 255 for c in bytes.fromhex(color)) + (1,)
    for item in attr.data:
        item.color_srgb = rgba
    parts.append(obj)
    return obj


def box(color, x, y, z, w, h, d, angle=0, edge=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p(x, y, z))
    obj = bpy.context.object
    obj.dimensions = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if edge:
        fillet = obj.modifiers.new('Edge break', 'BEVEL')
        fillet.width = edge
        fillet.segments = 1
        bpy.ops.object.modifier_apply(modifier=fillet.name)
    obj.rotation_euler.z = 0
    obj.rotation_euler.y = -angle
    return finish(color)


def beam(color, start, end, radius, sides=8):
    a, b = p(*start), p(*end)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=(b-a).length,
                                       location=(a+b)*.5)
    obj = bpy.context.object
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = (b-a).to_track_quat('Z', 'Y')
    finish(color)


def text(color, label, x, y, z, height):
    bpy.ops.object.text_add(location=p(x, y, z), rotation=(pi/2, 0, 0))
    font = bpy.context.object.data
    font.body = label
    font.size = height
    font.align_x, font.align_y = 'CENTER', 'CENTER'
    font.resolution_u = 2
    font.extrude = .003
    bpy.ops.object.convert(target='MESH')
    finish(color)


def prefab(name, label, stage):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    obj.name = obj.data.name = name
    obj['stage'] = stage
    obj['label'] = label
    # Re-centre even asymmetrical objects such as the drainage channel and porch.
    corners = [Vector(v) for v in obj.bound_box]
    offset = Vector(((min(c.x for c in corners) + max(c.x for c in corners)) / 2,
                     (min(c.y for c in corners) + max(c.y for c in corners)) / 2,
                     min(c.z for c in corners)))
    for vertex in obj.data.vertices:
        vertex.co -= offset
    obj.data.update()
    bpy.context.view_layer.update()
    assert len(obj.data.materials) == 1 and len(obj.data.color_attributes) == 1
    models.append(obj)
    parts.clear()
    export(out / 'GLB' / (name + '.glb'), True)
    w, d, h = obj.dimensions
    inventory.append(dict(root=name, label=label, stage=stage, size_m=[round(t, 3) for t in (w, h, d)],
                          triangles=sum(len(f.vertices)-2 for f in obj.data.polygons),
                          materials=[paint.name], pivot='ground-centre', front='+Z', up='+Y'))


def export(path, selection=False):
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True,
                              use_selection=selection, export_texcoords=False, export_extras=True,
                              export_vertex_color='ACTIVE', export_materials='EXPORT',
                              export_animations=False, export_draco_mesh_compression_enable=False)


# Hakone: two destination boards, iron joinery and riveted cedar post.
box('64675d', 0, .16, 0, .47, .32, .47, edge=.035)
box(timber, 0, 1.58, 0, .18, 2.86, .18, edge=.018)
box(steel, 0, 3.04, 0, .24, .095, .24, edge=.012)
for i, (sign, title) in enumerate([(1, 'ASHI  LAKE'), (-1, 'PASS')]):
    y = 2.68 - i*.57
    x = sign*.2
    box(oak, x, y, .15, 1.92, .49, .11, edge=.028)
    box(teal, x, y, .212, 1.82, .398, .02)
    text(cream, title, x-sign*.14, y, .227, .217)
    for dy in [-.11, .11]:
        beam(gold, (x+sign*.63, y+dy, .235), (x+sign*.76, y, .235), .032, 6)
    for sx in [-.86, .86]:
        beam(steel, (x+sx, y, .221), (x+sx, y, .248), .024)
prefab('hakone_waypost', '湖畔と峠の分岐道標', 'hakone')

# Position this once, a measured kilometre from the stage start.
box('65695f', 0, .125, 0, .50, .25, .44, edge=.03)
beam(steel, (0, .18, 0), (0, 2.03, 0), .064, 10)
box(cream, 0, 1.69, .09, .72, .96, .085, edge=.035)
box(teal, 0, 1.98, .138, .64, .25, .018)
text(cream, 'HAKONE', 0, 1.98, .152, .134)
text(ink, '1', 0, 1.65, .14, .48)
text(teal, 'km', 0, 1.354, .14, .2)
box(gold, 0, .96, .065, .123, .11, .022)
prefab('hakone_km1', '起点から1 kmのキロ程標', 'hakone')

# A battered wall with staggered mortared courses, weep holes and grated trench.
box('454948', 0, 1.11, -.14, 5.96, 2.22, .47)
for row in range(5):
    edges = [-3] + [i + (row % 2)*.5 for i in range(-2 - (row % 2), 3)] + [3]
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        color = ['85837a', '757870', '898a80', '72766e'][(3*row + i) % 4]
        box(color, (a+b)*.5, .29+.42*row, .16-.04*row, b-a-.012, .418, .36, edge=.018)
box('aaa89c', 0, 2.27, -.06, 6.08, .18, .76, edge=.022)
for x in (-2, 0, 2):
    beam(steel, (x, .69, .28), (x, .69, .326), .092, 12)
    beam(ink, (x, .69, .325), (x, .69, .331), .067, 12)
box(ink, 0, .068, .587, 6, .135, .48)
for z in (.37, .81):
    box('a6a297', 0, .107, z, 6, .214, .09)
for i in range(50):
    box(steel, (i-24.5)*.12, .182, .586, .063, .043, .36)
for i in range(7):
    box('4c5756', i-3, .179, .586, .026, .052, .38)
prefab('hakone_retaining_drain', '石積み擁壁と格子蓋付き排水側溝', 'hakone')

# Fuji: vented louvres, reflector caps and irregular wind-packed plough banks.
for x in (-2.9, 0, 2.9):
    box(steel, x, 1.39, -.18, .15, 2.78, .18)
    box(red, x, 2.665, -.164, .195, .26, .22)
    box(snow, x, 2.829, -.164, .22, .088, .25, edge=.018)
    beam(steel, (x, .09, -1.02), (x, 1.75, -.225), .05)
for row in range(8):
    louvre = box('66919f' if row % 2 else '719ba7', 0, .62+row*.272, -.035, 5.96, .22, .091)
    louvre.rotation_euler.x = -.29
    box(ice, 0, .73+row*.272, -.063, 5.96, .034, .112)
for i, height in enumerate([.82, .91, .88, 1.08, .96, 1.03, .91, .76]):
    x = (i-3.5)*.75
    box(ice, x, height*.37, .45, .768, height*.74, .965, edge=.06)
    box(snow, x, height*.78, .42, .794, height*.44, .993, edge=.123)
prefab('fuji_snow_fence', '通風型防雪柵と除雪後の雪壁', 'fuji')

# Open-sided refuge with cedar cladding, raised porch, bench and snow-capped gable.
box('595e61', 0, .23, 0, 5.48, .46, 3.62, edge=.055)
box(oak, 0, .48, 0, 5.54, .14, 3.7, edge=.022)
for side in [-1, 1]:
    for z in (-1.57, 1.57):
        box(timber, side*2.49, 1.82, z, .23, 2.65, .23)
        beam(oak, (side*2.49, 2.18, z), (side*1.64, 3.0, z), .088, 6)
    for i in range(9):
        box(cedar if i % 2 else oak, side*2.49, .65+i*.19, -.446, .14, .184, 2.08)
for i in range(12):
    box(oak if i % 2 else cedar, 0, .65+i*.19, -1.57, 4.91, .184, .145)
for z in (-1.57, 1.57):
    box(timber, 0, 3.03, z, 5.77, .23, .215)
    box(oak, 0, 3.57, z, .17, .93, .17)
for sign in (-1, 1):
    angle = sign * atan(1.25 / 3.1)
    for color, y, thickness in [(timber, 3.52, .19), (snow, 3.68, .158)]:
        box(color, -sign*1.55, y, 0, hypot(3.1, 1.25)+.085, thickness, 4.29, angle, .023)
beam(snow, (0, 4.28, -2.16), (0, 4.28, 2.16), .112, 10)
for z in (-1.05, -.87, -.69):
    box(cedar, 0, 1.01, z, 4.4, .092, .166)
for x in (-1.87, 0, 1.87):
    box(timber, x, .76, -.865, .13, .47, .48)
for i in range(2):
    box('838885', 0, .092 + .09*i, 2.23 - .169*i, 2.74, .184+.18*i, .35)
box(teal, 0, 3.19, 1.735, 2.44, .495, .112, edge=.024)
text(cream, 'FUJI  /  REST', 0, 3.19, 1.799, .285)
for x in (-2.03, 2.03):
    box(ink, x, 2.64, 1.695, .18, .42, .145)
    box(gold, x, 2.67, 1.774, .126, .298, .02)
prefab('fuji_rest_hut', '雪庇とベンチのある峠の休憩所', 'fuji')

export(out / 'mountain-kit.raw.glb')
# Arrange only the editable, not the portable, file as a readable gallery.
for obj, x in zip(models, [-11, -8, -3, 4, 11]):
    obj.location.x = x
scene.tool_settings.transform_pivot_point = 'INDIVIDUAL_ORIGINS'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'Blender' / 'mountain-kit.blend'))
(out / 'Metadata' / 'mountain-kit.json').write_text(
    json.dumps(inventory, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
