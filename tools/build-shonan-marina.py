"""Build original Shonan marina and tower; run gltf-transform draco shonan-marina-raw.glb public/models/shonan-marina.glb after export. Blender: blender -b -t 2 -P tools/build-shonan-coast.py -- OUTPUT_DIRECTORY."""
from pathlib import Path
from math import pi
import sys, bpy
from mathutils import Vector

out=Path(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '.').resolve()
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system='METRIC'

def material(name, rgb, rough=.65, metal=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*rgb,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb,1); p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    return m
oak=material('Weathered timber',(.33,.20,.10),.89)
stone=material('Cast granite',(.28,.30,.32),.83)
zinc=material('Galvanized steel',(.37,.41,.44),.39,.65)
mirror=material('Polished convex glass',(.72,.84,.89),.15,.84)
dark=material('Charcoal hardware',(.042,.052,.057),.7,.24)
white=material('Reflective white paint',(.82,.87,.92))
snow=material('Packed snow',(.87,.93,.98),.91)
orange=material('Roadside signal orange',(.77,.18,.051),.46)
yellow=material('Visibility yellow',(.86,.67,.085),.48)
green=material('Harbor green enamel',(.042,.26,.27),.4,.18)
blue=material('Ocean blue epoxy',(.055,.26,.44),.43)
red=material('Vermilion paint',(.52,.073,.053),.55)
sand=material('Off-white signage',(.76,.69,.55),.75)

pending=[]
def tag(o, m):
    o.data.materials.append(m); pending.append(o); return o
def box(name, xyz, dims, m, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz); o=bpy.context.object; o.name=name; o.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        b=o.modifiers.new('Machined edges','BEVEL'); b.width=bevel; b.segments=1
        bpy.ops.object.modifier_apply(modifier=b.name)
    return tag(o,m)
def line(name, a, b, radius, m, sides=10, top=None):
    d=Vector(b)-Vector(a); v=(Vector(b)+Vector(a))*.5
    bpy.ops.mesh.primitive_cone_add(vertices=sides,radius1=radius,radius2=radius if top is None else top,depth=d.length,location=v)
    o=bpy.context.object; o.name=name; o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','Y')
    return tag(o,m)
def word(value, xyz, size, m):
    bpy.ops.object.text_add(location=xyz,rotation=(pi/2,0,0)); o=bpy.context.object
    o.data.body=value; o.data.size=size; o.data.align_x='CENTER'; o.data.resolution_u=1
    bpy.ops.object.convert(target='MESH');return tag(bpy.context.object,m)
def prefab(name):
    parent=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(parent)
    parent['kind']='reusable coastal asset';parent['unit']='meter'
    groups={}
    for o in pending:groups.setdefault(o.data.materials[0],[]).append(o)
    for m,group in sorted(groups.items(),key=lambda p:p[0].name):
        bpy.ops.object.select_all(action='DESELECT')
        for o in group:o.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        if len(group)>1:bpy.ops.object.join()
        o=bpy.context.object;o.name=f'{name}__{m.name}';o.parent=parent
    pending.clear()

from math import cos, sin, tau
glass=material('Turquoise glazing',(.035,.21,.27),.17,.34)
leaf=material('Evergreen',(.042,.195,.063))
lime=material('Sunlit leaves',(.19,.39,.08))
lamp=material('Lantern glass',(.96,.72,.27))
bs=lamp.node_tree.nodes['Principled BSDF'].inputs
bs['Emission Color'].default_value=(1,.69,.19,1);bs['Emission Strength'].default_value=2.4

def radial(i,n,r,z):
    a=i*tau/n
    return (r*cos(a),r*sin(a),z)

def cylinder(z,h,r,m,top=None):
    line('Drum',(0,0,z),(0,0,z+h),r,m,32,top)
def surface(name,v,f,m):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f);mesh.update()
    o=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(o);tag(o,m)
    return o

