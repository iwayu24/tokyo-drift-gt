"""Original Blender city architecture modules, metres. Run from project root:
blender -b --factory-startup --python-exit-code 1 --python tools/build-urban-frontages.py
npx --yes @gltf-transform/cli@4.5.1 draco urban-frontages-kit/UrbanFrontages.glb public/models/urban-frontages.glb
"""
import math
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[1] / 'urban-frontages-kit'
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


body = surface('Facade cladding', .58, .15)
lit = surface('Warm diffuser', .35, 0, True)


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


cool = surface('Mint neon', .25, 0, True)
cool.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (.16,.93,1,1)


def opening(m, glow, x, y, z, w, h):
    m.panel(INK,x,y,z,w,h)
    for s in (-1,1):
        glow.panel(GLOW,x+s*w*.23,y,z+.024,w*.39,h*.89)
    m.box(TAN,x,y-h*.5,z,w+.15,.11,.21)


m,l = prefab('RailWing')
# Station clock annex; the rear plane goes into the existing masonry.
m.box(BRICK,0,5.6,0,8,11.2,4.25,.19)
for y,c,h in ((.38,TAN,.76),(5.66,IVORY,.38),(10.94,TAN,.25),(11.32,IVORY,.24)):
    m.box(c,0,y,0,8.36,h,4.50,.20)
for j in range(4):
    x=(j-1.5)*1.9
    opening(m,l,x,2.69,2.15,1.28,3.84)
    opening(m,m if j%2 else l,x,8.19,2.15,1.28,2.73)
    m.box(IVORY,x,9.75,2.16,1.54,.24,.22)
for x in (-3.70,-1.9,0,1.9,3.70):
    m.box(TAN,x,5.67,2.14,.19,10.53,.21)
    m.box(IVORY,x,5.54,2.28,.39,.52,.27)
for s in (-1,1):
    for y in (2.95,8.37):
        for z in (-.83,.83):
            m.box(INK,4*s,y,z,.09,3.2,1.21)
            l.box(GLOW,4.06*s,y,z,.04,2.9,.92)
            m.box(GOLD,4.11*s,y,z,.08,2.95,.07)
m.box(JADE,0,12.31,0,8.62,1.78,4.78,.28,.50)
m.box(GOLD,0,13.25,0,4.38,.16,2.5,.12)
m.column(JADE,0,0,[(13.33,1.04),(14.2,1.04),(14.25,1.16),(15.08,.22)],8)
m.column(GOLD,0,0,[(15.08,.10),(15.95,.04)],8)
m.box(JADE,0,5.21,2.65,8.14,.28,1.25,.13)
l.box(GLOW,0,5.02,3.13,7.62,.08,.07)


m,l = prefab('RotaryGarden')
# Ring around the existing plaza sculpture, on its top deck. Keep centre open.
for k in range(16):
    a=math.tau*k/16
    def polar(r,t,y):
        return r*math.cos(a+t),y,r*math.sin(a+t)
    for color,lo,hi,inner,outer in ((PEARL,0,.43,6.01,8.07),(JADE,.43,.67,6.15,7.92)):
        m.tiers(color,[[polar(r,t,y) for r,t in
                       ((inner,-.171),(outer,-.171),(outer,.171),(inner,.171))] for y in (lo,hi)])
    for j in range(4):
        px,_,pz=polar(7,(j-1.5)*.074,0)
        m.column(FERN if j%2 else '709250',px,pz,[(.65,.45),(.94+.12*(j%2),.26)],7)
    x,_,z=polar(8.40,0,0)
    m.column(SLATE,x,z,[(0,.17),(.43,.12)])
    l.column(GLOW,x,z,[(.43,.12),(.77,.12)])
    m.column(GOLD,x,z,[(.77,.15),(.86,.11)])


m,l = prefab('SkyPortico')
# Glazed connector supported on pilotis, with a sheltered lobby at ground level.
for x in (-2.9,2.9):
    for z in (-1.78,1.78):
        m.column(PEARL,x,z,[(0,.41),(.62,.41),(.83,.27),(5.22,.27),(5.65,.51)])
        m.column(GOLD,x,z,[(.62,.42),(.71,.42)])
m.box(INK,0,2.49,-1.39,4.80,4.98,1.53,.26)
for i in range(4):
    x=(i-1.5)*1.1
    m.panel(SKY,x,2.09,-.608,1.04,4.08)
    m.box(STEEL,x+.52,2.08,-.57,.09,4.16,.11)
    l.panel(GLOW,x,4.52,-.608,1.04,.53)
