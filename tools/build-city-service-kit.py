"""Original street-service props. Run from project root: blender -b -t 2 --python tools/build-city-service-kit.py."""
from pathlib import Path
from math import pi, sin, cos
import bpy
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, rough=.72, metal=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value=(*color,1)
    n.inputs['Metallic'].default_value=metal
    n.inputs['Roughness'].default_value=rough
    return m

silver=material('Brushed stainless',(.40,.44,.47),.38,.65)
black=material('Blackened steel',(.047,.052,.06),.60,.35)
stone=material('Precast concrete',(.34,.36,.38))
honey=material('Weathered pallet wood',(.33,.20,.105),.84)
rope=material('Black crate rubber',(.037,.044,.051),.88)
indigo=material('Recycled blue polymer',(.041,.12,.22),.82)
gray=material('Powder coat grey',(.28,.31,.32),.57,.18)
red=material('Delivery enamel vermilion',(.41,.07,.038),.48,.17)
yellow=material('Ochre safety enamel',(.72,.56,.13),.48,.10)
light=material('Embossed white plaque',(.73,.76,.73),.63)
bio=material('Dark green paint',(.07,.135,.096),.60,.16)

part=[]
def finish_obj(obj, mat):
    obj.data.materials.append(mat)
    part.append(obj)
    return obj

def box(name, xyz, dims, mat, radius=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz)
    obj=bpy.context.object; obj.name=name; obj.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish_obj(obj,mat)
    if radius:
        b=obj.modifiers.new('Edge chamfer','BEVEL'); b.width=radius; b.segments=1
        bpy.ops.object.modifier_apply(modifier=b.name)
    return obj

def tube(name, v0, v1, radius, mat, sides=8):
    delta=Vector(v1)-Vector(v0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=radius,depth=delta.length, location=(Vector(v0)+Vector(v1))*.5)
    obj=bpy.context.object; obj.name=name; obj.rotation_mode='QUATERNION'
    obj.rotation_quaternion=delta.to_track_quat('Z','Y')
    return finish_obj(obj,mat)

def label(word,x,y,z,sz,mat):
    bpy.ops.object.text_add(location=(x,y,z), rotation=(pi/2,0,0))
    obj=bpy.context.object; obj.data.body=word; obj.data.size=sz; obj.data.align_x='CENTER'
    obj.data.resolution_u=1
    bpy.ops.object.convert(target='MESH')
    return finish_obj(bpy.context.object,mat)

def prefab(name):
    node=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(node)
    groups={}
    for obj in part: groups.setdefault(obj.data.materials[0],[]).append(obj)
    for m in sorted(groups,key=lambda v:v.name):
        matching=groups[m]
        bpy.ops.object.select_all(action='DESELECT')
        for obj in matching: obj.select_set(True)
        bpy.context.view_layer.objects.active=matching[0]
        if len(matching)>1: bpy.ops.object.join()
        obj=bpy.context.object; obj.parent=node; obj.name=name+'_'+m.name
    part.clear()

# Service loading pallet and reusable delivery crates.
for y in [-.33,0,.33]:
    box('Oak pallet runner',(0,y,.056),(1.13,.09,.11),honey,.009)
for x in [-.47,-.23,0,.23,.47]:
    box('Oak slat',(x,0,.145),(.19,.86,.07),honey,.009)
for x,z,m in [(-.25,.28,indigo),(.25,.28,bio),(-.25,.51,indigo),(-.25,.74,gray)]:
    box('Moulded crate',(x,0,z),(.46,.58,.222),m,.022)
    for y in [-.292,.292]:
        box('Rim',(x,y,z+.065),(.46,.039,.043),m,.006)
        box('Handle',(x,y,z+.028),(.14,.01,.037),rope,.008)
        for a in [-.145,0,.145]:box('Vertical rib',(x+a,y,z-.03),(.022,.021,.10),m)
prefab('service_crates')

# Roadside power distribution cabinet, no functional interaction.
box('Concrete foundation',(0,0,.084),(1.16,.60,.165),stone,.027)
box('Raised cabinet',(0,0,.82),(.99,.48,1.34),gray,.035)
box('Shelter head',(0,0,1.53),(1.07,.55,.08),gray,.025)
for x in [-.241,.241]:
    box('Panel seam',(x,-.248,.81),(.458,.037,1.18),black,.012)
    box('Flush door',(x,-.272,.81),(.439,.023,1.153),gray,.018)
    for j in range(5): box('Vent',(x,-.287,1.14+j*.03),(.26,.016,.010),black)
    box('Handle',(x+.11,-.303,.88),(.03,.042,.124),silver,.006)
box('Asset marker',(0,-.295,1.34),(.34,.022,.12),light,.009)
label('CITY / 07',0,-.309,1.313,.047,black)
prefab('service_cabinet')

# Outdoor condenser with fan grille and lines on a service stand.
for x in [-.36,.36]:box('Pedestal',(x,0,.09),(.14,.46,.18),stone,.014)
box('Painted shell',(0,0,.58),(.91,.38,.78),light,.03)
tube('Fan recess',(0,-.205,.60),(0,-.188,.60),.267,black,20)
for j in range(8):
    ang=j*pi/4
    v=box('Fan blade',(.105*cos(ang),-.208,.60+.105*sin(ang)),(.19,.013,.052),gray,.005)
    v.rotation_euler[1]=-ang
for j in range(11):
    z=.60+(j-5)*.043
    when=(.257**2-(z-.60)**2)**.5
    tube('Protective grille',(-when,-.24,z),(when,-.24,z),.007,silver,6)
tube('Drain pipe',(.33,.15,.27),(.55,.15,.27),.022,gray,8)
tube('Drain pipe',(.55,.15,.27),(.55,.15,.035),.022,gray,8)
prefab('service_condenser')

# Roll-cage / hand cart seen at the service entrance.
box('Cart deck',(0,0,.15),(.64,.48,.095),gray,.013)
for x in [-.23,.23]:
    for y in [-.16,.16]:
        tube('Swivel caster',(x-.034,y,.067),(x+.034,y,.067),.065,rope)
for x in [-.29,.29]:
    for y in [-.19,.19]:
        tube('Frame post',(x,y,.18),(x,y,1.11),.017,silver)
for z in [.41,.72,1.10]:
    for x in [-.29,.29]:tube('Horizontal wire',(x,-.19,z),(x,.19,z),.012,silver)
    for y in [-.19,.19]:tube('Horizontal wire',(-.29,y,z),(.29,y,z),.012,silver)
for y in [-.19,.19]:
    for x in [-.19,-.095,0,.095,.19]:
        tube('Vertical wire',(x,y,.225),(x,y,1.10),.007,silver,6)
box('Carrier tote',(0,0,.405),(.49,.37,.35),red,.025)
box('Carrier lip',(0,0,.575),(.52,.40,.045),red,.023)
box('Carrier label',(0,-.198,.43),(.17,.013,.09),light,.005)
prefab('service_cart')

# Short wheel stop with cast stone chamfers and retroreflectors.
box('Parking stop',(0,0,.083),(1.20,.24,.16),stone,.035)
for x in [-.35,.35]:box('Reflector',(x,-.108,.095),(.21,.045,.046),yellow,.012)
for x in [-.425,.425]:
    tube('Anchor head',(x,0,.156),(x,0,.174),.030,black,8)
prefab('service_stop')

out=Path('public/models/city-service-kit.glb').resolve()
out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_materials='EXPORT')
