"""Eight original 1:1 mountain-road prefabs. No external fonts or textures.
blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/build-alpine-kit.py -- /tmp/alpine
npx --yes @gltf-transform/cli@4.5.1 draco /tmp/alpine/alpine-kit.raw.glb public/models/alpine-kit.glb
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


from math import cos, sin


def stone(color, x, y, z, w, h, d, turn=0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=p(x, y, z))
    obj = bpy.context.object
    obj.scale = w, d, h
    obj.rotation_euler.z = turn
    finish(color)


def needles(color, y, radius, height, twist):
    bpy.ops.mesh.primitive_cone_add(vertices=11, radius1=radius, radius2=.07,
                                   depth=height, location=p(0, y+height/2, 0))
    obj = bpy.context.object
    obj.rotation_euler.z = twist
    for v in obj.data.vertices:
        if v.co.z < 0:
            v.co.z += .14 * sin(v.index * 1.75)
    finish(color)


for winter in (False, True):
    beam(timber, (0, 0, 0), (0, 5.95, 0), .19, 10)
    for i in range(6):
        h, r = 1.23+i*.86, 1.78-i*.2
        needles(['183d37', '24503d', '32634b'][i%3], h, r, 2.35, i)
        if winter:
            needles(ice if i%2 else snow, h+.27, r*.93, 2.27, i)
        for j in range(4):
            a = i+j*pi/2
            beam(oak, (0, h+.4, 0), (r*.87*cos(a), h+.08, r*.87*sin(a)), .044, 5)
    if winter:
        prefab('fuji_frost_fir', '枝に積雪したモミ', 'fuji')
    else:
        prefab('hakone_cedar', '杉', 'hakone')

beam(timber, (0, 0, 0), (.07, 3, 0), .165)
for i in range(9):
    a = 2.4*i
    x, z = cos(a)*(1.52-i*.14), sin(a)*(1.52-i*.14)
    y = 2.48+i*.29
    beam(timber, (0, y*.52, 0), (x, y, z), .081, 6)
    stone(['ab3226', 'e54627', 'e8802f'][i%3], x, y, z, 1.32, .87, 1.22, a)
    stone(['d4501f', 'f59a36'][i%2], x, y+.38, z, 1.14, .67, 1.06, a)
prefab('hakone_maple', '秋のイロハモミジ', 'hakone')

for i in range(6):
    x, z = .67*cos(i*2.4), .48*sin(i*2.4)
    y = .37+.08*cos(i)
    stone('2e5049', x, y, z, .59, .45, .62, i)
    stone(snow, x, y+.24, z, .61, .29, .63, i)
prefab('fuji_snow_bush', '雪をかぶった低木', 'fuji')

# A self-contained sloped rock cutting with pinned diamond wire on its face.
for i in range(6):
    for j in range(3):
        stone(['4c5050', '605f57', '70665c'][(i+j)%3], i-2.5, j+.36,
              -.48*j, .87, .92, .74, i+j)
for x in [-3, 0, 3]:
    beam(steel, (x, 0, .99), (x, 3.24, -.54), .058)
    for y in [.2, 1.55, 3.12]:
        box(steel, x, y, .99-y*.472, .21, .21, .11, edge=.02)
for direction in [-1, 1]:
    for i in range(-6, 12):
        a, b = max(0, -i*.54), min(3.24, 6-i*.54)
        if b > a:
            beam('9ca5a0', (direction*(i*.54+a-3), a, .99-a*.472),
                 (direction*(i*.54+b-3), b, .99-b*.472), .019, 4)
prefab('hakone_rock_net', '切り通し斜面の落石ネット', 'hakone')

# Basalt ribs above a fractured lava flow, with pockets of blown snow.
for i in range(8):
    x, z = (i%4-1.5)*1.32, i//4*1.2
    h = .76 + .95*(1+sin(i*1.23)) - .48*(i//4)
    stone('33323b', x, .18, z, 1.25, .46, .98, i)
    beam(['49444b', '635353', '403d46'][i%3], (x, .1, z), (x+.28, h, z), .79, 6)
    stone(ice, x+.28, h, z, .86, .25, .83, i)
    for j in range(2):
        stone('573f3e', x+j*.46, .21, z+.89, .49, .35, .46, i+j)
prefab('fuji_lava_flow', '岩塊と溶岩流の露頭', 'fuji')

# Shrine stair landing and vermilion gate with swept ends.
for i in range(5):
    h = (i+1)*.155
    box('86848a', 0, h/2, -i*.2, 3.75, h, 3.25-i*.4, edge=.024)
for s in [-1, 1]:
    x = s*1.36
    beam(ink, (x, .76, -.85), (x, 1.26, -.85), .21)
    beam('d44224', (x, 1.24, -.85), (x*.93, 4.58, -.85), .167, 14)
    box(ink, s*2.45, 4.68, -.85, .83, .2, .54, s*.17)
    box(snow, s*2.45, 4.82, -.85, .85, .105, .56, s*.17)
box('d44224', 0, 3.67, -.85, 4.29, .21, .19)
box(red, 0, 4.41, -.85, 4.78, .29, .32)
box(ink, 0, 4.61, -.85, 4.19, .2, .54)
box(snow, 0, 4.75, -.85, 4.19, .105, .56)
box(gold, 0, 4.04, -.73, .52, .72, .1)
box(ink, 0, 4.04, -.67, .45, .65, .04)
prefab('fuji_gate_steps', '石段と雪の鳥居', 'fuji')

# Open purification pavilion with bamboo spout and ladles.
box('68676b', 0, .18, 0, 3.5, .36, 2.44, edge=.04)
for side in [-1, 1]:
    for z in [-.92, .92]:
        box(oak, side*1.42, 1.58, z, .19, 2.52, .19)
        beam(cedar, (side*1.42, 2.19, z), (side*.77, 2.79, z), .077)
    box(ink, side*.98, 3.03, 0, 2.12, .2, 2.94, -side*.32)
    box(snow, side*.98, 3.16, 0, 2.12, .11, 2.98, -side*.32)
    box(timber, 0, 2.69, side*.93, 3.47, .17, .24)
    box('929393', 0, 1.07, side*.51, 2.13, .2, .14)
    box('929393', side*.995, 1.07, 0, .14, .2, .91)
box('75787c', 0, .67, 0, 2.13, .63, 1.16, edge=.06)
box('4c9baf', 0, 1.053, 0, 1.89, .1, .89)
beam('859353', (0, .33, -.74), (0, 1.62, -.74), .071)
beam('afb064', (0, 1.59, -.77), (0, 1.48, -.06), .075)
for x in [-.65, .65]:
    beam(cedar, (x, 1.2, -.47), (x, 1.2, .65), .033)
    beam(cedar, (x, 1.17, -.41), (x, 1.31, -.41), .116)
prefab('fuji_temizu', '竹樋と柄杓の手水舎', 'fuji')

export(out / 'alpine-kit.raw.glb')
# Arrange only the editable, not the portable, file as a readable gallery.
for obj, x in zip(models, range(-28, 29, 8)):
    obj.location.x = x
scene.tool_settings.transform_pivot_point = 'INDIVIDUAL_ORIGINS'
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'Blender' / 'alpine-kit.blend'))
(out / 'Metadata' / 'alpine-kit.json').write_text(
    json.dumps(inventory, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