for x in (-.19,.19):
    m.box(GOLD,x,1.37,-.47,.06,1.24,.08)
m.box(SLATE,0,5.20,.40,7.12,.51,6.11,.36)
l.box(GLOW,0,5.04,3.48,6.35,.13,.09)
for y in (5.65,9.49):
    m.box(IVORY,0,y,0,13.54,.46,5.59)
m.box(JADE,0,7.57,0,13.50,3.45,5.12)
for s in (-1,1):
    for i in range(10):
        x=(i-4.5)*1.33
        m.box(SKY if i%3 else '60939e',x,7.57,s*2.565,1.22,3.07,.04)
        m.box(PEARL,x+.62,7.57,s*2.60,.07,3.48,.13)
        m.beam(GOLD,(x-.61,6.02,s*2.67),(x+.61,9.10,s*2.67),.058)
    l.box(GLOW,0,8.81,s*2.62,13.24,.07,.045)


m,_ = prefab('AirPlant')
m.box(STEEL,-.62,1.25,0,3.10,2.50,2.93,.12)
m.box(INK,-.62,2.56,0,3.28,.18,3.09,.12)
for s in (-1,1):
    for j in range(9):
        m.box(SLATE,-.62,.42+j*.207,s*1.47,2.52,.123,.145)
for z in (-.75,.75):
    m.box(PEARL,1.93,1.58,z,2.04,.75,.89)
    m.box(PEARL,2.58,.60,z,.74,1.20,.89)
    for x in (1.15,1.76,2.25):
        m.box(STEEL,x,1.58,z,.085,.83,.97)
    for y in (.12,.82):
        m.box(STEEL,2.58,y,z,.86,.10,.97)
    m.column(STEEL,-.65,z,[(2.65,.63),(3.14,.64)])
    m.column(INK,-.65,z,[(3.14,.57),(3.19,.57)])
    for k in range(8):
        a=math.tau*k/8
        m.beam(STEEL,(-.65,3.225,z),(-.65+.53*math.cos(a),3.225,z+.53*math.sin(a)),.035)


m,l = prefab('PearlFacade')
# Alternating bronze screens in front of the existing ribbon windows.
for j in range(7):
    y=1.85+j*4
    m.box(IVORY,0,y-1.64,0,25,.41,1.02,.19)
    for k in range(10):
        x=(k-4.5)*2.45
        m.box(JADE,x,y,-.31,2.42,2.91,.14)
        m.panel('385566',x,y,-.22,2.15,2.72)
        for s in (-1,1):
            m.beam(GOLD,(x+s*1.02,y-1.46,.32),(x,y+1.46,.32),.073)
        if (k+j)%3==0:
            l.box(GLOW,x,y-.96,.11,.51,1.00,.13)
for k in range(11):
    x=(k-5)*2.45
    m.box(TAN,x,13.99,.32,.21,27.88,.71)
    m.box(GOLD,x,27.91,.40,.42,.66,.71)
m.box(IVORY,0,28.31,.03,25.60,.57,1.44,.26)
l.box(GLOW,0,28.03,.76,25.12,.10,.10)


m,l = prefab('MarketAlley')
# Two distinct four-metre shopfronts flank a paved lane.
m.box(SLATE,0,.045,0,3.45,.09,8.5)
for i in range(10):
    m.box(STEEL,0,.098,(i-4.5)*.82,2.81,.024,.79)
for s in (-1,1):
    x=s*3.61
    h=9.82 if s>0 else 7.26
    wall = BRICK if s>0 else TAN
    m.box(wall,x,h/2,-.74,4.02,h,6.52)
    m.box(SLATE,x,h+.12,-.74,4.36,.24,6.88,.14)
    m.box(INK,x,1.7,2.56,3.87,3.40,.12)
    m.box(SKY,x+s*1.21,1.49,2.69,1.08,2.98,.07)
    m.box(GOLD,x+s*.89,1.3,2.75,.045,1,.08)
    for dx in (-1.94,1.94):
        m.box(JADE,x+dx,1.94,3.17,.13,3.88,1.32)
    m.box(IVORY,x,3.69,3.11,4.15,.26,1.63)
    l.box(GLOW,x,3.55,3.79,3.82,.065,.08)
    for k in range(2 if s>0 else 1):
        for j in (-1,1):
            opening(m,l if j==s else m,x+.91*j,5.89+2.43*k,2.54,1.36,1.80)
    for z in (-2.81,-.4,1.76):
        m.box(INK,1.6*s,1.67,z,.102,2.42,1.52)
        m.box(SKY,1.52*s,1.67,z,.067,2.19,1.32)
        m.box(JADE,1.33*s,3.02,z,.58,.11,1.95)
    m.column(STEEL,5.67*s,-2.81,[(0,.087),(h,.087)])
    for y in (.81,3.48,6.32):
        m.column(INK,5.67*s,-2.81,[(y,.11),(y+.1,.11)])
