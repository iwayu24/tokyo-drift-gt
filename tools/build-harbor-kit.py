"""Build reusable harbor props. Blender: blender -b -t 2 -P tools/build-harbor-kit.py -- OUTPUT_DIRECTORY."""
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
    o.data.body=value; o.data.size=size; o.data.align_x='CENTER'; o.data.resolution_u=4
    bpy.ops.object.convert(target='MESH');return tag(bpy.context.object,m)
def prefab(name):
    bpy.ops.object.select_all(action='DESELECT')
    for piece in pending: piece.select_set(True)
    bpy.context.view_layer.objects.active=pending[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    obj.name=name
    obj.data.name=name+' geometry'
    obj['front']='-Y';obj['units']='m'
    obj.asset_mark()
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')), use_selection=True, export_format='GLB')
    pending.clear()

# Highways: the drainage lip reaches inboard to the existing parapet.
box('Slab',(0,-.25,-.16),(8,2.6,.32),stone,.04)
for i in range(6):
    box('Grooved tread',(0,-.15+i*.15,.027),(8,.125,.055),zinc)
for i in range(7):
    box('Acoustic cassette',(0,.74,.27+.47*i),(7.94,.16,.45),green if i==5 else stone,.018)
    for dz in [-.12,0,.12]:
        box('Shadow slot',(0,.653,.27+.47*i+dz),(7.9,.018,.026),dark)
for x in [-3.94,-2,0,2,3.94]:
    box('Steel flange',(x,.74,1.7),(.12,.28,3.4),zinc,.015)
    box('Post foot',(x,-.27,.105),(.24,.24,.12),dark)
    line('Guard post',(x,-.27,.14),(x,-.27,1.16),.037,zinc)
    line('Knee brace',(x,.75,-.22),(x,-1.42,-1.15),.09,zinc)
for h in [.57,1.16]:line('Handrail',(-4,-.27,h),(4,-.27,h),.035,yellow)
prefab('bay_acoustic_walk')

for x in [-11.8,11.8]:
    box('Pedestal',(x,0,.16),(1.5,1,.9),stone,.055)
    for y in [-.3,.3]:
        line('Tower',(x,y,.5),(x,y,8.85),.13,zinc,12)
        line('Brace',(x,y,5.5),(.82*x,y,7.8),.085,zinc)
for y in [-.30,.30]:
    for z in [7.8,8.8]:line('Truss',(-12,y,z),(12,y,z),.105,zinc)
    for i in range(24):
        line('Web',(i-12,y,7.8+i%2),(i-11,y,8.8-i%2),.055,zinc)
for x,road in [(-4.7,'BAY LOOP'),(4.7,'BAY EAST')]:
    box('Border',(x,-.51,8.2),(8.9,.23,3.16),white,.08)
    box('Enamel',(x,-.635,8.2),(8.69,.04,2.97),green,.024)
    word(road,(x+.68,-.665,8.38),1.12,white)
    word('WANGAN    /    B',(x+.68,-.665,7.32),.63,white)
    box('Arrow stem',(x-3.15,-.68,8.15),(.17,.04,1.86),white)
    for side in [-1,1]:
        line('Arrow',(x-3.15,-.68,9.12),(x-3.15+.55*side,-.68,8.52),.1,white)
prefab('bay_route_gantry')

# Outer seawall event apron, deck surface matches the seawall.
box('Quay',(0,0,-1.76),(12,8,3.52),stone,.06)
for x in [-5.4,-3.6,-1.8,0,1.8,3.6,5.4]:
    box('Fender',(x,4,-1.8),(.38,.25,2.92),dark,.06)
for y in [-3.7,3.7]:box('Safety stripe',(0,y,.012),(12,.14,.024),yellow)
prefab('pit_apron')

for x in [-1.65,-.95,-.25]:
    box('Rubber base',(x,0,.04),(.5,.5,.08),dark,.03)
    for i,m in enumerate([orange,white,orange,white,orange]):
        line('Cone',(x,0,.08+i*.145),(x,0,.225+i*.145),.20-.032*i,m,20,.168-.032*i)
for x in [.67,1.56]:
    for y in [-.21,.21]:
        line('Caster',(x,y-.05,.09),(x,y+.05,.09),.09,dark,12)
box('Tool cart',(1.12,0,.58),(1.12,.56,.82),red,.025)
box('Counter',(1.12,0,1),(1.18,.61,.06),dark,.018)
for i in range(5):
    box('Tool drawer',(1.12,-.29,.285+.147*i),(1,.035,.128),dark,.008)
    box('Pull',(1.12,-.316,.313+.147*i),(.84,.032,.026),zinc)
for i in range(5):
    line('Socket',(1+i*.083,0,1.03),(1+i*.083,0,1.1),.027+i*.003,zinc,12)
line('Wrench',(.76,-.18,1.06),(1.25,-.18,1.06),.022,zinc)
line('Socket end',(.76,-.18,1.03),(.76,-.18,1.105),.045,zinc)
prefab('pit_service_cart')

for x in [-3.2,-2.15,3.2]:
    for s in [-1,1]:
        line('Tire',(x,s*.99,.48),(x,s*1.28,.48),.48,dark,24)
        line('Rim',(x,s*1.28,.48),(x,s*1.31,.48),.31,zinc,20)
        line('Hub',(x,s*1.31,.48),(x,s*1.33,.48),.134,dark,12)
        for dx,dz in [(.19,0),(-.19,0),(0,.19),(0,-.19)]:
            line('Stud',(x+dx,s*1.30,.48+dz),(x+dx,s*1.34,.48+dz),.033,white)
box('Body',(0,0,2.32),(9,2.54,2.72),white,.086)
box('Chassis',(0,0,.85),(8.6,2,.25),dark)
box('Team livery',(0,-1.28,2.32),(8.97,.04,1.29),blue)
word('BAY   07',(-1,-1.31,2.05),.9,white)
box('Door',(3,-1.32,2.11),(1.22,.08,2.22),stone,.035)
box('Tint',(3,-1.37,2.63),(.99,.04,.81),dark,.035)
box('Handle',(3.4,-1.39,1.96),(.14,.05,.06),zinc)
for i in range(4):
    box('Steps',(3,-1.57-i*.31,.81-i*.23),(1.3,.34,.085),zinc)
for x in [-4.2,4.2]:
    line('Canopy post',(x,-4.42,0),(x,-4.42,3.3),.055,zinc)
    line('Awning brace',(x,-4.42,2.68),(x,-3.8,3.28),.045,zinc)
box('Awning',(0,-2.9,3.36),(8.6,3.32,.12),blue,.04)
box('Valance',(0,-4.5,3.24),(8.6,.1,.15),yellow)
prefab('pit_team_trailer')

for i in range(5):
    y=-1.66+i*.96; h=.65+.57*i
    box('Riser',(0,y,h/2),(11.72,.965,h),stone,.016)
    for j in range(-7,8):
        x=j*.72
        if j==0:continue
        m=blue if (i+j)%5 else white
        box('Seat',(x,y,h+.34),(.6,.46,.1),m,.04)
        box('Seat back',(x,y+.19,h+.59),(.60,.1,.51),m,.04)
        box('Pedestal',(x,y,h+.15),(.25,.25,.30),zinc)
    box('Aisle',(0,y-.72,h-.145),(.76,.48,.29),stone)
for x in [-5.76,-2.88,0,2.88,5.76]:
    line('Fence upright',(x,-3.14,0),(x,-3.14,2.4),.05,zinc)
for h in [.06,2.4]:line('Fence rail',(-5.76,-3.14,h),(5.76,-3.14,h),.04,zinc)
for s in [-1,1]:
    for i in range(-31,24):
        x=i*.24
        start=max(0,-5.76-x); end=min(1.92,5.76-x)
        line('Chain mesh',(s*(x+start),-3.14,.06+start*1.21875),
             (s*(x+end),-3.14,.06+end*1.21875),.01,dark,4)
prefab('pit_grandstand')

bpy.ops.export_scene.gltf(filepath=str(out/'harbor-kit-raw.glb'),export_format='GLB')
# Separate assets in the editable overview, without changing local origins.
for i,o in enumerate(bpy.context.scene.objects):o.location=(0,i*10,0)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'harbor-kit.blend'),compress=True)
