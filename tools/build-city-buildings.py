"""Original, free-standing metric city prefabs. Blender 4.3 / glTF 2.0.
From the repository root:
  blender -b -t 2 --factory-startup --python-exit-code 1 --python tools/build-city-buildings.py
  npx --yes @gltf-transform/cli@4.5.1 draco building-kit/CityBuildings.glb public/models/city-buildings.glb
The building-kit folder contains reusable uncompressed exports and native source.
"""
import math
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[1] / 'building-kit'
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


masonry = surface('Mineral cladding', .82, .01)
trim = surface('Brushed trim', .36, .52)
glass = surface('Solar glazing', .19, .24)
lit = surface('Occupied windows', .40, .02, True)


class Mesh:
    """Work in Y-up, in metres. Local +Z is the main street; rotate the drawing frame for each side."""
    def __init__(self, root, name, material):
        self.name, self.material, self.root = root.name + '_' + name, material, root
        self.points, self.faces, self.tint = [], [], []
        self.side = 0

    def add(self, color, points, faces):
        first = len(self.points)
        rgb = tuple(c / 255 for c in bytes.fromhex(color))
        for x, y, z in points:
            for _ in range(self.side):
                x, z = z, -x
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

    def arch(self, color, x, y, z, w, h):
        # The sill and curved head sit in the same plane.
        pts = [(x-w/2,y,z), (x+w/2,y,z)]
        for j in range(13):
            a = math.pi*j/12
            pts.append((x+w/2*math.cos(a), y+h-w/2+w/2*math.sin(a), z))
        self.add(color, pts, [tuple(range(len(pts)))])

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


class Building:
    def __init__(self, name, description):
        group = bpy.data.collections.new(name)
        scene.collection.children.link(group)
        root = bpy.data.objects.new(name, None)
        group.objects.link(root)
        root['description'] = description
        root['scale'] = 'metres; ground-centred pivot; local front = -Y Blender / +Z glTF'
        self.root = root
        self.wall = Mesh(root, 'Shell', masonry)
        self.rail = Mesh(root, 'Metalwork', trim)
        self.glass = Mesh(root, 'Glass', glass)
        self.light = Mesh(root, 'Interior', lit)
        self.parts = [self.wall, self.rail, self.glass, self.light]

    def sides(self, w, d):
        for side in range(4):
            for part in self.parts:
                part.side = side
            yield (w, d/2) if side % 2 == 0 else (d, w/2)
        for part in self.parts:
            part.side = 0

    def arcade(self, width, depth, tone):
        # Continuous colonnade over a recessed glazed lobby on all four sides.
        m, r, g, l = self.parts
        m.box(SLATE, 0, .12, 0, width, .24, depth, .46)
        g.box(INK, 0, 2.36, 0, width-4, 4.24, depth-4)
        m.box(tone, 0, 4.75, 0, width, .56, depth, .42)
        for span, face in self.sides(width, depth):
            step = (span-4.8)/6
            for j in range(7):
                x = (j-3)*step
                m.box(tone, x, 2.36, face-.63, .52, 4.24, .64)
                r.box(GOLD, x, .49, face-.63, .6, .48, .72)
                r.box(STEEL, x, 2.36, face-1.90, .12, 4.24, .18)
                if j == 6:
                    continue
                x += step / 2
                l.panel(GLOW, x, 3.60, face-1.965, step-.2, .68)
                g.panel(SKY, x, 1.81, face-1.958, step-.32, 2.81)
                r.box(PEARL, x, 1.82, face-1.90, .068, 2.88, .08)
                if j in (2, 3):
                    for dx in (-.18,.18):
                        r.box(GOLD,x+dx,1.45,face-1.78,.06,1.15,.09)
            r.box(SLATE, 0, 4.27, face+.33, span*.46, .25, 2.23)
            l.box(GLOW, 0, 4.14, face+1.33, span*.42, .045, .09)

    def plantroom(self, level):
        m, r, _, _ = self.parts
        m.box(STEEL, 0, level+1.55, 0, 10, 3.1, 6.5, .4)
        r.box(INK, 0, level+3.2, 0, 10.55, .22, 7, .36)
        for side in (-1,1):
            for i in range(7):
                r.box(SLATE,0,level+.64+i*.29,side*3.30,8,.145,.18)
        for x in (-2.25,2.25):
            r.box(STEEL, x, level+3.73, 0, 3.2, .9, 3.2, .47)
            r.box(INK, x, level+4.24, 0, 2.64, .19, 2.64, .60)
        r.box(STEEL, 0, level+6.6, 1.5, .21, 6.6, .21)

    def finish(self):
        for part in self.parts:
            part.finish()
        return self.root


