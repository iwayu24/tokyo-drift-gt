"""Build reusable roadside props. Blender: blender -b -t 2 -P tools/build-scenic-kit.py -- OUTPUT_DIRECTORY."""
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

# Hakone
line('Orange support post',(0,0,0),(0,0,2.5),.055,orange)
line('Mirror retaining bezel',(0,.012,2.36),(0,-.09,2.36),.43,orange,28)
line('Reflective curved face',(0,-.092,2.36),(0,-.12,2.36),.365,mirror,28,.30)
box('Post inspection tag',(0,-.063,1.0),(.09,.01,.18),white,.008)
prefab('mountain_mirror')
for x in [-.68,.68]:box('Trail board support',(x,0,1.0),(.16,.19,2),oak,.026)
box('Stained timber frame',(0,0,1.53),(1.53,.175,.89),oak,.044)
box('Printed map slab',(0,-.10,1.53),(1.37,.024,.73),sand,.018)
box('Green map header',(0,-.119,1.76),(1.26,.012,.16),green)
word('LAKESIDE TRAIL',(0,-.131,1.733),.085,white)
for a,b in [((-.53,-.132,1.27),(-.20,-.132,1.49)),((-.20,-.132,1.49),(.26,-.132,1.43)),((.26,-.132,1.43),(.52,-.132,1.55))]:
    line('Route overlay',a,b,.017,green,6)
prefab('mountain_map')

# Shonan
for x in [-.91,.91]:
    box('Surf-rack post',(x,0,.78),(.11,.34,1.56),oak,.022)
for z in [.23,.76,1.38]:box('Surf-rack rail',(0,.16,z),(1.95,.10,.105),oak,.022)
for i,m in enumerate([blue,sand,orange]):
    x=(i-1)*.54
    line('Rounded board body',(x,0,.20),(x,.085,1.58),.215,m,18,.184)
    o=pending[-1];o.scale=(1,.24,1)
    box('Central board stripe',(x,-.057,.93),(.045,.007,1.34),white,.014)
prefab('coast_board_rack')
box('Marine information upright',(0,0,.71),(.13,.17,1.42),zinc,.02)
box('Rescue marker housing',(0,-.025,1.36),(.89,.135,.70),blue,.034)
box('Inset information tile',(0,-.104,1.36),(.78,.024,.55),white,.018)
line('Buoy rim',(0,-.124,1.43),(0,-.151,1.43),.186,red,24)
line('Buoy centre',(0,-.154,1.43),(0,-.157,1.43),.112,white,24)
word('COAST',(0,-.124,1.125),.081,blue)
prefab('coast_marker')

# Wangan
box('Guardrail bracket',(0,0,.20),(.44,.32,.4),zinc,.02)
box('Emergency cabinet',(0,0,.64),(.43,.33,.62),green,.036)
box('Recessed bezel',(0,-.182,.66),(.31,.030,.34),dark,.016)
box('Call indicator',(0,-.202,.72),(.22,.025,.08),yellow,.012)
word('SOS',(0,-.209,.84),.115,white)
prefab('bay_callbox')
box('Parapet mounting foot',(0,0,.16),(.39,.26,.32),zinc,.02)
box('Chevron backing',(0,-.057,.53),(.62,.15,.36),dark,.025)
for sign in [-1,1]:
    a=box('Angled reflector',(0,-.143,.53+.079*sign),(.27,.027,.063),yellow,.007)
    a.rotation_euler[1]=.55*sign
prefab('bay_chevron')

# Fuji
line('Lantern stone foot',(0,0,0),(0,0,.20),.27,stone,8,.20)
line('Octagonal shaft',(0,0,.18),(0,0,.95),.10,stone,8,.087)
line('Lantern deck',(0,0,.93),(0,0,1.03),.166,stone,8)
for x in [-.102,.102]:
    for y in [-.102,.102]:box('Firebox stone post',(x,y,1.12),(.038,.038,.225),stone,.006)
line('Roof eaves',(0,0,1.225),(0,0,1.39),.24,stone,6,.087)
line('Packed snow cap',(0,0,1.312),(0,0,1.46),.179,snow,6,.069)
prefab('snow_lantern')
line('Road edge marker',(0,0,0),(0,0,2.27),.031,red)
for z in [.51,1.07,1.63,2.17]:line('Retroreflective band',(0,0,z-.06),(0,0,z+.06),.034,white)
prefab('snow_guide')

# Odaiba
for x in [-.57,.57]:
    for y in [-.38,.38]:box('Marshal frame',(x,y,.96),(.09,.09,1.92),zinc,.01)
box('Painted control booth',(0,0,1.42),(1.14,.76,.52),blue,.025)
box('Timing reader',(0,-.40,1.42),(.54,.05,.22),dark,.012)
word('CONTROL',(0,-.433,1.36),.076,yellow)
box('Weather cover',(0,0,1.92),(1.40,1.01,.085),white,.022)
box('Checker stripe mount',(0,-.522,1.91),(1.29,.025,.103),white)
for i in range(8):box('Checker tab',((i-3.5)*.154,-.541,1.911),(.076,.008,.089),dark)
prefab('stunt_marshal')
for x in [-.53,.0,.53]:
    for level in range(3):
        z=.17+.22*level
        line('Rubber tire',(x,0,z-.107),(x,0,z+.108),.245,dark,16)
        box('Lateral tie-down',(x+.236,0,z),(.026,.069,.218),yellow,.009)
box('Impact panel',(0,-.245,.41),(1.57,.07,.34),orange,.027)
for x in [-.49,0,.49]:box('Reflective tape',(x,-.288,.435),(.23,.025,.072),white,.01)
prefab('stunt_barrier')

bpy.ops.wm.save_as_mainfile(filepath=str(out/'scenic-kit.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'scenic-kit-raw.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT')
