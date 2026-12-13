"""Original Ginza streetscape prop. Run: blender -b -t 2 --python tools/build-ginza-street-furniture.py"""
from pathlib import Path
import bpy, math
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def mat(name, rgba, roughness, metal=0.0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgba, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgba, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    return material

concrete = mat('Honed basalt', (.15,.167,.18), .78)
coping = mat('Polished granite coping', (.27,.29,.32), .36)
soil = mat('Damp soil', (.08,.052,.03), .95)
steel = mat('Satin stainless steel', (.32,.36,.4), .37, .75)
paper = mat('Cream frosted glass', (.69,.58,.43), .27)
leaf = [mat('Fern ' + str(i), c, .74) for i,c in enumerate([(.054,.14,.062),(.09,.19,.068),(.10,.25,.088)])]

def box(name, xyz, dims, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.data.materials.append(material)
    if bevel:
        mod=obj.modifiers.new('Edge rounding','BEVEL')
        mod.width=bevel
        mod.segments=1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj

# Bowed stone planter with inset frame, joined rims, soil bed, and simple fern silhouettes.
box('Basalt base',(0,0,.25),(2.6,1.06,.5),concrete,.045)
for side in [-1,1]:
    box('Coping rail',(0,side*.5,.53),(2.6,.13,.105),coping,.022)
    box('Coping end',(side*1.25,0,.53),(.13,.88,.105),coping,.022)
    box('Stainless strip',(0,side*.534,.37),(2.43,.025,.033),steel,.005)
box('Recessed soil',(0,0,.505),(2.34,.86,.04),soil)
for j in range(12):
    x = (j%6 - 2.5)*.37
    y = (j//6-.5)*.38
    for k in range(3):
        ang=j*.88 + k*math.tau/3
        tip = (.17*math.cos(ang), .17*math.sin(ang))
        vertices=[(x,y,.52), (x+tip[0]*.65+.045,y+tip[1]*.65,.71),
                  (x+tip[0],y+tip[1],.86), (x+tip[0]*.65-.045,y+tip[1]*.65,.71)]
        mesh=bpy.data.meshes.new('Leaf'); mesh.from_pydata(vertices,[],[(0,1,2,3)]); mesh.update()
        obj=bpy.data.objects.new('Leaf',mesh); bpy.context.collection.objects.link(obj)
        obj.data.materials.append(leaf[(j+k)%3])
# Pedestrian-scale bollard lantern and optical grille.
box('Lantern stem',(1.64,.05,.37),(.17,.17,.74),steel,.025)
box('Frosted glass',(1.64,.05,.73),(.23,.23,.154),paper,.012)
box('Top cap',(1.64,.05,.83),(.28,.28,.058),concrete,.02)
for z in [.673,.727,.779]:
    for sign in [-1,1]:
        box('Optical grille',(1.64+sign*.12,.05,z),(.011,.25,.009),steel)
        box('Optical grille',(1.64,.05+sign*.12,z),(.25,.011,.009),steel)
# Group same-material parts, keeping the model small and scene-friendly.
for material in (concrete,coping,soil,steel,paper,*leaf):
    mesh_objects=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.data.materials and o.data.materials[0]==material]
    if not mesh_objects: continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in mesh_objects:o.select_set(True)
    bpy.context.view_layer.objects.active=mesh_objects[0]
    bpy.ops.object.join()
    bpy.context.object.name=material.name

path=Path('public/models/ginza-planter.glb').resolve()
path.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_materials='EXPORT')
