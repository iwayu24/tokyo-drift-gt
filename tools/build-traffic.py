"""Original unbranded city fleet. From the project root:
blender -b -t 2 -P tools/build-traffic.py
gltf-transform draco traffic-raw.glb public/models/traffic.glb
The second step uses @gltf-transform/cli and the game's bundled Draco decoder.
"""
from math import sin, cos, pi, tau
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
# Linear RGB. White paint and rear lenses are tinted per instance by TrafficFleet.
def material(name, rgb, rough, metal=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    p = mat.node_tree.nodes['Principled BSDF'].inputs
    p['Base Color'].default_value = (*rgb, 1)
    p['Metallic'].default_value = metal
    p['Roughness'].default_value = rough
    if glow:
        p['Emission Color'].default_value = (*rgb, 1)
        p['Emission Strength'].default_value = glow
    return mat

materials = {
    'paint': material('Pearl', (1,1,1), .235, .36),
    'glass': material('Solar glazing', (.028,.065,.095), .12, .42),
    'rubber': material('Black elastomer', (.013,.015,.020), .62),
    'alloy': material('Machined alloy', (.42,.46,.51), .25, .74),
    'light': material('Projector', (.85,.95,1), .16, .1, 1.25),
    'brake': material('Rear LEDs', (1,1,1), .2, .08),
    'taxi': material('Cab marker', (1,.59,.065), .25, .1, .65),
    'plate': material('Plate enamel', (.76,.79,.71), .37),
}
# Source coordinates are (lateral, forward, height). The runtime uses Y up, Z forward.
def mesh(kind, points, faces):
    vertices, polygons = pieces.setdefault(kind, ([], []))
    offset = len(vertices)
    vertices.extend((x,-z,y-.65) for x,z,y in points)
    polygons.extend(tuple(i + offset for i in f) for f in faces)

def loft(kind, rings):
    n = len(rings[0])
    faces = [tuple(reversed(range(n))), tuple(range((len(rings)-1)*n,len(rings)*n))]
    for r in range(len(rings)-1):
        for i in range(n):
            a = r*n+i
            b = r*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    mesh(kind, [p for ring in rings for p in ring], faces)

def box(kind, x,z,y, w,d,h, bevel=0):
    a,b=w/2,d/2
    if bevel:
        t=min(a*.9,b*.9,bevel)
        rect=[(-a+t,-b),(a-t,-b),(a,-b+t),(a,b-t),(a-t,b),(-a+t,b),(-a,b-t),(-a,-b+t)]
    else:
        rect=[(-a,-b),(a,-b),(a,b),(-a,b)]
    loft(kind,[[(x+u,z+v,k) for u,v in rect] for k in (y-h/2,y+h/2)])

def rail(kind, a, b, radius):
    a,b = Vector(a),Vector(b)
    direction=(b-a).normalized()
    normal=direction.orthogonal().normalized()*radius
    cross=direction.cross(normal)
    loft(kind, [[p+normal*cos(i*pi/2)+cross*sin(i*pi/2) for i in range(4)] for p in (a,b)])

def wheel(side, axle, width, radius):
    # Turned sidewall, recessed barrel and brushed split-spoke face.
    cx=side*(width-.087)
    def lathe(kind, profile, n=24):
        loft(kind, [[(cx+side*dx,axle+r*cos(i*tau/n),radius+r*sin(i*tau/n))
                     for i in range(n)] for dx,r in profile])
    lathe('rubber', [(-.118,radius-.03),(-.092,radius),(.073,radius),(.1,radius-.024),(.11,radius*.73)])
    lathe('alloy', [(.111,radius*.74),(.119,radius*.71)])
    lathe('rubber', [(.12,radius*.635),(.123,radius*.635)])
    lathe('alloy', [(.124,.063),(.137,.053)], 12)
    for i in range(7):
        angle=i*tau/7
        for s in [-1,1]:
            rail('alloy', (cx+side*.124,axle+.039*cos(angle),radius+.039*sin(angle)),
                 (cx+side*.125,axle+radius*.67*cos(angle+.17*s),radius+radius*.67*sin(angle+.17*s)),.014)

for name,van in [('sedan',False),('van',True)]:
    pieces={}
    w,L=(.86,1.925) if van else (.91,2.175)
    axle,r=(1.22,.294) if van else (1.35,.316)
    belt = 1.01 if van else .898
    roof = 1.89 if van else 1.465
    # Cross-sections include a pointed shoulder, inset sills and real wheel openings.
    sections=[(-L,.79,.06),(-L+.09,.94,.035),(-L+.24,.989,.018)]
    for a in (-axle,axle):
        for i in range(11):
            sections.append((a-(r+.047)*cos(i*pi/10),1,0))
    sections += [(L-.25,.986,.046),(L-.08,.92,.088),(L,.79,.123)]
    rings=[]
    for z,scale,drop in sorted(sections):
        width=w*scale
        dist=abs(abs(z)-axle)
        bottom=.187 if dist>r+.0471 else r+max(0,(r+.047)**2-dist**2)**.5
        shoulder=belt-drop
        profile=[(.0,.164),(.70*width,.164),(.81*width,bottom),(.975*width,bottom),
                 (width,max(.60,bottom+.025)),(.987*width,shoulder-.074),(.90*width,shoulder-.019),(.67*width,shoulder)]
        rings.append([(x,z,y) for x,y in profile]+[(-x,z,y) for x,y in reversed(profile[1:])])
    loft('paint',rings)
    # Chamfered cabin, curved roof crown and full-length tinted glazing.
    rear,front,back_top,front_top=(-1.805,1.54,-1.72,1.10) if van else (-1.60,1.29,-.91,.53)
    low,high=w*.915,w*(.858 if van else .766)
    def outline(x,back,nose,h,corner):
        return [(u,v,h) for u,v in [(-x+corner,back),(x-corner,back),(x,back+corner),
                                  (x,nose-corner),(x-corner,nose),(-x+corner,nose),(-x,nose-corner),(-x,back+corner)]]
    loft('glass',[outline(low,rear,front,belt-.065,.115),outline(high,back_top,front_top,roof-.069,.12)])
    loft('paint',[outline(high+.012,back_top-.012,front_top+.012,roof-.075,.125),
                  outline(high-.034,back_top+.026,front_top-.041,roof-.018,.15),
                  outline(high-.19,back_top+.125,front_top-.14,roof,.10)])
    for s in [-1,1]:
        for a in [-axle,axle]:
            wheel(s,a,w,r)
            for j in range(10):
                def arch(i):
                    return (s*w*.981, a-(r+.053)*cos(i*pi/10),r+(r+.053)*sin(i*pi/10))
                rail('rubber',arch(j),arch(j+1),.013)
        # A/C pillars, dark central mullions, quarter glass and polished belt trim.
        for z,t,rad,kind in [(rear+.10,back_top+.09,.073 if van else .092,'paint'),
                             (front-.10,front_top-.093,.041,'paint'),
                             (-.06,-.13,.054,'rubber'),(-.94 if van else -1.16,-.96 if van else -.81,.023,'rubber')]:
            rail(kind,(s*low,z,belt-.046),(s*high,t,roof-.063),rad)
        rail('alloy',(s*low,rear+.115,belt-.028),(s*low,front-.10,belt-.028),.014)
        rail('rubber',(s*w*.978,-axle+.42,.239),(s*w*.978,axle-.42,.239),.034)
        rail('alloy',(s*w*.982,-axle+.42,.30),(s*w*.982,axle-.42,.30),.011)
        for door in [-.81,.70]:
            box('alloy',s*.997*w,door-.11,belt-.123,.028,.18,.028,.01)
        for gap in [-.08,.82,-.84]:
            rail('rubber',(s*1.001*w,gap,.60),(s*.989*w,gap,belt-.078),.0065)
            rail('rubber',(s*.98*w,gap,.292),(s*1.001*w,gap,.60),.006)
        mirror_z=.99 if van else .85
        rail('rubber',(s*.85*w,mirror_z,belt),(s*(w+.065),mirror_z,belt+.092),.026)
        box('paint',s*(w+.074),mirror_z,belt+.11,.20,.14,.108,.05)
        box('glass',s*(w+.074),mirror_z-.072,belt+.11,.15,.01,.077)
        # Swept light housings with two DRL blades and wraparound rear lenses.
        for direction in [-1,1]:
            h = belt-(.209 if direction>0 else .147)
            outer=s*(w*.925)
            inner=s*(w*.413)
            for level in [-.044,0,.044]:
                rail('rubber',(inner,direction*(L+.009),h+level),(outer,direction*(L-.065),h+level+.027),.046)
            light='light' if direction>0 else 'brake'
            for level in [-.028,.035]:
                rail(light,(inner,direction*(L+.049),h+level),(outer,direction*(L-.029),h+level+.027),.018)
            rail(light,(outer,direction*(L-.029),h+.062),(s*w*.992,direction*(L-.265),h+.095),.023)
        box('rubber',s*w*.681,L-.028,.37,.23,.127,.123,.045)
        box('light',s*w*.681,L+.04,.373,.133,.017,.023)
        box('brake',s*w*.67,-L-.006,.353,.18,.027,.039)
    for direction in [-1,1]:
        box('rubber',0,direction*(L-.05),.235,w*1.76,.125,.065,.055)
        box('plate',0,direction*(L+.04),.52,.357,.025,.177,.012)
        for index in range(4):
            box('rubber',.054*(index-1.5),direction*(L+.055),.503,.022,.009,.051)
    box('rubber',0,L+.012,.377,.90,.043,.157,.016)
    for y in [.33,.375,.42]:
        box('alloy',0,L+.035,y,.82,.008,.009)
    box('rubber',0,L+.018,belt-.21,.67,.021,.11)
    box('alloy',0,L+.041,belt-.18,.68,.012,.017)
    box('alloy',0,-L-.016,belt-.153,.64,.018,.026)
    if van:
        # Opaque cargo-side security rails and vertical tailgate framing.
        for s in [-1,1]:
            box('alloy',s*.625,-.28,roof+.021,.043,2.34,.048,.01)
            rail('paint',(s*.695,-1.814,1.01),(s*.62,-1.729,1.81),.036)
        box('brake',0,-1.734,1.79,.335,.023,.036)
    else:
        box('brake',0,-1.546,.944,.293,.055,.03)
        box('taxi',0,-.12,roof+.083,.46,.24,.181,.062)
        for s in [-1,1]:
            box('taxi',s*.899,0,.686,.02,1.71,.033)
    for part,(verts,faces) in pieces.items():
        key=name+'_'+part
        data=bpy.data.meshes.new(key)
        data.from_pydata(verts,[],faces)
        bm=bmesh.new(); bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        bm.to_mesh(data); bm.free()
        data.update()
        obj=bpy.data.objects.new(key,data)
        bpy.context.collection.objects.link(obj)
        data.materials.append(materials[part])

target = Path('traffic-raw.glb').resolve()
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,
                          export_texcoords=False,export_tangents=False,export_cameras=False,export_lights=False)
print('Traffic fleet:',target,target.stat().st_size)