# The summit shell deliberately encloses the game's simple fallback beacon.
cylinder(-4,47.5,5.23,white,3.46)
cylinder(42,1.7,3.58,zinc,6.93)
cylinder(43.7,4.86,6.89,glass,7.05)
cylinder(48.56,.53,7.33,white)
cylinder(49.09,2.36,3.83,green,3.18)
cylinder(51.45,4.44,3.11,lamp)
cylinder(55.89,1.79,3.75,green,.53)
cylinder(57.68,2.35,.19,zinc,.082)
for i in range(16):
    line('Mullion',radial(i,16,6.9,43.71),radial(i,16,7.06,48.54),.104,white,8)
    if i%2:continue
    line('Lantern bars',radial(i,16,3.13,51.39),radial(i,16,3.13,55.9),.1,dark,8)
    for j in range(4):
        z=1+10*j;r=5.18-.37*j
        for d in (-1,1):
            line('Lattice',radial(i,16,r,z),radial(i+d,16,r-.37,z+10),.161,zinc,8)
for z in (1,11,21,31,41):
    cylinder(z,.44,5.36-.037*z,green)
prefab('marina_lighthouse')

# Annular observation terrace: independent asset at finished floor height.
for i in range(32):
    a=(i+.5)*tau/32
    plank=box('Cantilever deck',radial(i+.5,32,7.67,-.18),(2.08,1.634,.34),oak,.022)
    plank.rotation_euler.z=a
    line('Post',radial(i,32,8.49,-.1),radial(i,32,8.49,1.28),.067,white,8)
    for z in (.42,1.24):line('Handrail',radial(i,32,8.49,z),radial(i+1,32,8.49,z),.038,zinc,8)
    if i%2==0:line('Corbel',radial(i,32,8.36,-.29),radial(i,32,3.31,-3.52),.194,white,8)
prefab('marina_terrace')

# 4m outboard bridge fascia and pedestrian handrail. Local length axis Y.
box('Web',(0,0,-.72),(.18,4.01,1.16),green)
for z in (-1.32,-.17):
    box('Flange',(0,0,z),(.63,4.01,.13),white)
for y in (-1.91,0,1.91):
    box('Rib',(0,y,-.73),(.48,.109,1.09),green)
    box('Baluster',(0,y,.49),(.09,.09,1.31),white)
for z in (.19,.95,1.12):box('Guard tube',(0,0,z),(.082,4.01,.069),zinc)
prefab('marina_girder')

box('Abutment',(0,0,-4.2),(1.39,2.64,7.47),stone,.085)
box('Crown',(0,0,-.43),(1.67,2.89,.61),stone,.045)
for y in (-.96,0,.96):
    box('Bearing',(0,y,-.094),(.95,.44,.175),dark,.018)
    box('Tie',(0,y,-3.86),(1.57,.173,6.18),sand,.039)
prefab('marina_abutment')

# Bent pinnate palm blades, with folded ridges and serrated edges.
def frond(i,n,h,r,rise,m):
    verts=[];faces=[]
    a=i*tau/n
    for j in range(13):
        t=j/12
        span=(.017+sin(t*pi)**.72*(.13 if j%2 else .082))*r
        z=h+r*(rise*t-.72*t*t)
        for k in (-1,0,1):
            verts.append((r*t*cos(a)-k*span*sin(a),r*t*sin(a)+k*span*cos(a),z-abs(k)*span*.63))
        if j:
            p=j*3
            faces.extend([(p-3,p,p+1,p-2),(p-2,p+1,p+2,p-1)])
    surface('Folded leaf',verts,faces,m)
line('Tall trunk',(0,0,-.76),(0,0,7.85),.39,oak,10,.183)
for i in range(10): line('Bark',(0,0,6+i*.18),(0,0,6.12+i*.18),.239,sand,9,.194)
for i in range(15): frond(i,15,7.76,3.16-.35*(i%3),.39+.41*(i%3),leaf if i%3!=2 else lime)
prefab('marina_palm')
for i in range(19):frond(i,19,.13,1.11-.133*(i%4),.92+.19*(i%4),lime if i%2 else leaf)
for i in range(7):
    line('Grass',radial(i,7,.12,-.36),radial(i,7,.49,.92),.028,lime,6)
    line('Plume',radial(i,7,.49,.92),radial(i,7,.59,1.23),.077,sand,7,.017)
