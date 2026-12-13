"""Original 1:1 Tokyo sidewalk props; no files, fonts or add-ons beyond Blender.
Run from repo root:
  blender -b -t 2 --factory-startup --python-exit-code 1 --python tools/build-city-kit.py
  npx --yes @gltf-transform/cli@4.5.1 draco city-kit.raw.glb public/models/city-kit.glb
Only the compressed output belongs in the game; remove the raw file after export.
"""
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
STEEL, DARK, WHITE, TEAL = '89969e', '27333d', 'f4f1e4', '0a817e'
RED, AMBER, WOOD, INK = 'ce3935', 'f6bc49', 'ad6637', '131c25'


def material(name, roughness, metallic=0, alpha=1, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (1, 1, 1, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Alpha'].default_value = alpha
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
    if glow:
        shader.inputs['Emission Color'].default_value = (1, .83, .61, 1)
        shader.inputs['Emission Strength'].default_value = glow
    return mat


paint = material('Satin enamel', .48, .17)
glass = material('Smoked safety glass', .21, .12, .25)
light = material('Diffused strip', .43, 0, 1, .9)


class Part:
    """Author in Three's local metres: +X right, +Y up, +Z facing the road."""
    def __init__(self, name):
        self.name = name
        self.vertices, self.faces, self.colors = [], [], []

    def add(self, color, vertices, faces):
        first = len(self.vertices)
        rgb = tuple(c / 255 for c in bytes.fromhex(color))
        for x, y, z in vertices:
            self.vertices.append((x, -z, y))
            self.colors.append((*rgb, 1))
        self.faces.extend(tuple(i + first for i in face) for face in faces)

    def box(self, color, x, y, z, w, h, d, bevel=0):
        # An eight-sided footprint gives painted metal cabinets folded corners.
        a, b, t = w / 2, d / 2, bevel
        outline = [(-a, -b), (a, -b), (a, b), (-a, b)] if not t else [
            (-a+t, -b), (a-t, -b), (a, -b+t), (a, b-t),
            (a-t, b), (-a+t, b), (-a, b-t), (-a, -b+t)]
        n = len(outline)
        points = [(x+u, y+dy, z+v) for dy in (-h/2, h/2) for u, v in outline]
        faces = [tuple(range(n)), tuple(reversed(range(n, n*2)))]
        faces.extend((i, i+n, (i+1) % n+n, (i+1) % n) for i in range(n))
        self.add(color, points, faces)

    def rod(self, color, start, end, radius, n=6):
        along = (Vector(end) - Vector(start)).normalized()
        u = along.orthogonal().normalized() * radius
        v = along.cross(u)
        points = [Vector(p) + cos(tau*i/n)*u + sin(tau*i/n)*v
                  for p in (start, end) for i in range(n)]
        faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
        faces.extend((i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n))
        self.add(color, points, faces)

    def finish(self, mat=paint):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        color = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        for item, rgba in zip(color.data, self.colors):
            item.color_srgb = rgba
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)


def shelter():
    frame, panes, strips = Part('Shelter'), Part('ShelterGlass'), Part('ShelterLight')
    frame.box(DARK, 0, 2.58, 0, 5.8, .16, 1.86, .075)
    frame.box(TEAL, 0, 2.60, .936, 5.63, .07, .02)
    for x in (-2.66, -.90, .90, 2.66):
        frame.box(STEEL, x, 1.25, -.77, .1, 2.50, .12)
        frame.box(DARK, x, .12, -.77, .22, .24, .23, .025)
        frame.rod(STEEL, (x, 2.10, -.77), (x, 2.51, .17), .046)
    for x in (-1.78, 0, 1.78):
        panes.box('8cb6bf', x, 1.28, -.77, 1.65, 2.31, .026)
        frame.box(WHITE, x, 1.04, -.747, 1.65, .054, .012)
        strips.box(WHITE, x, 2.485, .23, 1.25, .035, .095)
    # Slatted bench with end supports and arm dividers.
    for x in (-1.69, -.44, .81):
        frame.box(STEEL, x, .23, -.26, .09, .46, .49)
        frame.box(DARK, x, .59, -.38, .075, .32, .065)
        frame.box(DARK, x, .75, -.2, .09, .05, .41)
    for i in range(4):
        frame.box(WOOD, -.44, .47, -.47 + .137*i, 2.76, .057, .118)
    for y in (.75, .91):
        frame.box(WOOD, -.44, y, -.54, 2.76, .132, .06)
    # Route totem: stylised bus, coloured route bands and stylised timetable.
    frame.box(DARK, 2.1, 1.22, .32, .87, 2.44, .18, .05)
    frame.box(WHITE, 2.1, 1.36, .418, .73, 1.96, .02)
    frame.box(TEAL, 2.1, 2.03, .44, .73, .59, .025)
    frame.box(WHITE, 2.1, 2.03, .465, .39, .32, .035)
    frame.box(TEAL, 2.1, 2.07, .49, .31, .14, .02)
    for x in (1.98, 2.22):
        frame.box(WHITE, x, 1.845, .466, .055, .06, .03)
    for i, tone in enumerate([RED, TEAL, AMBER]):
        frame.box(tone, 1.86, 1.58 - .19*i, .44, .09, .10, .025)
        frame.box(DARK, 2.16, 1.58 - .19*i, .44, .39, .045, .025)
    for i in range(6):
        frame.box(STEEL, 2.1, 1.01 - .10*i, .44, .56, .022, .025)
    frame.finish()
    panes.finish(glass)
    strips.finish(light)


def cycle():
    b = Part('Bicycle')
    for x in (-.56, .56):
        # Hollow tyres with a narrow silver inner rim, and crossed spokes.
        n = 20
        for r, inner, tone in [(.34, .306, INK), (.306, .29, STEEL)]:
            profile = [(r, -.019), (r, .019), (inner, .019), (inner, -.019)]
            pts = [(x + radius*cos(tau*i/n), .34 + radius*sin(tau*i/n), z)
                   for i in range(n) for radius, z in profile]
            faces = [(i*4+j, ((i+1)%n)*4+j, ((i+1)%n)*4+(j+1)%4, i*4+(j+1)%4)
                     for i in range(n) for j in range(4)]
            b.add(tone, pts, faces)
        for i in range(4):
            u, v = .294*cos(tau*i/8), .294*sin(tau*i/8)
            b.rod(STEEL, (x-u,.34-v,0), (x+u,.34+v,0), .005, 4)
    rear, front, crank = (-.56,.34,0), (.56,.34,0), (-.1,.30,0)
    seat, head = (-.25,.78,0), (.39,.75,0)
    for start, end in [(rear, crank), (rear, seat), (seat, crank), (crank, head),
                       (head, front), (head, (-.17,.54,0))]:
        b.rod(TEAL, start, end, .024)
    b.rod(STEEL, head, (.34,1.04,0), .018)
    b.rod(STEEL, seat, (-.29,.89,0), .017)
    b.box(INK, -.28, .90, 0, .25, .057, .155, .035)
    b.rod(DARK, (.34,1.04,-.26), (.34,1.04,.26), .022)
    b.rod(STEEL, (-.1,.30,-.06), (-.1,.30,.06), .095, 10)
    b.rod(DARK, (-.1,.30,.04), (-.28,0,.22), .016)
    b.box(DARK, .56, .81, 0, .36, .032, .34)
    for side in (-1, 1):
        b.box(STEEL, .56, .92, side*.17, .36, .22, .022)
        b.box(STEEL, .56+side*.17, .92, 0, .02, .22, .34)
    b.finish()


def vending():
    b, lightbar = Part('Drinks'), Part('DrinksLight')
    b.box(DARK, 0, .08, 0, 1.09, .16, .68)
    b.box(RED, 0, 1.01, 0, 1.23, 1.78, .72, .045)
    b.box(WHITE, 0, 1.40, .364, 1.13, .88, .03)
    b.box(DARK, 0, .43, .36, .81, .24, .06)
    b.box(INK, 0, .45, .394, .72, .145, .02)
    b.box(WHITE, .37, .80, .38, .31, .28, .044)
    b.box(INK, .36, .86, .406, .20, .08, .02)
    b.box(TEAL, .44, .745, .409, .062, .062, .02)
    b.box(WHITE, -.32, .81, .37, .34, .055, .03)
    for row in range(3):
        y = 1.09 + row*.27
        b.box(STEEL, 0, y-.095, .423, 1.10, .04, .12)
        lightbar.box(WHITE, 0, y+.137, .409, 1.06, .025, .07)
        for i in range(8):
            x = (i-3.5)*.13
            tone = [TEAL, RED, '285497', AMBER, '7b9943'][(i+row*3)%5]
            b.box(tone, x, y+.011, .42, .088, .158 if i%3 else .19, .083)
    b.finish()
    lightbar.finish(light)


def postal():
    b = Part('PostBox')
    b.box(DARK, 0, .05, 0, .54, .10, .45)
    b.box(RED, 0, .36, 0, .21, .66, .21, .025)
    b.box(RED, 0, 1.02, 0, .78, .92, .50, .046)
    for x in (-.18, .18):
        b.box(INK, x, 1.25, .257, .287, .069, .026)
        b.box(RED, x, 1.30, .288, .313, .04, .125)
        b.box(WHITE, x, 1.14, .257, .24, .065, .014)
    for y in (.91, .99):
        b.box(WHITE, 0, y, .257, .235, .033, .016)
    b.box(WHITE, 0, .83, .257, .037, .16, .016)
    b.finish()


def utility():
    b = Part('Utility')
    b.box(DARK, 0, .08, 0, .85, .16, .56)
    b.box('687c76', 0, .72, 0, .82, 1.20, .52, .04)
    b.box('9ca9a0', 0, 1.34, 0, .90, .07, .59, .03)
    b.box(DARK, 0, .72, .265, .69, 1.035, .022)
    b.box('82918a', 0, .72, .28, .66, 1.01, .02)
    for i in range(5):
        b.box(DARK, 0, 1.115 - .052*i, .297, .47, .022, .025)
    b.box(STEEL, .25, .67, .30, .046, .19, .04)
    b.box(AMBER, -.18, .70, .295, .14, .09, .014)
    b.finish()


def sign():
    b = Part('Wayfinder')
    b.rod(DARK, (0,0,0), (0,3.28,0), .06, 8)
    b.rod(STEEL, (0,0,0), (0,.32,0), .112, 8)
    for side, y in [(-1,3.01), (1,2.54)]:
        x = side*.48
        b.box(DARK, x, y, .08, 1.54, .405, .12)
        b.box('2368a7', x, y, .147, 1.48, .35, .02)
        b.box(WHITE, x+side*.424, y, .165, .332, .035, .022)
        for dy in (-.11,.11):
            b.rod(WHITE, (x+side*.59,y,.166), (x+side*.466,y+dy,.166), .024, 4)
        b.box(WHITE, x-side*.27, y+.045, .165, .66, .035, .022)
        b.box(WHITE, x-side*.365, y-.045, .165, .47, .018, .022)
    b.finish()


def paving():
    b = Part('Tactile')
    b.box('ce8c23', 0, .009, 0, 2.40, .018, .32)
    for i in range(4):
        b.box('edb831', 0, .021, (i-1.5)*.075, 2.38, .009, .038)
    b.finish()


for model in (shelter, cycle, vending, postal, utility, sign, paving):
    model()

path = Path(__file__).resolve().parents[1] / 'city-kit.raw.glb'
path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True,
                          export_vertex_color='ACTIVE', export_texcoords=False,
                          export_materials='EXPORT', export_animations=False)
print('Exported', path, path.stat().st_size, 'bytes')
