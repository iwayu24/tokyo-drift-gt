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
    'windows': material('Cabin glazing', (.042,.091,.141), .19, .16),
    'seats': material('Woven upholstery', (.24,.174,.115), .83),
    'rubber': material('Black elastomer', (.013,.015,.020), .62),
    'alloy': material('Machined alloy', (.42,.46,.51), .25, .74),
    'light': material('Projector', (.85,.95,1), .16, .1, 1.25),
    'brake': material('Rear LEDs', (1,1,1), .2, .08),
    'taxi': material('Cab marker', (1,.59,.065), .25, .1, .65),
    'plate': material('Plate enamel', (.76,.79,.71), .37),
}
windows = materials['windows']
windows.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .39
windows.surface_render_method = 'BLENDED'
windows.use_backface_culling = True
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

def cabin(name, belt, roof, low, high, front, front_top):
    # A small passenger compartment above the body shell. Separate head restraints,
    # reclining contoured seat backs and bolsters remain visible through the windows.
    rows = {
        'sedan': (.17, -.66), 'van': (.61,-.41,-1.31), 'wagon': (.21,-.72),
        'hatch': (.13,-.82), 'bus': (2.32,1.39,.56,-.32,-1.15,-1.98,-2.70),
        'delivery': (1.07,),
    }[name]
    rise = min(.74, roof - belt - .15)
    box('rubber',0,(rows[-1]+rows[0])*.5,belt+.012,low*1.7,rows[0]-rows[-1]+.61,.044,.05)
    dash_z = front-.19-(front-front_top)*.21
    box('rubber',0,dash_z,belt+.062,low*1.60,.29,.115,.065)
    for z in rows:
        for side in (-1,1):
            if name=='bus' and side==1 and 0<z<.82: continue  # door
            x=side*high*.54
            width=min(.46,high*.67)
            loft('seats',[
                outline_at(x,z,width*.47,.092,belt+.022),
                outline_at(x,z-.058,width*.50,.084,belt+rise*.55),
                outline_at(x,z-.082,width*.40,.064,belt+rise*.68)])
            box('seats',x,z-.098,belt+rise*.865,width*.61,.131,rise*.24,.033)
            for sign in (-1,1):
                rail('alloy',(x+sign*.063,z-.08,belt+rise*.65),(x+sign*.063,z-.10,belt+rise*.78),.008)
                rail('rubber',(x+sign*width*.36,z+.078,belt+.033),
                     (x+sign*width*.34,z-.015,belt+rise*.593),.014)
    if name=='bus':
        for side in (-1,1):
            rail('alloy',(side*.48,-2.77,2.12),(side*.48,2.34,2.12),.024)
            for z in (-2,-.33,1.38):
                rail('alloy',(side*.48,z,belt),(side*.48,z,2.12),.022)

def outline_at(x,z,w,d,h):
    return [(x+u,z+v,h) for u,v in [(-w*.8,-d),(w*.8,-d),(w,-d*.5),(w,d*.5),
                                      (w*.8,d),(-w*.8,d),(-w,d*.5),(-w,-d*.5)]]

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

