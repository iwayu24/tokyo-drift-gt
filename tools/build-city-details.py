"""Original Blender street details, metres. Run from project root:
blender -b --factory-startup --python-exit-code 1 --python tools/build-city-details.py
npx --yes @gltf-transform/cli@4.5.1 draco city-detail-kit/CityDetails.glb public/models/city-details.glb
"""
import math
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[1] / 'city-detail-kit'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.world = bpy.data.worlds.new('Studio environment')
scene.world.color = (.35, .42, .55)
SLATE, STEEL, SKY, JADE = '2b3543', '889ba6', '527790', '255b57'
IVORY, GOLD, TAN, BRICK = 'e8dfcc', 'b08749', 'bba78a', '9d5140'
INK, PEARL, FERN, GLOW = '182734', 'c7d1d8', '527448', 'ffe9b7'


def surface(name, rough, metal, emit=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    graph = mat.node_tree
    shader = graph.nodes['Principled BSDF']
    colors = graph.nodes.new('ShaderNodeVertexColor')
    colors.layer_name = 'Tint'
    colors.location = (-390, 180)
    graph.links.new(colors.outputs['Color'], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if emit:
        shader.inputs['Emission Color'].default_value = (1, .69, .36, 1)
        shader.inputs['Emission Strength'].default_value = .72
    return mat


body = surface('Street enamel', .58, .15)
lit = surface('Lantern diffuser', .35, 0, True)


class Mesh:
    """Work in Y-up, in metres. Local +Z is the main street; convert to Blender Z-up on insertion."""
    def __init__(self, root, name, material):
        self.name, self.material, self.root = root.name + '_' + name, material, root
        self.points, self.faces, self.tint = [], [], []


    def add(self, color, points, faces):
        first = len(self.points)
        rgb = tuple(c / 255 for c in bytes.fromhex(color))
        for x, y, z in points:
            self.points.append((x, -z, y))
            self.tint.append((*rgb, 1))
        self.faces.extend(tuple(i + first for i in f) for f in faces)

    def tiers(self, color, rings):
        n = len(rings[0])
        top = (len(rings)-1)*n
        faces = [tuple(range(n)), tuple(reversed(range(top, top+n)))]
        for base in range(0, top, n):
            for i in range(n):
                a, b = base+i, base+(i+1)%n
                faces.append((a, a+n, b+n, b))
        self.add(color, [point for ring in rings for point in ring], faces)

    def box(self, color, x, y, z, w, h, d, cut=0, taper=1):
        a, b, c = w/2, d/2, cut
        corners = [(-a,-b), (a,-b), (a,b), (-a,b)] if not c else [
            (-a+c,-b), (a-c,-b), (a,-b+c), (a,b-c),
            (a-c,b), (-a+c,b), (-a,b-c), (-a,-b+c)]
        self.tiers(color, [[(x+u*k, yy, z+v*k) for u,v in corners]
                           for yy,k in ((y-h/2,1), (y+h/2,taper))])

    def panel(self, color, x, y, z, w, h):
        # Thin spandrels, window inserts and lettering are one-sided reliefs.
        self.add(color, [(x+dx*w/2, y+dy*h/2, z) for dx,dy in
                         [(-1,-1),(1,-1),(1,1),(-1,1)]], [(0,1,2,3)])

    def disk(self, color, x, y, z, radius):
        points = [(x + radius*math.cos(math.tau*j/24), y + radius*math.sin(math.tau*j/24), z)
                  for j in range(24)]
        self.add(color, points, [tuple(range(24))])

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        colors = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        for rgba, item in zip(self.tint, colors.data):
            item.color_srgb = rgba
        mesh.materials.append(self.material)
        obj = bpy.data.objects.new(self.name, mesh)
        self.root.users_collection[0].objects.link(obj)
        obj.parent = self.root


    def column(self, color, x, z, profile, n=12):
        self.tiers(color, [[(x+r*math.cos(math.tau*i/n), y, z+r*math.sin(math.tau*i/n))
                            for i in range(n)] for y,r in profile])

    def beam(self, color, a, b, radius):
        from mathutils import Vector
        axis = (Vector(b)-Vector(a)).normalized()
        u = axis.orthogonal().normalized()
        v = u.cross(axis)
        self.tiers(color, [[tuple(Vector(p)+radius*(u*math.cos(i*math.pi/4)+v*math.sin(i*math.pi/4)))
                            for i in range(8)] for p in (a,b)])


roots = []
RED, AMBER, BLUE, NIGHT = 'cc3930', 'ffbb29', '007598', '090e17'


def prefab(name):
    root = bpy.data.objects.new(name, None)
    scene.collection.objects.link(root)
    root['units'] = 'metres; front = -Y (Blender) / +Z (glTF)'
    parts = Mesh(root, 'Body', body), Mesh(root, 'Glow', lit)
    roots.append((root, parts))
    return parts


m, light = prefab('MetroStairs')
# A short raised flood sill leads into a descending flight. Its concealed lower
# end extends below grade for engines that cut a hole in their pavement.
for j in range(12):
    z = 2.20-j*.36
    y = .16*(1+min(j,2)-max(j-3,0))
    m.box(SLATE,0,(y-1)/2,z,1.97,y+1,.36)
    m.box(PEARL if j<5 else STEEL,0,y+.008,z+.13,1.96,.016,.07)
    if j in (2,3):
        for i in range(14):
            m.box(AMBER,(i-6.5)*.13,y+.014,z-.04,.085,.028,.18)
for side in (-1,1):
    x = 1.04*side
    m.box(PEARL,x,.45,.03,.13,.90,4.7)
    m.box(STEEL,x,.93,.03,.14,.07,4.71)
    for z in (-2.2,-.32,1.56):
        m.box(SLATE,x,1.78,z,.105,1.65,.105)
    for z in (.62,-1.26):
        m.box(SKY,x,1.74,z,.046,1.52,1.78)
        m.box(BLUE,x,1.32,z,.065,.107,1.77)
    m.beam(STEEL,(side*.88,1.32,1.35),(side*.88,.13,-1.36),.036)
    m.beam(STEEL,(side*.88,1.32,1.35),(side*.88,.99,2.28),.036)
    for z,y in ((1.34,1.32),(2.26,.98),(.20,.82)):
        m.beam(STEEL,(side*.88,.23,z),(side*.88,y,z),.026)
    light.box(GLOW,side*.76,2.54,-.29,.08,.06,3.37)
m.box(NIGHT,0,.76,-2.24,1.965,3.53,.12)
m.box(SLATE,0,2.66,-.13,2.35,.16,4.57,.09)
m.box(BLUE,0,2.77,-.13,2.36,.08,4.58,.09)
m.box(BLUE,0,2.38,1.70,2.18,.44,.18)
for x in (-.81,-.47):
    m.disk(IVORY,x,2.38,1.795,.145)
    m.disk(RED if x<-.5 else AMBER,x,2.38,1.80,.096)
# Geometric descending stairs arrow; no logos or fonts.
for i in range(4):
    m.panel(IVORY,.07+i*.13,2.47-i*.06,1.80,.14,.065)
m.beam(IVORY,(.60,2.49,1.81),(.88,2.26,1.81),.025)
m.box(IVORY,.88,2.35,1.81,.04,.20,.04)
m.box(IVORY,.80,2.26,1.81,.19,.04,.04)

m, _ = prefab('ParkingPay')
m.box(STEEL,0,.06,0,.88,.12,.68,.06)
m.box(AMBER,0,.92,0,.69,1.63,.50,.04)
m.box(SLATE,0,1.04,.25,.59,1.23,.08)
m.box(INK,0,1.78,0,.91,.10,.83,.09)
m.box(JADE,0,1.36,.294,.50,.27,.02)
for i in range(3):
    for j in range(4):
        m.box(PEARL,-.19+i*.069,.88+j*.072,.31,.055,.049,.046)
for x,y in ((.142,1.1),(.142,.89),(0,.61)):
    m.box(STEEL,x,y,.31,.22,.09,.08)
    m.panel(NIGHT,x,y,.354,.17,.032)
m.box(BLUE,0,2.10,0,.58,.54,.12)
for x,y,w,h in ((-.10,2.10,.066,.4),(.01,2.265,.22,.066),(.01,2.10,.22,.066),(.11,2.18,.064,.22)):
    m.panel(IVORY,x,y,.063,w,h)

m, _ = prefab('ParkingGate')
for x in (-1.45,1.45):
    m.box(STEEL,x,.06,0,.41,.12,.45,.03)
    m.box(AMBER,x,.58,0,.27,.97,.31,.035)
    m.box(INK,x,1.09,0,.28,.09,.32,.035)
    m.box(RED,x,.79,.165,.17,.09,.04)
m.box(IVORY,0,1,.22,3.02,.105,.072)
for i in range(-4,5):
    m.box(RED,i*.315,1,.22,.154,.11,.079)
m.beam(SLATE,(-1.45,1,0),(-1.45,1,.30),.109)
m.beam(STEEL,(1.45,.93,0),(1.45,.93,.26),.037)

m, light = prefab('StationLantern')
m.column(INK,0,0,[(0,.22),(.12,.22),(.20,.16),(.65,.134),(.76,.083),(3.74,.057),(3.84,.096)])
for y in (.20,.69,3.37,3.81):
    r = .17 if y < 1 else .10
    m.column(GOLD,0,0,[(y,r),(y+.041,r)])
for x in (-.51,.51):
    m.beam(INK,(0,3.18,0),(x,3.62,0),.042)
    m.beam(GOLD,(0,3.60,0),(x,3.60,0),.037)
    m.column(INK,x,0,[(3.57,.09),(3.73,.15)],8)
    light.column(GLOW,x,0,[(3.73,.14),(4.22,.215)],8)
    for i in range(4):
        a = i*math.pi/2
        m.beam(INK,(x+.14*math.cos(a),3.73,.14*math.sin(a)),
               (x+.215*math.cos(a),4.22,.215*math.sin(a)),.014)
    m.column(JADE,x,0,[(4.22,.27),(4.27,.27),(4.42,.04),(4.51,.022)],8)

m, _ = prefab('Hydrant')
m.column(RED,0,0,[(0,.18),(.08,.18),(.11,.116),(.64,.116),(.74,.15),(.81,.125),(.86,.064)])
for y in (.09,.68):
    m.column(INK,0,0,[(y,.15),(y+.026,.15)])
for s in (-1,1):
    m.beam(RED,(0,.51,0),(s*.236,.51,0),.076)
    m.beam(GOLD,(s*.206,.51,0),(s*.25,.51,0),.094)
m.beam(RED,(0,.36,0),(0,.36,.19),.102)
m.beam(GOLD,(0,.36,.18),(0,.36,.218),.117)
m.column(GOLD,0,0,[(.86,.051),(.922,.051)],6)

m, _ = prefab('SortBin')
m.box(STEEL,0,.51,0,.97,1.02,.50,.05)
m.box(SLATE,0,1.07,0,1,.10,.56,.055)
for x,col in ((-.23,BLUE),(.23,JADE)):
    m.box(PEARL,x,.41,.25,.43,.65,.03)
    m.box(col,x,.875,.25,.43,.23,.04)
    m.disk(NIGHT,x,.884,.273,.091)
    for k in range(4):
        m.panel(SLATE,x,.20+k*.035,.268,.26,.014)

m, _ = prefab('StationHedge')
m.box(SLATE,0,.22,0,2.03,.44,.72,.11)
m.box(TAN,0,.46,0,2.12,.055,.79,.12)
for j in range(7):
    x = (j-3)*.274
    m.column(JADE,x,0,[(.46,.28),(.79,.35),(.94+.035*(j%3),.19)],7)
    m.column(FERN,x,.16,[(.47,.20),(.74,.27),(.87+.05*(j%2),.16)],7)

m, _ = prefab('DrainSump')
m.box(STEEL,0,.025,0,.93,.05,.55,.04)
m.box(INK,0,.053,0,.80,.012,.43)
for i in range(11):
    m.box(SLATE,(i-5)*.074,.062,0,.044,.024,.43)
m.box(STEEL,0,.074,0,.80,.016,.036)

m, _ = prefab('CastCover')
m.column(INK,0,0,[(0,.362),(.025,.362)],24)
m.column(STEEL,0,0,[(.025,.33),(.03,.33)],24)
m.column(SLATE,0,0,[(.03,.306),(.037,.306)],24)
for i in range(12):
    a = math.tau*i/12
    m.beam(STEEL,(.124*math.cos(a),.038,.124*math.sin(a)),(.27*math.cos(a),.038,.27*math.sin(a)),.012)
m.column(GOLD,0,0,[(.037,.09),(.044,.09)],8)

m, _ = prefab('TaxiRank')
m.box(SLATE,0,.027,0,3.24,.054,.86,.083)
for x in (-1.4,0,1.4):
    m.column(STEEL,x,-.26,[(.05,.09),(.11,.09),(.12,.041),(.93,.041)])
    m.column(AMBER,x,-.26,[(.82,.045),(.90,.045)])
m.beam(STEEL,(-1.4,.93,-.26),(1.4,.93,-.26),.036)
for x in (-1.4,1.4):
    m.column(INK,x,-.26,[(.93,.049),(2.8,.049)])
m.box(JADE,0,2.55,-.26,3.21,.55,.13,.044)
# Block lettering built from strokes.
for x,y,w,h in ((-.53,2.71,.31,.056),(-.53,2.55,.056,.36),(-.17,2.71,.25,.056),
                (-.17,2.55,.25,.056),(-.28,2.55,.056,.36),(-.06,2.55,.056,.36),
                (.54,2.55,.056,.36)):
    m.panel(IVORY,x,y,-.187,w,h)
for s in (-1,1):
    m.beam(IVORY,(.22+s*.132,2.71,-.18),(.22-s*.132,2.39,-.18),.031)
    for i in range(4):
        m.panel(AMBER,s*(.84+i*.14),2.55+.07*(-1)**i,-.186,.14,.14)

m, _ = prefab('CycleRack')
for z in (-.33,.33):
    m.box(SLATE,0,.044,z,2.55,.088,.10)
for i in range(4):
    x = -.81+i*.54
    for dx in (-.063,.063):
        m.beam(STEEL,(x+dx,.077,-.33),(x+dx,.49,-.22),.023)
        m.beam(STEEL,(x+dx,.49,-.22),(x+dx,.077,.33),.023)
    m.beam(AMBER,(x-.063,.49,-.22),(x+.063,.49,-.22),.023)
m.column(INK,-1.2,-.33,[(.078,.039),(2.04,.039)])
m.box(BLUE,-1.2,1.94,-.33,.67,.50,.092,.04)
for x in (-1.36,-1.04):
    m.disk(IVORY,x,1.88,-.28,.106)
    m.disk(BLUE,x,1.88,-.275,.080)
for a,b in (((-1.36,1.88),(-1.25,2.02)),((-1.25,2.02),(-1.20,1.88)),
            ((-1.36,1.88),(-1.20,1.88)),((-1.2,1.88),(-1.1,2.02)),
            ((-1.04,1.88),(-1.12,2.09)),((-1.25,2.02),(-1.1,2.02))):
    m.beam(IVORY,(*a,-.266),(*b,-.266),.012)


def export(name):
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name+'.glb')), export_format='GLB',
                              use_selection=True, export_yup=True, export_texcoords=False,
                              export_vertex_color='ACTIVE', export_materials='EXPORT',
                              export_animations=False)


for i, (root, parts) in enumerate(roots):
    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for part in parts:
        if part.points:
            part.finish()
    for child in root.children:
        child.select_set(True)
    export(root.name)
    root.location.x = (i-5)*3.65
bpy.ops.object.select_all(action='SELECT')
export('CityDetails')
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_distance = 28
        view.shading.color_type = 'VERTEX'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'CityDetails.blend'), compress=True)
