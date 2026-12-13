"""Build original Shonan shoreline furniture. Blender: blender -b -t 2 -P tools/build-shonan-coast.py -- OUTPUT_DIRECTORY."""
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
    parent['kind']='reusable roadside prop';parent['unit']='meter'
    groups={}
    for o in pending:groups.setdefault(o.data.materials[0],[]).append(o)
    for m,group in sorted(groups.items(),key=lambda p:p[0].name):
        bpy.ops.object.select_all(action='DESELECT')
        for o in group:o.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        if len(group)>1:bpy.ops.object.join()
        o=bpy.context.object;o.name=f'{name}__{m.name}';o.parent=parent
    pending.clear()

teal=material('Beach hut seafoam',(.08,.31,.29),.64)
coral=material('Canopy red',(.58,.11,.055),.81)
dark_glass=material('Smoked architectural glass',(.07,.16,.18),.23,.25)
brass=material('Weathered bronze',(.32,.22,.13),.4,.62)
rope=material('Natural rubber rope',(.18,.13,.072),.87)

# Beach snack kiosk: usable on its own, with a proper sunshade and shutter relief.
box('Kiosk deck',(0,0,.13),(3.32,2.21,.26),oak,.035)
box('Boarded hut',(0,0,1.45),(2.94,1.94,2.65),teal,.043)
box('Flat canopy',(0,-.18,2.92),(3.28,2.45,.17),oak,.032)
for z in [.45,.72,1.0,1.28,1.56,1.84,2.12,2.40,2.66]:
    for side in [-1,1]:
        box('Siding joint',(side*1.477,0,z),(.018,1.88,.026),green)
    box('Rear siding joint',(0,.977,z),(2.89,.018,.026),green)
box('Counter recess',(0,-.98,1.52),(2.32,.045,1.20),dark_glass,.03)
box('Serving counter',(0,-1.10,1.07),(2.52,.32,.095),oak,.015)
for x in [-1.17,0,1.17]:box('Window mullion',(x,-1.012,1.58),(.065,.08,1.28),white,.009)
for i in range(12):
    x=(i-5.5)*.232
    bar=box('Awning fabric panel',(x,-1.50,2.52),(.23,.99,.067),coral if i%2==0 else white,.012)
    bar.rotation_euler[0]=.165
    box('Awning valance',(x,-1.97,2.39),(.23,.033,.185),coral if i%2==0 else white,.014)
for y in [-1.03,.79]:
    for x in [-1.28,1.28]:box('Corner stile',(x,y,1.43),(.081,.072,2.52),white,.009)
box('Decorated fascia',(0,-1.08,2.74),(1.92,.05,.18),sand,.012)
word('SHONAN BEACH',(0,-1.11,2.685),.135,teal)
prefab('beach_kiosk')

# Shower bay with a drain, a stainless supply pipe and perforated nozzle.
for y in [-.42,-.21,0,.21,.42]:
    box('Non-slip deck board',(0,y,.064),(1.26,.185,.11),oak,.012)
box('Linear drain',(0,-.43,.121),(1.08,.09,.020),dark)
for x in [(-.49+.083*j) for j in range(13)]:
    box('Drain cover grate',(x,-.43,.135),(.024,.081,.016),zinc,.003)
line('Shower column',(0,.34,.13),(0,.34,2.17),.034,zinc)
line('Gooseneck',(0,.34,2.17),(0,-.05,2.17),.028,zinc)
line('Spray head',(0,-.05,2.18),(0,-.05,2.10),.096,zinc,18)
for x in [-.034,0,.034]:
    for y in [-.084,-.05,-.016]:line('Nozzle',(x,y,2.105),(x,y,2.094),.008,dark,6)
box('Supply cover',(0,.33,.94),(.27,.145,.35),blue,.02)
line('Cross-handle',(-.104,.247,1.04),(.104,.247,1.04),.024,brass,10)
box('Hook rail',(0,.43,1.54),(.82,.085,.105),oak,.012)
prefab('beach_shower')