for z in (-2.2,1.82):
    m.beam(INK,(-1.61,4.06,z),(1.61,4.06,z),.026)
    for x in (-.96,0,.96):
        l.column(GLOW,x,z,[(3.47,.117),(3.58,.204),(3.93,.204),(4.06,.117)],8)
        m.column(RED,x,z,[(3.47,.128),(3.52,.128)],8)


m,l = prefab('CeramicShelf')
m.box(JADE,0,.21,0,2.41,.42,.87)
for y in (.47,1.24,2.01):
    m.box(TAN,0,y,0,2.4,.1,.81)
    for i in range(4):
        x=(i-1.5)*.55
        if i%2:
            m.column(IVORY,x,0,[(y+.05,.129),(y+.32,.225),(y+.46,.092),(y+.61,.088)])
            m.column(BLUE,x,0,[(y+.28,.22),(y+.32,.23)])
        else:
            m.column(SKY,x,0,[(y+.05,.12),(y+.29,.249),(y+.31,.232),(y+.19,.14)])
            m.column(GOLD,x,0,[(y+.29,.252),(y+.306,.25)])
for x in (-1.17,1.17):
    m.box(GOLD,x,1.47,0,.07,2.86,.82)
l.box(GLOW,0,2.91,0,2.4,.061,.53)


m,l = prefab('LeatherDisplay')
for i,h in enumerate((.63,1.10,.88)):
    x=(i-1)*.751
    m.box(TAN,x,h/2,0,.72,h,.71,.09)
    m.box(GOLD,x,h+.033,0,.72,.06,.71,.09)
    c=(BRICK,JADE,INK)[i]
    m.box(c,x,h+.31,0,.63,.50,.32,.053,.87)
    m.box(GOLD,x,h+.38,.166,.10,.082,.035)
    for z in (-.06,.06):
        for j in range(8):
            def loop(t):
                return x+.147*math.cos(t),h+.55+.211*math.sin(t),z
            m.beam(c,loop(math.pi*j/8),loop(math.pi*(j+1)/8),.023)
m.box(GOLD,0,2.56,0,2.20,.18,.051)
for x in (-.86,0,.86):
    l.column(GLOW,x,0,[(2.21,.147),(2.54,.081)])


def sign(name, word, bg, glow, ink):
    m,l = prefab(name)
    l.material=glow
    m.box(bg,0,0,0,3.67,.87,.18,.05)
    # Handmade strokes in a normalized, five-high grid.
    glyphs = {
        'K': [[(0,0),(0,5)],[(3,5),(0,2.4),(3,0)]],
        'I': [[(0,5),(3,5)],[(1.5,0),(1.5,5)],[(0,0),(3,0)]],
        'R': [[(0,0),(0,5),(2.6,5),(3,4.6),(3,3),(2.6,2.6),(0,2.6)],[(1,2.6),(3,0)]],
        'O': [[(0,.5),(0,4.5),(.5,5),(2.5,5),(3,4.5),(3,.5),(2.5,0),(.5,0),(0,.5)]],
        'A': [[(0,0),(1.5,5),(3,0)],[(.54,1.7),(2.46,1.7)]],
        'M': [[(0,0),(0,5),(1.5,2.45),(3,5),(3,0)]],
        'U': [[(0,5),(0,.5),(.5,0),(2.5,0),(3,.5),(3,5)]],
    }
    for i,ch in enumerate(word):
        for stroke in glyphs[ch]:
            for a,b in zip(stroke,stroke[1:]):
                def point(t):
                    return (i-(len(word)-1)/2)*.67+(t[0]-1.5)*.12,(t[1]-2.5)*.11,.124
                l.beam(ink,point(a),point(b),.034)


sign('KiroSign','KIRO',JADE,lit,GLOW)
sign('AimuSign','AIMU',INK,cool,'6ef7fd')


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
    root.location.x = [0,16,33,45,63,85,94,98,102,107][i]-50
bpy.ops.object.select_all(action='SELECT')
export('UrbanFrontages')
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_distance = 90
        view.shading.color_type = 'VERTEX'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'UrbanFrontages.blend'), compress=True)
