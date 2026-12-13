"""Blender GLB repairs with embedded original texture. Run: blender -b -P tools/build-ginza-repairs.py -- OUT."""
from pathlib import Path
import math, random, struct, sys, zlib
import bpy

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
portable = out / 'GLB'
portable.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0
types = [
    ('ginza_utility_cut', 2.95, 5.60, (65,66,68)),
    ('ginza_cold_patch', 1.60, 2.35, (48,50,52)),
    ('ginza_resurface_strip', 3.15, 8.40, (76,75,74)),
    ('ginza_crack_mosaic', 2.80, 3.50, (62,60,57)),
]

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind+data))

def alpha_texture(path, kind, tint):
    w, h = 128, 256
    rnd = random.Random(5433 + kind)
    stripes = [rnd.uniform(-1,1) for _ in range(64)]
    # Voronoi edges in weathered asphalt, filled with a narrow blackish tar band.
    cells = [(rnd.uniform(-1.1,1.1),rnd.uniform(-1.1,1.1)) for _ in range(23)]
    data = bytearray()
    for row in range(h):
        data.append(0)
        v = row/(h-1)*2-1
        for col in range(w):
            u = col/(w-1)*2-1
            vj = v + .008*math.sin(34*u) + (rnd.random()-.5)*.021
            uj = u + .015*math.sin(29*v) + (rnd.random()-.5)*.025
            if kind == 0:
                d = max(abs(uj)/.81, abs(vj + .09*u)/.90)
            elif kind == 1:
                theta = math.atan2(vj,uj)
                d = math.hypot(uj*.94,vj) / (.78 + .11*math.sin(5*theta) + .065*math.cos(9*theta))
            elif kind == 2:
                d = max(abs(uj + .10*math.sin(3*v))/.87, abs(vj)/.91)
            else:
                d = math.hypot(uj*.96,vj)/(.86 + .07*math.sin(uj*15) + .055*math.cos(vj*20))
            noise = rnd.uniform(-11,10) + (rnd.uniform(12,30) if rnd.random() < .072 else 0)
            noise += 4*math.sin(8*u+v*6) + 3*math.cos(22*v+10*u)
            if kind == 2:
                noise += stripes[col//2]*5
                if abs(uj+.42)<.055 or abs(uj-.38)<.055:
                    noise -= 8
            if kind == 3:
                ds = sorted((uj-x)**2+(vj-y)**2 for x,y in cells)
                d_crack = ds[1]-ds[0]
                noise -= (17 if d_crack < .010 else 7 if d_crack < .018 else 0)
            if .959 < d < 1.016 and kind in (0,1):
                noise -= 25
            # Complete transparency at the texture boundary; no color fringe on neighboring asphalt.
            a = round(255*max(0,min(1,(1.025-d)/(.06 if kind < 2 else .18))))
            data.extend([round(min(255,max(0,c+noise))) for c in tint]+[a])
    header = struct.pack('>2I5B', w,h,8,6,0,0,0)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(data,9))+chunk(b'IEND',b''))

def export(path, selected=False):
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=selected,
        export_yup=True,export_materials='EXPORT',export_animations=False)

for i, (name, width, length, tint) in enumerate(types):
    tex = out / (name+'.png')
    alpha_texture(tex,i,tint)
    image = bpy.data.images.load(str(tex))
    image.pack()
    image.filepath = '//'+tex.name
    coll = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(coll)
    mesh = bpy.data.meshes.new(name+'__quad')
    mesh.from_pydata([(-width/2,-length/2,0),(width/2,-length/2,0),
        (width/2,length/2,0),(-width/2,length/2,0)],[],[(0,1,2,3)])
    mesh.update()
    uv = mesh.uv_layers.new(name='UVMap')
    for idx, coord in enumerate(((0,0),(1,0),(1,1),(0,1))): uv.data[idx].uv = coord
    obj = bpy.data.objects.new(name,mesh)
    coll.objects.link(obj)
    mat = bpy.data.materials.new(name+' asphalt')
    mat.use_nodes = True
    mat.use_backface_culling = True
    image_node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    image_node.image = image
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = (.72,.86,.64,.89)[i]
    mat.node_tree.links.new(image_node.outputs['Color'],shader.inputs['Base Color'])
    # The glTF exporter recognizes greater-than Alpha as MASK, avoiding translucent depth sorting.
    threshold = mat.node_tree.nodes.new('ShaderNodeMath')
    threshold.operation = 'GREATER_THAN';threshold.inputs[1].default_value = .50
    mat.node_tree.links.new(image_node.outputs['Alpha'],threshold.inputs[0])
    mat.node_tree.links.new(threshold.outputs[0],shader.inputs['Alpha'])
    mesh.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    export(portable/(name+'.glb'), True)
    coll.asset_mark()
    coll.asset_data.description = 'Metric road repair decal with centered ground origin and embedded asphalt texture.'
export(out/'ginza-repairs-raw.glb')
for i, (name,*_) in enumerate(types):
    bpy.data.objects[name].location.x = (i-1.5)*5
    bpy.data.collections[name].instance_offset.x = (i-1.5)*5
bpy.ops.wm.save_as_mainfile(filepath=str(out/'ginza-repairs.blend'),compress=True)