prefab('marina_dunes')

# Yacht with curved hull, contrasting boot stripe, washboard, stays and shaped sails.
for layer,(low,high,m) in enumerate([(-.69,.29,blue),(.29,.39,orange),(.39,.96,white)]):
    verts=[];faces=[]
    for i,(y,r) in enumerate([(-5.8,.04),(-4.29,.85),(-2.1,1.48),(.8,1.69),(3.11,1.56),(4.91,1.21)]):
        for z,s in ((low,-1),(low,1),(high,1),(high,-1)):
            verts.append((r*s*(.78+.217*z),y,z+.24*(abs(y)/5.8)**3))
        if i:
            for j in range(4):
                n=4*i+j;k=4*i+(j+1)%4
                faces.append((n-4,n,k,k-4))
    faces += [(0,1,2,3),(23,22,21,20)]
    surface('Hull',verts,faces,m)
box('Cabin',(0,.21,1.31),(2.25,3.32,.59),glass,.14)
box('Cabin cap',(0,.21,1.65),(2.38,3.51,.122),white,.05)
line('Mast',(0,-.85,1.52),(0,-.85,14.4),.104,zinc,12,.049)
for end in (-5.49,4.48):
    line('Stay',(0,end,1.16),(0,-.85,14.23),.027,dark,6)
    span=end+.85
    for i in range(6):
        def point(t,u):return (.4*sin(pi*u)*(1-t),-.85+span*(1-t)*u*.89,2.14+11.76*t)
        a=i/6;b=(i+1)/6
        surface('Sail panel',[point(a,.04),point(a,.53),point(a,.96),point(b*.99,.96),point(b*.99,.53),point(b*.99,.04)],
                [(0,1,4,5),(1,2,3,4)],orange if i==1 or (i==5 and end<0) else white)
prefab('marina_yacht')

box('Flotation',(0,0,.058),(2.9,11.93,.66),dark,.11)
for i in range(40):
    box('Plank',(0,-5.85+i*.3,.453),(3.14,.288,.13),oak,.009)
for s in (-1,1):
    box('Edge',(1.54*s,0,.299),(.111,12,.19),zinc)
    for y in (-5.28,5.28):
        line('Pile',(1.28*s,y,-2),(1.28*s,y,1.43),.131,green)
        line('Marker',(1.28*s,y,1.43),(1.28*s,y,1.57),.139,white)
prefab('marina_pontoon')
line('Fender',(0,0,-.37),(0,0,.484),.229,white,16)
for z in (-.42,.418):line('Endcap',(0,0,z),(0,0,z+.122),.235,blue,16)
line('Lanyard',(0,0,.49),(-.222,0,.54),.029,dark)
prefab('marina_fender')

bpy.context.preferences.filepaths.save_version=0
roots=[o for o in bpy.context.scene.objects if o.type=='EMPTY' and o.parent is None]
bpy.ops.export_scene.gltf(filepath=str(out/'shonan-marina-raw.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT')
portable=out/'GLB';portable.mkdir(exist_ok=True)
from mathutils import Euler
from math import radians
for i,root in enumerate(roots):
    name=root.name
    children=list(root.children_recursive)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root,*children]:o.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(portable/(name+'.glb')),use_selection=True,export_format='GLB',
        export_yup=True,export_materials='EXPORT',export_animations=False)
    coll=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(coll)
    for o in [root,*children]:
        for c in list(o.users_collection):c.objects.unlink(o)
        coll.objects.link(o)
    delta=Vector(((i%3-1)*22,(i//3)*19,0))
    root.location+=delta;coll.instance_offset=delta
    coll.asset_mark()
    coll.asset_data.description='Original shoreline asset; 1 unit = 1 m; tower: ground, gallery: deck level, boats/dock: waterline, bridge: deck; Blender front -Y.'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_extras=False;space.shading.color_type='MATERIAL'
            space.region_3d.view_location=(0,19,17)
            space.region_3d.view_distance=88
            space.region_3d.view_rotation=Euler((radians(65),0,radians(12)),'XYZ').to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'shonan-marina.blend'),compress=True)