def office():
    b = Building('AsterTower', 'Three setbacks, blue curtain wall, fins and roof equipment')
    m, r, g, l = b.parts
    b.arcade(34, 30, PEARL)
    y = 5.03
    for step, (w,d,levels) in enumerate([(32,28,5),(27,24,9),(21,19,5)]):
        height = 3.7*levels
        g.box('30506a',0,y+height/2,0,w,height,d,.65)
        for span, face in b.sides(w,d):
            n = round(span/3)
            pitch = (span-1.5)/n
            for j in range(n+1):
                x = (j-n/2)*pitch
                r.box(PEARL if j%3 == 0 else STEEL, x,y+height/2,face+.13,
                      .19 if j%3 == 0 else .1,height,.38 if j%3 == 0 else .2)
                if j == n:
                    continue
                for k in range(levels):
                    warm = (j*27 + k*11 + step*17 + m.side*9 + k*j) % 13 < 3
                    color = GLOW if warm else [SKY, '47627a', '385874'][(j*3+k*k+step+m.side)%3]
                    (l if warm else g).panel(color, x+pitch/2, y+1.95+k*3.7,face+.04,pitch-.14,2.64)
            for k in range(levels):
                r.box(SLATE,0,y+.4+3.7*k,face+.08,span-1.32,.46,.24)
        y += height
        m.box(PEARL,0,y+.21,0,w+.75,.42,d+.75,.86)
        y += .42
    b.plantroom(y)
    return b.finish()


def retail():
    b = Building('NagiArcade', 'Chamfered department store with glazed ribbons and bronze lantern crown')
    m, r, g, l = b.parts
    b.arcade(35, 32, TAN)
    m.box(IVORY,0,19.28,0,35,28.5,32,4.05)
    for k in range(7):
        y = 7.03 + k*4
        g.box(JADE,0,y,0,35.20,2.72,32.20,4.1)
        r.box(GOLD,0,y-1.41,0,35.61,.18,32.61,4.25)
        m.box(TAN,0,y+1.5,0,35.80,.38,32.80,4.32)
        for span, face in b.sides(35,32):
            pitch = (span-8.5)/8
            for j in range(8):
                x = (j-3.5)*pitch
                warm = (j+k*2+m.side)%5 in (0,1)
                (l if warm else g).panel(GLOW if warm else '436767',x,y,face+.145,pitch-.23,2.48)
                r.box(GOLD, x,y,face+.18,.098,2.7,.18)
    for span,face in b.sides(35,32):
        for j in (-1,1):
            r.box(GOLD,j*(span/2-4.25),19.12,face+.4,.31,28.2,.56)
        r.box(SLATE,0,6.28,face+.71,8.2,1.68,.45)
        for j in range(7):
            # Architectural sunburst over each entrance; no font/brand dependencies.
            h = 1.21 - abs(j-3)*.23
            l.box(GLOW,(j-3)*.56,6.28,face+.96,.29,h,.066)
    m.box(TAN,0,33.77,0,36,.5,33,4.35)
    g.box(JADE,0,35.94,0,28,3.88,26,5.0)
    for span,face in b.sides(28,26):
        for j in range(13):
            r.box(GOLD,(j-6)*1.26,35.94,face+.28,.27,3.88,.83)
    m.box(IVORY,0,38.16,0,29,.55,27,5.2)
    b.plantroom(38.43)
    return b.finish()


