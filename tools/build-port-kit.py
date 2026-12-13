"""Build reusable bay infrastructure and aerial arena props. Blender: blender -b -t 2 -P tools/build-port-kit.py -- OUTPUT_DIRECTORY."""
from pathlib import Path
from math import pi, sin, cos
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

glass=material('Smoked glass',(.035,.107,.139),.16,.29)
light=material('Opaline LED',(.5,.92,.98),.27)
shader=light.node_tree.nodes.get('Principled BSDF')
shader.inputs['Emission Color'].default_value=(.13,.87,1,1)
shader.inputs['Emission Strength'].default_value=2.25

# ETC canopy: all-road free-flow lanes, no central island or lowered boom.
for s in (-1,1):
    x=12.68*s
    box('Island',(x,0,-.12),(4.7,7.5,.55),stone,.1)
    box('Kiosk',(x,0,1.57),(2.02,3.6,2.94),white,.08)
    box('Window band',(x,0,2.06),(2.064,3.65,1.42),glass,.045)
    for y in [-1.78,-.6,.6,1.78]:
        for dx in [-1,1]: box('Mullion',(x+dx,y,2.07),(.11,.11,1.5),zinc)
    box('Roof',(x,0,3.18),(2.38,3.97,.29),blue,.05)
    box('Toll device',(x,-1.86,.93),(.71,.16,.51),dark,.03)
    box('Reader',(x,-1.95,.99),(.51,.035,.16),light)
    for y in [-2.6,2.6]:
        line('Canopy post',(x,y,.14),(x,y,6.42),.24,zinc,12)
        line('Brace',(x,y,4.2),(x-s*2,y,6.4),.11,zinc)
        for i in range(4):
            line('Hazard stripe',(x,y,.24+i*.3),(x,y,.4+i*.3),.246,yellow,12)
box('Canopy',(0,0,6.63),(29,6.3,.56),white,.09)
box('Lip',(0,-3.16,6.59),(28.9,.05,.32),green)
for x in [-7.5,-2.5,2.5,7.5]:
    box('Lane fascia',(x,-2.8,7.49),(4.54,.32,1.27),blue,.08)
    word('ETC',(x,-2.98,7.23),.83,white)
    for dx in [-1,1]:
        line('Open arrow',(x+1.44,-3,7.26),(x+1.44+.28*dx,-3,7.55),.064,light)
        box('Lamp',(x+dx,0,6.29),(.25,4,.14),light,.03)
    box('Sensor',(x,2.66,6.2),(.84,.5,.35),dark,.05)
prefab('port_etc_gate')

# Self-contained emergency walkway; side-attached with a low inward lip.
box('Deck',(0,-.3,.04),(7,2.53,.27),stone,.04)
for x in [-3.42,0,3.42]:
    box('Screen support',(x,.76,1.93),(.12,.18,3.7),zinc)
    line('Knee',(x,.74,-.07),(x,-1.49,-1.24),.087,zinc)
    box('Arm',(x,-.18,3.73),(.14,2.14,.15),zinc)
    line('Brace',(x,.69,3),(x,.03,3.67),.051,zinc)
for y in [-.98,.06]:
    box('Luminaire',(0,y,3.63),(6.92,.32,.17),dark,.02)
    for x in [-2.3,0,2.3]: box('Diffuser',(x,y,3.53),(2.21,.28,.055),light,.016)
for z in [.62,1.5,2.38]:
    box('Baffle',(0,.81,z),(6.95,.09,.85),green)
for z in [.66,1.23]:line('Grab rail',(-3.5,.42,z),(3.5,.42,z),.05,yellow)
for x in [-3,0,3]:
    line('Post',(x,.42,.15),(x,.42,1.26),.045,zinc)
box('Exit plate',(0,.48,2.21),(3.36,.12,.86),dark,.045)
word('EXIT   >',(0,.4,2),.62,light)
for i in range(24):box('Non-slip treads',(-3.36+.29*i,-.34,.182),(.13,1.22,.016),zinc)
prefab('port_escape_gallery')

# Tower collar and two stay fans fit around the existing 2 x 2 m pylon.
for h in [2,32,38,42,46,50,54]:
    box('Saddle',(0,0,h),(2.98,3.02,.78),zinc,.09)
    box('Band',(0,0,h+.34),(3,3.04,.096),light)
for x in [-1.45,1.45]:
    box('Tower leg',(x,0,27),(.26,2.92,55),white,.06)
    box('Edge marker',(x,0,55),(.29,1.28,.27),orange,.04)