# half-width, half-length, half-wheelbase, tire radius, belt, roof, cab outline
profiles = {
    'sedan': (.91,2.175,1.35,.316,.898,1.465,(-1.60,1.29,-.91,.53)),
    'van': (.86,1.925,1.22,.294,1.01,1.89,(-1.805,1.54,-1.72,1.10)),
    'hatch': (.849,1.84,1.18,.286,.898,1.485,(-1.744,1.13,-1.355,.41)),
    'wagon': (.924,2.275,1.41,.332,.936,1.53,(-2.149,1.36,-1.86,.56)),
    'bus': (1.034,3.14,1.89,.376,1.13,2.73,(-3.084,3.07,-3.039,2.954)),
    'delivery': (.942,2.376,1.482,.337,1.049,2.021,(.425,2.24,.47,1.873)),
}
for name,(w,L,axle,r,belt,roof,cab) in profiles.items():
    van = name in ('van','delivery','bus')
    pieces={}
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
    rear,front,back_top,front_top=cab
    low,high=(w*.953,w*.939) if name=="bus" else (w*.915,w*(.858 if van else .766))
    def outline(x,back,nose,h,corner):
        return [(u,v,h) for u,v in [(-x+corner,back),(x-corner,back),(x,back+corner),
                                  (x,nose-corner),(x-corner,nose),(-x+corner,nose),(-x,nose-corner),(-x,back+corner)]]
    cabin(name,belt,roof,low,high,front,front_top)
    loft('windows',[outline(low,rear,front,belt-.065,.115),outline(high,back_top,front_top,roof-.069,.12)])
    loft('paint',[outline(high+.012,back_top-.012,front_top+.012,roof-.075,.125),
                  outline(high-.034,back_top+.026,front_top-.041,roof-.018,.15),
                  outline(high-.19,back_top+.125,front_top-.14,roof,.10)])
    for s in [-1,1]:
        for a in [-axle,axle]:
            for j in range(10):
                def arch(i):
                    return (s*w*.981, a-(r+.053)*cos(i*pi/10),r+(r+.053)*sin(i*pi/10))
                rail('rubber',arch(j),arch(j+1),.013)
        # A/C pillars, dark central mullions, quarter glass and polished belt trim.
        for z,t,rad,kind in [(rear+.10,back_top+.09,.073 if van else .092,'paint'),
                             (front-.10,front_top-.093,.041,'paint'),
                             (-.06,-.13,.054,'rubber'),(-.94 if van else -1.16,-.96 if van else -.81,.023,'rubber')]:
            if z<rear: continue
            rail(kind,(s*low,z,belt-.046),(s*high,t,roof-.063),rad)
        rail('alloy',(s*low,rear+.115,belt-.028),(s*low,front-.10,belt-.028),.014)
        rail('rubber',(s*w*.978,-axle+.42,.239),(s*w*.978,axle-.42,.239),.034)
        rail('alloy',(s*w*.982,-axle+.42,.30),(s*w*.982,axle-.42,.30),.011)
        for door in {"bus":[],"delivery":[.83]}.get(name,[-.81,.70]):
            box('alloy',s*.997*w,door-.11,belt-.123,.028,.18,.028,.01)
        for gap in {"bus":[],"delivery":[.446]}.get(name,[-.08,.82,-.84]):
            rail('rubber',(s*1.001*w,gap,.60),(s*.989*w,gap,belt-.078),.0065)
            rail('rubber',(s*.98*w,gap,.292),(s*1.001*w,gap,.60),.006)
        mirror_z={"bus":2.82,"delivery":1.89,"hatch":.65}.get(name,.99 if van else .85)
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
    if name == 'bus':
        # Flat-face community shuttle: split boarding door, roof AC and destination box.
        for s in (-1,1):
            for z in (-2.24,-1.41,-.58,.25,1.08,1.91):
                rail('rubber',(s*low,z,belt-.05),(s*high,z,roof-.06),.049)
            for y in (1.91,2.454):
                box('rubber',s*(high+.015),0,y,.061,5.93,.06)
            box('glass',s*w,0,.913,.026,5.89,.111)
            box('light',s*w,0,.837,.017,5.696,.025)
            for z in (-2.71,-.96,.96,2.71):
                box('plate',s*w,z,.61,.025,.125,.045)
        # Left-hand boarding in the vehicle frame (view facing +Z in Three).
        for z in (.006,.49):
            box('rubber',w+.014,z,1.305,.05,.483,2.182)
            box('glass',w+.046,z,1.361,.025,.413,1.958)
            box('alloy',w+.071,z,.98,.026,.375,.039)
        box('alloy',0,-.62,roof+.089,1.473,2.38,.194,.17)
        for z in (-1.16,-.12):
            box('rubber',0,z,roof+.19,1.14,.693,.022,.1)
            for j in range(8):
                box('alloy',0,z-.296+.085*j,roof+.21,1.08,.042,.023)
        for d in (-1,1):
            box('rubber',0,d*3.061,2.464,1.609,.133,.318,.032)
            for j in range(9):
                box('light',-.553+j*.14,d*3.135,2.461,.083,.021,.095 if j%3 else .151)
            box('alloy',0,d*3.139,.46,1.739,.027,.042)
        box('rubber',0,3.083,1.759,.042,.036,1.16)
        for s in (-1,1):
            rail('rubber',(s*.712,3.087,1.101),(s*.104,3.087,1.293),.017)
    elif name == 'delivery':
        # Refrigerated cargo body; ribbed panels, rear doors, locking bars & step.
        box('plate',0,-.971,1.799,1.91,2.749,1.643,.058)
        box('alloy',0,-.971,2.634,1.949,2.785,.086,.069)
        box('plate',0,.699,2.271,1.418,.59,.434,.088)
        for j in range(5):
            box('rubber',0,1.001,2.157+.054*j,1.148,.017,.025)
        for s in (-1,1):
            for j in range(9):
                box('alloy',s*.958,-.957,1.078+j*.172,.018,2.653,.017)
            box('paint',s*.973,-.957,1.813,.019,2.671,.253)
            box('alloy',s*.449,-2.384,1.801,.873,.035,1.512,.01)
            box('plate',s*.449,-2.417,1.801,.831,.033,1.449,.01)
            box('rubber',s*.214,-2.45,1.814,.041,.031,1.372)
            for y in (1.29,1.82,2.35):
                box('alloy',s*.81,-2.458,y,.191,.042,.069)
            box('alloy',s*.316,-2.477,1.448,.273,.031,.038)
        box('rubber',0,-2.434,.227,1.358,.163,.067,.039)
    elif name in ('hatch','wagon'):
        # Overhanging spoiler, hatch wash/wipe and wraparound rear pillars.
        box('paint',0,back_top-.066,roof-.029,high*1.91,.209,.061,.069)
        box('brake',0,back_top-.169,roof-.038,.409,.011,.027)
        rail('rubber',(-.29,rear-.023,belt+.016),(.19,rear+.051,belt+.126),.016)
        for s in (-1,1):
            rail('paint',(s*low*.885,rear,belt-.033),(s*high*.872,back_top,roof-.065),.059)
            rail('brake',(s*.69,-L+.065,belt-.129),(s*.671,rear+.027,belt+.16),.029)
            if name=='wagon':
                rail('rubber',(s*.581,-1.658,roof+.053),(s*.581,.348,roof+.053),.032)
                for z in (-1.58,.271):
                    box('alloy',s*.581,z,roof+.017,.061,.157,.111,.018)
    elif van:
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
    # Build a single +X-facing tire and alloy rim around a shared hub. All four
    # transforms reference these two meshes, preserving editable local wheel pivots.
    body_pieces=pieces
    pieces={}
    wheel(1,0,.087,r)
    for kind,(verts,faces) in pieces.items():
        body_pieces['wheel'+kind]=([(x,y,z-r+.65) for x,y,z in verts],faces)
    pieces=body_pieces
    for part,(verts,faces) in pieces.items():
        key=name+'_'+part
        data=bpy.data.meshes.new(key)
        data.from_pydata(verts,[],faces)
        bm=bmesh.new(); bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        bm.to_mesh(data); bm.free()
        data.update()
        data.materials.append(materials[part.removeprefix('wheel')])
        if part.startswith('wheel'):
            for corner,side,forward in [('FL',1,1),('FR',-1,1),('RL',1,-1),('RR',-1,-1)]:
                obj=bpy.data.objects.new(key+'_'+corner,data)
                obj.location=(side*(w-.087),-forward*axle,r-.65)
                obj.rotation_euler.z=pi if side<0 else 0
                bpy.context.collection.objects.link(obj)
        else:
            obj=bpy.data.objects.new(key,data)
            bpy.context.collection.objects.link(obj)

target = Path('traffic-raw.glb').resolve()
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,
                          export_texcoords=False,export_tangents=False,export_cameras=False,export_lights=False)
print('Traffic fleet:',target,target.stat().st_size)