# Aid station: louvers, access door frame and readable face.
box('Raised foot',(0,0,.135),(2.64,1.71,.27),stone,.045)
box('Medic cabin',(0,0,1.40),(2.38,1.53,2.28),white,.040)
box('Edge cap',(0,-.03,2.61),(2.65,1.79,.16),blue,.035)
box('Tinted door',(.51,-.784,1.24),(.76,.043,1.84),dark_glass,.022)
for x in [.13,.89]:box('Door frame',(x,-.814,1.24),(.041,.025,1.91),zinc,.006)
box('Door grip',(.82,-.86,1.20),(.037,.04,.24),zinc,.006)
box('Sign plaque',(-.53,-.785,1.73),(.65,.034,.66),sand,.022)
box('Aid mark vertical',(-.53,-.813,1.73),(.108,.016,.38),red)
box('Aid mark horizontal',(-.53,-.817,1.73),(.38,.016,.108),red)
word('FIRST AID',(-.53,-.811,1.31),.099,blue)
for z in [.65,.71,.77,.83,.89]:
    box('Door ventilation louver',(-.56,-.785,z),(.72,.025,.029),zinc,.006)
prefab('beach_aid')

# Coastal walkway railing. Two metric spans and rounded rope swags.
for x in [-1.25,0,1.25]:
    line('Pier fence post',(x,0,0),(x,0,.88),.047,oak,10)
    line('Post cap',(x,0,.865),(x,0,.94),.056,brass,10,.036)
for offset in [-.625,.625]:
    for h in [.33,.67]:
        prev=None
        for k in range(9):
            u=k/8
            p=(offset+1.25*(u-.5),-.014,h-.16*4*u*(1-u))
            if prev:line('Rope rail',prev,p,.019,rope,8)
            prev=p
prefab('beach_rope_fence')

# Short pre-cast deck stair. Local origin on the lowest step platform.
for i in range(6):
    z=.18+.18*i
    box('Stair concrete tread',(0,.27*i-.65,z*.5),(1.58,.30,z),stone,.024)
    box('Rough contrasting nosing',(0,.27*i-.78,z+.012),(1.49,.052,.025),sand,.005)
for x in [-.73,.73]:
    for i in [0,3,5]:
        y=.27*i-.64;z=.18+.18*i
        line('Stair handrail post',(x,y,z),(x,y,z+.78),.023,zinc)
    line('Stair handrail',(x,-.65,.96),(x,.70,1.86),.024,zinc)
prefab('beach_steps')

# Small working harbor bollard, footplate, bolts, and rope wraps.
box('Mooring base plate',(0,0,.057),(.58,.53,.11),stone,.03)
for x in [-.2,.2]:
    for y in [-.18,.18]:line('Anchor lug',(x,y,.105),(x,y,.142),.026,zinc,6)
line('Cast-iron bollard',(0,0,.11),(0,0,.69),.12,dark,18,.105)
line('Mooring horn',(-.245,0,.62),(.245,0,.62),.056,dark,16)
for z in [.26,.32,.38]:line('Rope wrap',(0,0,z-.019),(0,0,z+.019),.143,rope,18)
prefab('harbor_bollard')

bpy.context.preferences.filepaths.save_version=0
roots=[o for o in bpy.context.scene.objects if o.type=='EMPTY' and o.parent is None]
bpy.ops.export_scene.gltf(filepath=str(out/'shonan-coast-raw.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT')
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
    delta=Vector(((i%3-1)*4.3,(i//3)*4.2,0))
    root.location+=delta;coll.instance_offset=delta
    coll.asset_mark()
    coll.asset_data.description='Original shoreline asset; 1 unit = 1 m; ground origin; Blender front -Y.'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_extras=False;space.shading.color_type='MATERIAL'
            space.region_3d.view_location=(0,2,1)
            space.region_3d.view_distance=14
            space.region_3d.view_rotation=Euler((radians(65),0,radians(12)),'XYZ').to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'shonan-coast.blend'),compress=True)