def station():
    b = Building('TokiHall', 'Brick station with stone architraves, clock and two lantern roofs')
    m, r, g, l = b.parts
    m.box(BRICK,0,7.2,0,35,14.4,25)
    for y,h,w in [(.42,.84,35.5),(6.1,.48,35.46),(11.95,.26,35.45),(14.45,.64,36)]:
        m.box(TAN,0,y,0,w,h,w-10)
    for span,face in b.sides(35,25):
        n = 9 if span > 30 else 7
        pitch = (span-.8)/n
        for j in range(n):
            x = (j-(n-1)/2)*pitch
            m.arch(IVORY,x,.25,face+.29,2.95,5.32)
            g.arch(INK,x,.27,face+.33,2.44,5.02)
            l.arch(GLOW,x,.74,face+.37,2.04,4.22)
            r.box(SLATE,x,2.85,face+.46,.1,4.50,.12)
            r.box(SLATE,x,3.25,face+.46,2.2,.13,.12)
            m.box(TAN,x,7.04,face+.22,2.72,.25,.64)
            g.panel(INK,x,9.03,face+.10,2.32,3.80)
            for dx in (-.48,.48):
                (l if j%3==0 else g).panel(GLOW if j%3==0 else SKY,x+dx,9.02,face+.14,.78,3.42)
            m.box(IVORY,x,11.02,face+.24,2.68,.21,.58)
            m.box(TAN,x+pitch*.47,7.65,face+.08,.28,13.3,.30)
        r.box(JADE,0,5.88,face+1.14,span*.56,.26,3)
        l.box(GLOW,0,5.74,face+2.39,span*.50,.06,.14)
    r.box(JADE,0,16.11,0,35.4,2.8,25.4,1.2,.68)
    # Pair of octagonal lantern pavilions on the principal frontage.
    for x in (-11.5,11.5):
        m.box(BRICK,x,17.23,6.9,7.4,5,7.4,1.42)
        m.box(TAN,x,19.86,6.9,7.94,.38,7.94,1.62)
        r.box(JADE,x,21.66,6.9,8.28,3.30,8.28,1.78,.42)
        l.box(GLOW,x,23.93,6.9,2.17,1.25,2.17,.51)
        r.box(SLATE,x,25.30,6.9,3.03,1.5,3.03,.62,.18)
        r.box(GOLD,x,26.60,6.9,.14,1.26,.14)
        for dx in (-1.29,0,1.29):
            g.arch(INK,x+dx,16.91,10.64,1.02,2.04)
    m.box(BRICK,0,16.02,10,7.6,6.8,5.66)
    r.box(SLATE,0,19.55,10,8.14,.45,6.17)
    r.disk(GOLD,0,16.78,12.93,2.13)
    l.disk(GLOW,0,16.78,12.99,1.87)
    for i in range(12):
        a = math.tau*i/12
        r.panel(INK,1.54*math.sin(a),16.78+1.54*math.cos(a),13.05,.14,.23)
    r.panel(INK,0,17.27,13.11,.12,1.08)
    r.panel(INK,.39,16.78,13.16,.84,.14)
    return b.finish()


def terraces():
    b = Building('MidoriCourt', 'Residential terraces with inset balconies and planted parapets')
    m, r, g, l = b.parts
    b.arcade(30,25,SLATE)
    for k in range(5):
        y = 5.03+k*3.44
        w,d = 28-max(0,k-1)*2, 23-max(0,k-1)*2
        m.box(TAN,0,y+1.72,0,w,3.44,d)
        m.box(IVORY,0,y+.12,0,w+3.74,.24,d+3.74,.39)
        for span,face in b.sides(w,d):
            n = round(span/4)
            pitch = (span-.6)/n
            for j in range(n):
                x = (j-(n-1)/2)*pitch
                g.panel(INK,x,y+1.67,face+.04,pitch-.44,2.65)
                warm = (j*7+k*3+m.side)%5 < 2
                (l if warm else g).panel(GLOW if warm else SKY,x,y+1.65,face+.09,pitch-.68,2.46)
                r.box(SLATE,x,y+1.66,face+.13,.07,2.58,.09)
                r.box(STEEL,x+pitch/2,y+.80,face+1.66,.073,1.20,.075)
                if (j+k)%3==0:
                    m.box(SLATE,x,y+.48,face+1.25,pitch*.63,.51,.68)
                    m.box(FERN,x,y+.91,face+1.25,pitch*.59,.43,.61,.10,.87)
            r.box(SLATE,0,y+1.39,face+1.66,span+.15,.11,.14)
            g.box('42676f',0,y+.81,face+1.61,span,.93,.066)
    m.box(IVORY,0,22.42,0,23.9,.4,18.9)
    b.plantroom(22.62)
    return b.finish()


def export(name):
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name+'.glb')), export_format='GLB',
                              use_selection=True, export_yup=True, export_texcoords=False,
                              export_vertex_color='ACTIVE', export_extras=True,
                              export_materials='EXPORT', export_animations=False)


roots = [office(), retail(), station(), terraces()]
for i, root in enumerate(roots):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (root, *root.children):
        obj.select_set(True)
    export(root.name)
    root.location.x = (i-1.5)*48
bpy.ops.object.select_all(action='SELECT')
export('CityBuildings')
# The .blend opens as a spaced-out kit, while standalone GLBs retain an origin pivot.
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_distance = 150
        view.region_3d.view_location = (0,0,19)
        view.shading.color_type = 'VERTEX'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'CityBuildings.blend'), compress=True)
