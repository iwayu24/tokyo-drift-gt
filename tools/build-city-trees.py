"""Original modelled street trees. blender -b -t 2 -P tools/build-city-trees.py -- OUTPUT."""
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

bark=material('Bark · warm gray',(.18,.114,.062))
pink_bark=material('Bark · dusky cherry',(.225,.125,.105))
pine_bark=material('Bark · weathered pine',(.126,.093,.065))
green=[material('Zelkova foliage '+str(i),c) for i,c in enumerate([(.078,.198,.063),(.113,.277,.084),(.158,.332,.092)])]
gold=[material('Ginkgo foliage '+str(i),c) for i,c in enumerate([(.51,.365,.055),(.72,.529,.064),(.83,.686,.13)])]
pink=[material('Cherry blossom '+str(i),c) for i,c in enumerate([(.60,.239,.29),(.77,.388,.424),(.90,.601,.603)])]
pine=[material('Pine needles '+str(i),c) for i,c in enumerate([(.046,.130,.092),(.070,.186,.116),(.089,.24,.147)])]
shrubs=[material('Holly leaves '+str(i),c) for i,c in enumerate([(.065,.165,.096),(.087,.236,.123),(.138,.286,.149)])]
steel=material('Tree grate · cast iron',(.075,.082,.082),.62)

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

configs=[
 ('street_zelkova',7452,6.2,1.64,bark,green,8),
 ('street_ginkgo',1178,7.4,1.32,bark,gold,7),
 ('street_cherry',3141,4.9,1.89,pink_bark,pink,8),
 ('street_pine',7351,4.6,1.46,pine_bark,pine,6),
 ('street_holly',9912,1.82,.86,bark,shrubs,6),
]
roots=[]
for name,seed,height,radius,wood,palette,count in configs:
    rng=random.Random(seed);parts=[]
    if name=='street_holly':
        root_radius=.08;fork_z=.55
    else:
        root_radius=.17;fork_z=height*.39
        ring(parts,.52,steel)
    fork=(rng.uniform(-.12,.12),rng.uniform(-.12,.12),fork_z)
    limb(parts,(0,0,0),fork,root_radius,root_radius*.77,wood)
    limb(parts,fork,(fork[0]+.19,fork[1]-.15,height*.80),root_radius*.75,root_radius*.18,wood)
    for branch in range(count):
        s=branch/max(1,count-1)
        ang=branch*2.399+rng.uniform(-.19,.19)
        spread=radius*(.55 + .30*(1-s))
        if name=='street_pine':
            spread*=1.19 if branch%3==0 else .76
        z=height*(.55+.38*s)+rng.uniform(-.11,.11)
        a=(fork[0]+.05*s,fork[1]-.05*s,fork_z+height*.245*s)
        b=(cos(ang)*spread*.65,sin(ang)*spread*.65,z*.86)
        c=(cos(ang)*spread,sin(ang)*spread,z)
        limb(parts,a,b,root_radius*(.39-.16*s),root_radius*.19,wood,7)
        limb(parts,b,c,root_radius*.19,root_radius*.055,wood,6)
        for j in range(5):
            ph=ang+j*1.6
            small=radius*rng.uniform(.25,.49)
            center=(c[0]+cos(ph)*small*.46,c[1]+sin(ph)*small*.46,z+rng.uniform(-.42,.45))
            crown=(small*(1.31 if name=='street_pine' else 1),small,small*(.48 if name=='street_pine' else .92))
            leaf(parts,center,crown,palette[(branch+j)%3],rng,2 if (j%3==0) else 1)
    leaf(parts,(.1,-.04,height*.93),(radius*.43,radius*.43,radius*.46),palette[1],rng,2)
    root=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(root)
    roots.append(root)
    groups={}
    for obj in parts:groups.setdefault(obj.data.materials[0],[]).append(obj)
    for m,objs in sorted(groups.items(),key=lambda v:v[0].name):
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:o.select_set(True)
        bpy.context.view_layer.objects.active=objs[0]
        if len(objs)>1:bpy.ops.object.join()
        o=bpy.context.object;o.parent=root;o.name=name+'__'+m.name
bpy.ops.export_scene.gltf(filepath=str(out/'city-trees-raw.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT')
portable=out/'GLB';portable.mkdir(exist_ok=True)
for i,root in enumerate(roots):
    children=list(root.children_recursive)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root,*children]:o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(portable/(root.name+'.glb')),use_selection=True,export_format='GLB',
        export_yup=True,export_materials='EXPORT',export_animations=False)
    c=bpy.data.collections.new(root.name);bpy.context.scene.collection.children.link(c)
    for o in [root,*children]:
        for col in list(o.users_collection):col.objects.unlink(o)
        c.objects.link(o)
    pos=Vector(((i-2)*5.2,0,0));root.location+=pos;c.instance_offset=pos;c.asset_mark()
    c.asset_data.description='Original street foliage; ground-centre origin; metre units.'
for screen in bpy.data.screens:
    for a in screen.areas:
        if a.type=='VIEW_3D':
            sp=a.spaces.active;sp.overlay.show_extras=False;sp.shading.color_type='MATERIAL'
            sp.region_3d.view_location=(0,0,3.1);sp.region_3d.view_distance=24
            sp.region_3d.view_rotation=Euler((radians(70),0,radians(7)),'XYZ').to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'city-trees.blend'),compress=True)