for s in [-1,1]:
    for i in range(4):
        y=s*(10+i*8)
        line('Stay',(0,0,38+i*4),(0,y,1),.109,white,10)
        line('Socket',(0,y,1),(0,y*.96,1+.04*(37+i*4)),.197,orange)
        box('Anchor',(0,y,.41),(1.24,1.44,1.67),zinc,.09)
        box('Foot',(0,y,-.27),(3.94,1.8,.52),stone,.05)
prefab('port_cable_tower')

# Standard 40 ft box, with corrugation, locking bars and corner fittings.
box('Steel shell',(0,0,1.295),(12.12,2.37,2.56),red,.04)
for s in [-1,1]:
    for i in range(38):
        box('Pressed rib',(-5.6+.302*i,s*1.196,1.3),(.13,.049,2.36),red,.017)
    for h in [.071,2.519]:box('Rail',(0,s*1.174,h),(12.17,.089,.14),dark)
    box('Door',(6.071,.58*s,1.295),(.045,1.113,2.46),red,.015)
    for y in [.31*s,.92*s]:
        line('Locking rod',(6.119,y,.07),(6.119,y,2.52),.032,zinc)
        box('Handle',(6.139,y,.8),(.054,.28,.053),zinc)
    for x in [-5.99,5.99]:
        for z in [.08,2.51]:box('Casting',(x,s*1.137,z),(.19,.17,.16),zinc,.018)
box('Brand panel',(-2.58,-1.226,1.32),(4.15,.035,1.18),white)
word('BAY  /  38',(-2.58,-1.25,1.09),.79,red)
prefab('port_freight_box')

# Quayside rail crane and suspended empty spreader.
for x in [-3,3]:
    for y in [-10,10]:
        box('Bogie',(x,y,1.04),(2,5,1.64),dark,.18)
        for dy in [-1.55,0,1.55]:
            line('Wheel',(x-1.08,y+dy,.64),(x+1.08,y+dy,.64),.64,zinc,12)
        line('Leg',(x,y,1.7),(x,.62*y,26),.88,orange,8)
        line('Diagonal',(x,y,2),(x,-.62*y,24),.31,white)
    for z in [25,28]:box('Boom chord',(x,-7,z),(.71,58,.67),orange,.06)
    for i in range(19):
        line('Boom web',(x,21-i*3,25+i%2*3),(x,18-i*3,28-i%2*3),.22,white)
    line('King post',(x,5,28),(x,5,43),.61,orange)
    for y in [-35,-17,20]:line('Tie',(x,5,43),(x,y,28),.141,dark)
for y in [-35,-20,0,20]:box('Tie beam',(0,y,25),(6.26,.69,.66),orange)
box('Machinery room',(0,14,30),(8,9,4),white,.2)
box('Louvre',(0,14,31),(8.1,8,.8),dark)
box('Trolley',(0,-18,24),(7.3,5,1.4),zinc)
box('Cab',(3,-18,22.36),(2.25,2.52,2.25),glass,.13)
for x in [-2,2]:
    for y in [-19,-17]:line('Hoist',(x,y,24),(2*x,y,10),.064,dark)
box('Spreader',(0,-18,10),(12,2.5,.64),yellow,.1)
prefab('port_quay_crane')

# Cross-girder, elastomer bearing pads and flush steel joint at existing support piers.
box('Header',(0,0,-.78),(23.24,1.68,.21),stone,.028)
for x in [-9,-6,-3,0,3,6,9]:
    for h,m in [(-.6,zinc),(-.51,dark),(-.42,zinc)]:
        box('Bearing',(x,0,h),(.86,1.33,.088),m,.021)
    box('Web',(x,0,-.22),(.18,7,.28),dark)
    for h in [-.36,-.075]:box('Flange',(x,0,h),(.66,7,.06),zinc)
box('Backing',(0,0,-.006),(20.2,.38,.11),dark)
for y in [-.125,.125]:
    box('Joint strip',(0,y,.052),(19.98,.096,.008),zinc)
    for i in range(40):
        box('Finger',(i*.5-9.86+y,y*.25,.054),(.203,.164,.008),zinc)
prefab('port_bridge_joint')

# Odaiba: follow the curved ramp skirt, bracing outside the opaque panel.
for x in [-5.615,5.615]:
    for i in range(1,7):
        y=12-4*i
        h=8.6*(.45*(i/6)**2+.55*i/6)-.36
        box('Column',(x,y,h*.5),(.2,.27,h),zinc)
        box('Foot',(x,y,.09),(.36,.63,.18),yellow,.025)
        if i>1:
            line('Brace',(x,y,.2),(x,y+4,prev),.083,dark)
            line('Brace',(x,y+4,.2),(x,y,h),.083,dark)
            line('Edge beam',(x,y,h),(x,y+4,prev),.147,orange)
        prev=h
    box('Sole plate',(x,-2,.1),(.23,20,.19),zinc)
