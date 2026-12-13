"""Original three-aspect city signals. blender -b -t 2 -P tools/build-city-signals.py -- OUTPUT."""
from pathlib import Path
from math import pi, sin, cos, radians
from mathutils import Vector, Euler
import random, sys, bpy

out=Path(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '.').resolve()
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.preferences.filepaths.save_version=0

def material(name,rgb,rough=.86):
    m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value=(*rgb,1);n.inputs['Roughness'].default_value=rough
    return m

gray=material('Galvanized mast',(.27,.31,.32),.43)
cast=material('Powder-coated hardware',(.092,.109,.12),.65)
black=material('Glazed signal housing',(.030,.038,.045),.42)
steel=material('Cast hardware',(.11,.125,.13),.56)
white=material('Reflective asset plate',(.67,.71,.66),.64)
def store(obj,m,parts):
    obj.data.materials.append(m);parts.append(obj);return obj
def limb(parts,a,b,r1,r2,m,sides=8):
    dv=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=sides,radius1=r1,radius2=r2,depth=dv.length,location=(Vector(a)+Vector(b))*.5)
    o=bpy.context.object;o.rotation_mode='QUATERNION';o.rotation_quaternion=dv.to_track_quat('Z','Y')
    return store(o,m,parts)
def leaf(parts,p,scale,m,rng,sub=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1,location=p)
    o=bpy.context.object;o.scale=scale;o.rotation_euler=(rng.uniform(-.32,.32),rng.uniform(-.32,.32),rng.uniform(0,pi))
    return store(o,m,parts)
def box(parts,p,s,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p)
    o=bpy.context.object;o.dimensions=s;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return store(o,m,parts)
def ring(parts,r,m):
    for i in range(16):
        a=i*pi/8;b=(i+1)*pi/8
        limb(parts,(cos(a)*r,sin(a)*r,.046),(cos(b)*r,sin(b)*r,.046),.019,.019,m,6)


roots=[]
def prefab(name,parts):
    parent=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(parent)
    groups={}
    for o in parts:groups.setdefault(o.data.materials[0],[]).append(o)
    for m,objects in sorted(groups.items(),key=lambda v:v[0].name):
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        if len(objects)>1:bpy.ops.object.join()
        o=bpy.context.object;o.parent=parent;o.name=name+'__'+m.name
    roots.append(parent)

# Ground-centred mast, realistic taper, service hatch, fixing plate, fasteners, arm and stay.
parts=[]
limb(parts,(0,0,0),(0,0,5.38),.118,.081,gray,20)
limb(parts,(0,0,.01),(0,0,.16),.195,.195,cast,16)
limb(parts,(0,0,.28),(0,0,.59),.133,.128,steel,16)
for x,y in [(-.13,-.11),(.13,-.11),(-.13,.11),(.13,.11)]:
    limb(parts,(x,y,.158),(x,y,.194),.028,.028,gray,6)
box(parts,(0,-.119,.55),(.153,.018,.265),cast)
box(parts,(0,-.125,1.38),(.10,.010,.17),white)
limb(parts,(0,0,5.16),(-1.16,0,5.16),.067,.036,gray,12)
limb(parts,(0,0,4.66),(-.88,0,5.16),.028,.026,gray,8)
prefab('signal_mast',parts)

# Visible lenses are supplied by the engine. The GLB preserves separable baffles and hoods.
parts=[]
box(parts,(0,.005,0),(1.61,.39,.49),black)
box(parts,(0,.216,0),(1.52,.071,.41),cast)
for x in [-.50,0,.50]:
    limb(parts,(x,.186,0),(x,.215,0),.201,.201,steel,24)
    # Short open U-shaped hood extends toward the lane (+Y in Blender / -Z in glTF).
    for i in range(12):
        a=.11+(i+.5)*(pi-.22)/12
        u=x+.212*cos(a);z=.213*sin(a)
        o=box(parts,(u,.265,z),(.057,.22,.022),black)
        o.rotation_euler[1]=pi*.5-a
for x in [-.74,.74]:
    for z in [-.183,.183]:
        limb(parts,(x,.207,z),(x,.232,z),.018,.018,gray,6)
prefab('signal_head',parts)

bpy.ops.export_scene.gltf(filepath=str(out/'city-signals-raw.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT')
portable=out/'GLB';portable.mkdir(exist_ok=True)
for i,root in enumerate(roots):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root,*root.children_recursive]:o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(portable/(root.name+'.glb')),use_selection=True,export_format='GLB',
        export_yup=True,export_materials='EXPORT',export_animations=False)
    coll=bpy.data.collections.new(root.name);bpy.context.scene.collection.children.link(coll)
    for o in [root,*root.children_recursive]:
        for c in list(o.users_collection):c.objects.unlink(o)
        coll.objects.link(o)
    delta=Vector((2.8*i,0,1.5*i))
    root.location+=delta;coll.instance_offset=delta;coll.asset_mark()
    coll.asset_data.description='Metric traffic infrastructure. Ground origin for mast; box centre for head.'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'city-signals.blend'),compress=True)
