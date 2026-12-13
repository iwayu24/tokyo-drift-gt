"""Mountain lake and bridge prefabs. No external fonts or textures.
blender -b -t 2 --factory-startup --python-exit-code 1 -P tools/build-lakeside-kit.py -- /tmp/lakeside
npx --yes @gltf-transform/cli@4.5.1 draco /tmp/lakeside/lakeside-kit.raw.glb public/models/lakeside-kit.glb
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
paint = bpy.data.materials.new('Lakeside / vertex colours')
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


def prefab(name, label, stage="hakone", centred=False):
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
        vertex.co -= offset if not centred else Vector((0, 0, 0))
    obj.data.update()
    bpy.context.view_layer.update()
    assert len(obj.data.materials) == 1 and len(obj.data.color_attributes) == 1
    models.append(obj)
    parts.clear()
    export(out / 'GLB' / (name + '.glb'), True)
    w, d, h = obj.dimensions
    inventory.append(dict(root=name, label=label, stage=stage, size_m=[round(t, 3) for t in (w, h, d)],
                          triangles=sum(len(f.vertices)-2 for f in obj.data.polygons),
                          materials=[paint.name], pivot="midpoint" if centred else "ground-centre", front='+Z', up='+Y'))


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


concrete, slate, zinc, vermilion = '908e85', '3f4a52', 'c7d0cf', 'dd412e'

# Three-space pullout with inset drains, wheel stops and a parking flag.
box(slate, 0, 1, 0, 8.8, 2, 5.8, edge=.03)
for x in [-4.2, -1.4, 1.4, 4.2]:
    box(cream, x, 2.01, 0, .095, .018, 5.35)
for x in [-2.8, 0, 2.8]:
    for side in [-1, 1]:
        box(concrete, x+side*.78, 2.08, -1.92, .62, .16, .19, edge=.035)
        box(gold, x+side*.78, 2.09, -1.82, .23, .06, .015)
    box(ink, x, 2.009, -2.58, 2.6, .014, .24)
    for j in range(17):
        box(steel, x-1.2+j*.15, 2.022, -2.58, .045, .015, .24)
beam(zinc, (-3.9, 2, -2.3), (-3.9, 4.78, -2.3), .064)
box('175a92', -3.9, 4.3, -2.23, .92, .92, .09, edge=.035)
text(snow, 'P', -3.9, 4.3, -2.17, .88)
prefab('hakone_pullout', '排水溝・輪止め付き湖畔駐車区画')

# Timber belvedere on a stepped masonry plinth, with slatted seat and telescope.
box(concrete, 0, .96, 0, 6, 1.92, 4)
for i in range(20):
    box(oak if i%2 else cedar, 0, 1.97, i*.2-1.9, 6, .1, .193)
for x in [-2.85,-1.425,0,1.425,2.85]:
    box(timber, x, 2.56, -1.84, .12, 1.11, .12)
for h in [2.36, 2.69, 3.07]:
    box(oak, 0, h, -1.84, 5.89, .093, .11)
for x in [-2.2,-.65]:
    box(ink, x, 2.24, .6, .11, .46, .55)
    box(ink, x, 2.54, .92, .09, 1.03, .09)
for i in range(4):
    box(cedar, -1.425, 2.5, .35+.14*i, 2, .078, .122, edge=.012)
    box(oak, -1.425, 2.67+.12*i, .85, 2, .1, .06)
for y, r, h in [(2.02, .24, .14), (2.16, .087, 1.11), (3.27, .16, .19)]:
    beam(steel, (1.5,y,-.91), (1.5,y+h,-.91), r, 12)
for x in [1.418,1.582]:
    beam(teal, (x,3.48,-1.21), (x,3.41,-.72), .088, 12)
    beam(ink, (x,3.41,-.72), (x,3.40,-.66), .062, 12)
prefab('hakone_belvedere', '望遠鏡とベンチの展望デッキ')

# Pair of boxed pylons, gusseted portal and tension saddles. Deck at local y=2.
for s in [-1,1]:
    x = s*9.4
    box(slate, x, 1, 0, 2.32, 2, 3.2, edge=.13)
    box(vermilion, x, 20, 0, 1.45, 37, 1.76, edge=.1)
    for z in [-.93,.93]:
        for u in [-.59,.59]:
            box(red, x+u, 20, z, .15, 37, .16)
        for y in range(4,38,4):
            box(red, x, y, z, 1.47, .2, .14)
            for u in [-.45,.45]:
                beam(zinc,(x+u,y,z),(x+u,y,z*1.11),.046,6)
    box(ink,x,38.57,0,1.65,.48,2.28,edge=.09)
    beam(steel,(x-.57,38.75,0),(x+.57,38.75,0),.54,12)
    box(gold,x,39.4,0,.42,.33,.42,edge=.06)
    for y in [15,34]:
        box(red, s*7.28, y-1.5, 0, 4.89, .65, .94, s*-pi/4)
for y in [15,34]:
    box(vermilion,0,y,0,18.8,1.23,1.21)
    for h in [-.63,.63]:
        box(red,0,y+h,0,18.8,.13,1.43)
for i in range(8):
    box(red, -8.225+i*2.35, 24.5, 0, 18.2,.32,.47, atan(17.9/2.35)*(-1)**i)
prefab('hakone_portal', '鋼製主塔・補強リブ・ケーブルサドル')

for s in [-1,1]:
    box(concrete, 0, .58, s*1.27, 2.4, 1.16, 1.45, edge=.09)
box(concrete, 0, 1.66, 0, 2.22, 2.5, 3.7, edge=.12)
box(slate, 0, 2.91, 0, 1.91, .28, 2.41)
for x in [-.68,.68]:
    for z in [-.88,.88]:
        beam(steel,(x,3,z),(x,3.24,z),.12,6)
beam(red,(-.69,3.26,0),(.69,3.26,0),.39,12)
prefab('hakone_anchor', '吊橋の定着ブロック・アンカーボルト')

# Directional modules use centred pivots so the runtime can join endpoints.
for x in [-8.9,8.9]:
    for y in [-1,1]:
        box(slate,x,y,0,.44,.16,8)
    for i in range(4):
        z = -4+i*2
        beam(steel,(x,-1,z),(x,1,z+2),.11,6)
        beam(steel,(x,1,z),(x,-1,z+2),.11,6)
        box(slate,x,-.02,z,.23,2,.21)
box(slate,0,.93,0,18.2,.16,8)
for z in [-3.9,0,3.9]:
    box(steel,0,-.84,z,17.9,.23,.23)
prefab('hakone_truss', '吊橋の補剛桁・床版', centred=True)
for name,label,r in [('main','主索',.144),('drop','垂直吊材',.045)]:
    beam(slate,(0,0,-4),(0,0,4),r,10)
    for z in [-3.9,3.9]:
        beam(zinc,(0,0,z-.1),(0,0,z+.1),r*1.4,10)
    prefab('hakone_'+name+'_cable', '吊橋の'+label, centred=True)

# Post sleeves align with and retain the original illuminated post caps.
box(steel,0,.075,0,.37,.15,.36,edge=.02)
box(zinc,0,.49,0,.21,.74,.21)
for x in [-.134,.134]:
    for z in [-.125,.125]:
        beam(ink,(x,.15,z),(x,.19,z),.023,6)
box(ink,0,.63,.112,.15,.24,.035)
box(gold,0,.66,.136,.102,.13,.022)
prefab('hakone_rail_post','防護柵の支柱・反射板')
for j in range(7):
    angle = j*pi/12
    box(zinc, .56*sin(angle), .65, .56*(1-cos(angle)), .168,.36,.06).rotation_euler.z = -angle
    box(gold if j%2 else ink, .56*sin(angle), .65, .56*(1-cos(angle))+.036, .17,.13,.03).rotation_euler.z = -angle
box(steel,-.41,.65,0,.82,.36,.06)
box(slate,-.57,.32,0,.15,.64,.16)
prefab('hakone_rail_end','防護柵の巻き込み端末')

for i in range(16):
    x = i*.5-3.75
    box(cedar if i%3 else oak,x,1.52,0,.484,.16,2.8)
    box(snow,x,1.63,-.95,.488,.065,.8+.14*cos(i))
for z in [-1.18,1.18]:
    box(timber,0,1.3,z,8,.32,.18)
    for x in [-3.8,-2,0,2,3.8]:
        beam(timber,(x,0,z),(x,2.68,z),.094)
        beam(snow,(x,2.68,z),(x,2.76,z),.105)
    box(oak,0,2.61,z,8,.12,.16)
    box(snow,0,2.69,z,8,.046,.18)
    beam(zinc,(-4,2.14,z),(4,2.14,z),.035)
prefab('fuji_boardwalk','積雪した湖岸の木道','fuji')

for j in range(15):
    x, z = (j%5-2)*1.5, (j//5-1)*1.33
    stone(['77aab9','a8d5e1','8ec0d5'][j%3], x,.16,z,1.45,.31+.12*cos(j),1.25,j)
    if j%3:
        stone(snow,x,.35,z,1.04,.27,.91,j)
prefab('fuji_ice_shelf','湖岸の重なった氷板と吹き溜まり','fuji')
for j in range(17):
    x,z = sin(j*1.43)*1.1, cos(j*1.43)*.53
    y = 1.1+.25*sin(j)
    beam(cedar,(x,0,z),(x+.17,y,z),.018,5)
    beam(oak,(x+.17,y,z),(x+.24,y+.24,z),.041,6)
    stone(ice,x,.1,z,.31,.19,.27,j)
prefab('fuji_reeds','氷結湖の枯れガマ群落','fuji')

export(out / 'lakeside-kit.raw.glb')
for i, obj in enumerate(models):
    obj.location.x = (i%4-1.5)*24
    obj.location.y = (i//4-1)*16
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'Blender' / 'lakeside-kit.blend'))
(out / 'Metadata' / 'lakeside-kit.json').write_text(
    json.dumps(inventory, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