for x in [-5.5,-2.75,0,2.75,5.5]:
    box('Rear post',(x,-12.13,4.15),(.21,.24,8.3),zinc)
    if x<5.5:
        for z in [.26,4.27]:
            line('Diagonal',(x,-12.16,z),(x+2.75,-12.16,z+3.88),.11,dark)
for z in [.25,4.22,8.22]:
    box('Rear web',(0,-12.22,z),(11.22,.19,.28),orange)
    for x in [-5.5,-2.75,0,2.75,5.5]:
        line('Bolt',(x,-12.35,z),(x,-12.29,z),.099,zinc,6)
prefab('arena_ramp_truss')

# Raised just above the ground; marker modules do not change collision geometry.
box('Flush plate',(0,0,.021),(.44,1.5,.042),dark,.018)
for y in [-.51,-.17,.17,.51]:
    box('Light bar',(0,y,.051),(.36,.187,.034),light,.01)
for y in [-.69,.69]:
    for x in [-.16,.16]:line('Bolt',(x,y,.042),(x,y,.053),.026,zinc,6)
prefab('arena_landing_strip')

# A second concentric segmented halo and light pods surrounding the 13.5 m torus.
for i in range(48):
    a=i*pi/24
    b=a+pi/24
    line('Halo',(14.6*cos(a),0,14.6*sin(a)),(14.6*cos(b),0,14.6*sin(b)),.159,zinc)
    if i%2==0:
        line('Radial connector',(13.8*cos(a),0,13.8*sin(a)),(14.6*cos(a),0,14.6*sin(a)),.134,dark)
        for s in [-1,1]:
            line('Beacon',(14.6*cos(a),0,14.6*sin(a)),(14.6*cos(a),s*.37,14.6*sin(a)),.269,light)
prefab('arena_ring_halo')

# Cabin pivot at the overhead pin. The suspension yoke counter-rotates in game.
line('Pin',(0,-3.3,0),(0,3.3,0),.36,zinc,20)
for s in [-1,1]:
    line('Bearing',(0,2.77*s,0),(0,3.21*s,0),.67,blue,20)
    for x in [-1.78,1.78]:
        line('Yoke',(0,2.82*s,0),(x,2.33*s,-2.27),.145,white)
        box('Corner',(x,2.12*s,-4.3),(.13,.12,4.09),white,.05)
    for x in [-.88,.88]:box('Door frame',(x,s*2.14,-4.38),(.085,.087,3.85),white)
    box('Door seam',(0,s*2.14,-4.38),(.055,.087,3.85),dark)
box('Cabin glazing',(0,0,-4.22),(4.65,4.24,3.97),glass,.49)
box('Shell',(0,0,-5.72),(4.72,4.36,1.57),blue,.32)
box('Belt',(0,0,-5.08),(4.79,4.42,.15),light,.062)
box('Roof',(0,0,-2.2),(4.86,4.56,.53),red,.2)
box('Roof vent',(0,0,-1.87),(1.72,1.45,.22),dark,.05)
for x in [-2.32,2.32]:box('Side mullion',(x,0,-3.72),(.11,.114,2.75),zinc)
prefab('arena_wheel_cabin')

line('Axle',(0,-6,0),(0,6,0),1.16,zinc,28)
for s in [-1,1]:
    line('Housing',(0,s*1.1,0),(0,s*3.18,0),4.2,white,36)
    line('Outer race',(0,s*3.18,0),(0,s*3.62,0),3.6,dark,36)
    line('Gasket',(0,s*3.62,0),(0,s*3.7,0),2.41,light,32)
    line('Inner race',(0,s*3.7,0),(0,s*4.38,0),2.21,blue,32)
    for i in range(16):
        x,z=3.02*cos(pi*i/8),3.02*sin(pi*i/8)
        line('Stud',(x,s*3.6,z),(x,s*3.88,z),.205,zinc,6)
prefab('arena_wheel_bearing')
bpy.ops.export_scene.gltf(filepath=str(out/'port-kit-raw.glb'),export_format='GLB')
for i,obj in enumerate(bpy.context.scene.objects):obj.location=(i*40,0,0)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'port-kit.blend'),compress=True)
