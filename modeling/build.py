"""Blender 5.3.1 -b --factory-startup --python-exit-code 1 -P modeling/build.py
Optional arguments after -- : helmet / booth, draft, check, skip-render.
Dimensions in mm, X wearer's left, Y up, Z front. Blender coordinates in metres.
"""
import bpy, bmesh, sys, struct, json
from math import sin, cos, pi, sqrt, exp, radians
from pathlib import Path
from collections import defaultdict
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import numpy as np

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
here=Path(__file__).resolve().parent
models=here.parent/'web'/'models'
preview=here/'preview'
preview.mkdir(exist_ok=True)
models.mkdir(parents=True,exist_ok=True)
names={'helmet':'shell visor lens face_pad nose_guard ear_L ear_R shield sensor_L sensor_R latch cable seal head'.split(),
       'booth':'base hood chin_rest screen'.split()}
geo=defaultdict(lambda:([],[]))
mats={}
def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.scene.unit_settings.system='METRIC'
    geo.clear()
    mats.clear()

def finish(name,color,rough=.5,metal=0):
    mat=bpy.data.materials.new(name)
    if not mat.use_nodes: mat.use_nodes=True
    c=tuple(((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(color))+(1,)
    mat.diffuse_color=c
    shader=mat.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',c),('Metallic',metal),('Roughness',rough)]:
        shader.inputs[k].default_value=v
    mats[name]=mat
    return name

def palette():
    global white,milk,pearl,graphite,soft,edge,deep,cu,satin,skin,shade,lip,glass,chrome
    white=finish('Porcelain','F4F5F2',.38)
    milk=finish('Salt','DDE1DF',.44)
    pearl=finish('Tin','9BA5A6',.36,.48)
    graphite=finish('Basalt','373F46',.46,.1)
    soft=finish('Foam','4C5358',.87)
    edge=finish('Rubber','252C32',.64)
    deep=finish('Recess','101820',.62)
    cu=finish('Copper','C47B51',.37,.7)
    satin=finish('Brushed copper','E4A378',.32,.58)
    skin=finish('Warm clay','D4BFB0',.78)
    shade=finish('Clay shadow','73594E',.84)
    lip=finish('Clay lip','C3A595',.78)
    glass=finish('Optical smoke','243849',.14,.42)
    chrome=finish('Titanium','B9C6CA',.26,.8)
def bl(p): return Vector((p[0],-p[2],p[1]))*.001
def mm(p): return Vector((p.x,p.z,-p.y))*1000
def seq(a,b,n): return [a+(b-a)*i/n for i in range(n)]
def angles(n): return seq(0,2*pi,n)
def clamp(x): return max(0,min(1,x))
def smooth(x):
    t=clamp(x)
    return t*t*(3-2*t)
def spline(rows,x):
    i=0
    while i<len(rows)-2 and x>rows[i+1][0]: i+=1
    a,b=rows[i],rows[i+1]
    p,q=rows[max(i-1,0)],rows[min(i+2,len(rows)-1)]
    h=b[0]-a[0]
    t=clamp((x-a[0])/h)
    return [(1-smooth(t))*a[k]+smooth(t)*b[k]+h*t*(1-t)*(
        (1-t)*(b[k]-p[k])/(b[0]-p[0])-t*(q[k]-a[k])/(q[0]-a[0]))
        for k in range(1,len(a))]
def loft(part,m,rings,closed=False,caps=True,wrap=True):
    verts,faces=geo[part]
    n=len(rings[0])
    starts=[]
    for ring in rings:
        assert len(ring)==n
        starts.append(len(verts))
        verts.extend(map(bl,ring))
    for j in range(len(starts) if closed else len(starts)-1):
        a,b=starts[j],starts[(j+1)%len(starts)]
        mat=m if isinstance(m,str) else m[j]
        for i in range(n if wrap else n-1):
            k=(i+1)%n
            faces.append(((a+i,a+k,b+k,b+i),mat))
    if caps and not closed:
        for j in [0,-1]:
            ids=tuple(range(starts[j],starts[j]+n))
            faces.append((ids if j else ids[::-1],m if isinstance(m,str) else m[j]))
def oval(w,h,n=48): return [(w*cos(a),h*sin(a)) for a in angles(n)]
def rounded(w,h,r,n=6,steps=(1,1)):
    r=min(r,w-.001,h-.001)
    path=[]
    for j,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for a in seq(j*pi/2,(j+1)*pi/2,n):
            path.append((sx*(w-r)+r*cos(a),sy*(h-r)+r*sin(a)))
        if j%2==0: path.extend((x,sy*h) for x in seq(sx*(w-r),-sx*(w-r),steps[0]))
        else: path.extend((sx*w,y) for y in seq(sy*(h-r),-sy*(h-r),steps[1]))
    return path
def rim(d,b,n=3):
    b=min(b,d*.999)
    if not b: return [(-d,0),(d,0)]
    return [(-d+b-b*cos(t),b-b*sin(t)) for t in seq(0,pi/2,n)+[pi/2]]+[
        (d-b+b*sin(t),b-b*cos(t)) for t in seq(0,pi/2,n)+[pi/2]]
def block(part,m,c,size,r,b,axis=2,warp=None,res=6):
    i,j,k=[(2,1,0),(0,2,1),(0,1,2)][axis]
    def pos(u,v,t):
        p=list(c)
        p[i]+=u; p[j]+=v; p[k]+=t
        return warp(*p) if warp else p
    loft(part,m,[[pos(u,v,t) for u,v in rounded(size[i]/2-a,size[j]/2-a,max(.02,r-a),res)]
                 for t,a in rim(size[k]/2,b)])
def disc(part,m,fn,w,h,d,b,n=40):
    loft(part,m,[[fn(u,v,t) for u,v in oval(w-a,h-a,n)] for t,a in rim(d/2,b)])
def tube(part,m,path,r,n=10,closed=False):
    pts=[Vector(p) for p in path]
    rings=[]
    for i,p in enumerate(pts):
        front=pts[(i+1)%len(pts)] if closed or i+1<len(pts) else p
        prev=pts[i-1] if closed or i else p
        axis=(front-prev).normalized()
        if not i: side=axis.orthogonal().normalized()
        up=axis.cross(side).normalized()
        side=up.cross(axis).normalized()
        rad=r if isinstance(r,(float,int)) else r[i]
        rings.append([p+side*u+up*v for u,v in oval(rad,rad,n)])
    loft(part,m,rings,closed)
def curve(points,steps=6):
    data=[(i,*p) for i,p in enumerate(points)]
    return [spline(data,t) for t in seq(0,len(points)-1,(len(points)-1)*steps)]+[points[-1]]
def ball(part,m,c,r,n=24,bands=12):
    loft(part,m,[[(c[0]+u*r[0],c[1]+sin(b)*r[1],c[2]+v*r[2]) for u,v in oval(cos(b),cos(b),n)]
                 for b in seq(-1.554,1.554,bands)+[1.554]])
def build_meshes():
    for name,(verts,faces) in geo.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],[f for f,m in faces])
        ids=list(dict.fromkeys(m for f,m in faces))
        for mat in ids: mesh.materials.append(mats[mat])
        mesh.polygons.foreach_set('material_index',[ids.index(m) for f,m in faces])
        mesh.update()
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        for f in bm.faces: f.smooth=True
        for e in bm.edges: e.smooth=e.is_manifold and e.calc_face_angle()<radians(38)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        center=sum((Vector(v) for v in ob.bound_box),Vector())/8
        mesh.transform(Matrix.Translation(-center))
        ob.location=center
    bpy.context.view_layer.update()

# Mannequin cross sections: elevation, half breadth, face, occiput.
skull=[(-109,4,74,67),(-106,19,84,48),(-98,34,89,19),(-85,48,88,-20),
       (-70,56,90,-52),(-50,63,91,-70),(-30,69,90,-85),(-12,73,88,-91),
       (5,74,86,-94),(21,75,90,-94),(46,73,84,-90),(69,66,71,-80),
       (86,54,54,-64),(99,36,34,-44),(106,17,13,-23),(108,.6,-4,-5)]
def gauss(x,w): return exp(-(x/w)**2)
def mouth(x): return -64+1.7*(x/24)**2-.7*cos(x*.39)*gauss(x,10)
def relief(x,y):
    u=abs(x)
    z=3*gauss(u-40,18)*gauss(y+20,15)-6*gauss(u-30,20)*gauss(y-4,11)
    z+=4*gauss(u-26,23)*gauss(y-17,7)
    z+=15*gauss(x,10)*gauss(y+10,25)+19*gauss(x,11)*gauss(y+31,9)
    z+=11*gauss(u-11,6)*gauss(y+35,6)+5*gauss(x,4)*gauss(y+39,5)
    z-=3*gauss(u-8,3.7)*gauss(y+38,2.8)
    z+=1.6*gauss(u-4,2.6)*gauss(y+50,6)
    d=y-mouth(x)
    z+=(3.6*gauss(d-2.6,3.3)+4.2*gauss(d+3,3.8)-1.1*gauss(d,1))*gauss(x,18)
    return z-2*gauss(x,21)*gauss(y+76,4)+3.5*gauss(x,20)*gauss(y+91,10)
def face(x,y):
    w,f,b=spline(skull,y)
    return (f+b)/2+(f-b)/2*sqrt(max(0,1-(x/w)**2))+relief(x,y)
def mannequin():
    part='head'
    aa=seq(-pi,-.38,32)+seq(-.38,.38,42)+seq(.38,pi,32)
    rings=[]
    for y in seq(-109,-78,10)+seq(-78,-24,45)+seq(-24,30,16)+seq(30,104,14)+[104,106,107,108]:
        w,f,b=spline(skull,y)
        rings.append([(w*sin(a),y,(f+b)/2+(f-b)/2*cos(a)+
                      (relief(w*sin(a),y) if cos(a)>.1 else 0)) for a in aa])
    loft(part,skin,rings)
    loft(part,skin,[[(x,y,z+c) for x,z in oval(w,h,56)] for y,w,h,c in
        [(-173,51,54,-12),(-172,53,56,-12),(-170,54,57,-12),(-156,49,53,-12),
         (-130,45,50,-10),(-110,44,50,-9),(-90,45,53,-8),(-73,47,56,-6),(-43,47,58,-4)]])
    for s in [-1,1]:
        ball(part,skin,(72*s,-14,-7),(10.7,28,15))
        ball(part,lip,(80*s,-12,-5),(3.2,16,8))
        tube(part,skin,[(82*s,-12+21*cos(t),-7+10*sin(t)) for t in angles(32)],1.8,8,True)
        # Inset nostril contours on the rising surface of each ala.
        ball(part,shade,(s*8.6,-38.6,face(8.6,-38.6)+.05),(3.85,2.23,2.4))
        path=[]
        for x in seq(13,49,23)+[49]:
            y=1.5+2.8*((x-30)/18)**2
            path.append((s*x,y,face(x,y),))
        tube(part,shade,path,[.12+.53*sin(pi*i/23) for i in range(24)],6)
    path=[]
    for x in seq(-23,23,42)+[23]:
        y=mouth(x)
        path.append((x,y,face(x,y)+.52))
    tube(part,shade,path,[.27+.46*sin(pi*i/42) for i in range(43)],8)

# The public shell identifier now holds only the headphone band.
def headband():
    def strap(m,start,end,depth,thick,width,r):
        rings=[]
        for a in seq(start,end,54)+[end]:
            w=width*(1-.22*sin(a)**2)
            rings.append([((94+depth+v+2.5*sin(2*a)**2)*sin(a),(115+depth+v+1.5*sin(2*a)**2)*cos(a),u-11)
                          for u,v in rounded(w,thick,r,6)])
        loft('shell',m,rings)
    strap(white,-1.11,1.11,2.8,3,19,2.8)
    strap(graphite,-1.115,1.115,-.7,1.4,17,1.3)
    strap(soft,-1.055,1.055,-3,3.2,16.8,3.1)
    for s in [-1,1]:
        # Sliding metal connector and pivot block above the ear pad.
        block('shell',pearl,(s*88.4,46,-11),(5.2,23,18),4,1.9,0,
              lambda x,y,z:(x-s*(y-46)*.33,y,z))
        block('shell',graphite,(s*88.8,33.7,-11),(10.8,12.9,26),5,3,0)
        block('shell',milk,(s*94,33.8,-11),(4,12.6,25),5,1.7,0)
        block('shell',edge,(s*89,40,-11),(9,2,22),3,.7,1)
    # Plain seal spanning the joint between band and slider.
    def label(u,v,d):
        a=-1.11+v/105
        return ((101.9+d)*sin(a),(122.7+d)*cos(a),-11+u)
    for sign in (-1,1):
        def joint(u,v,d):
            x,y,z=label(u,v,d)
            return (sign*x,y,z)
        block('shell',pearl,(0,-2.1,-3.5),(17,6,5.6),1.8,1.2,2,joint)
    block('seal',satin,(0,0,.1),(11,8,.42),1,.16,2,label)
    # A short wired lead plugs into the lower rear of the right cup.
    tube('cable',edge,[(-104,-51.12,-8),(-104,-64,-8)],4.1,20)
    tube('cable',cu,[(-104,-60,-8),(-104,-62,-8)],4.26,20)
    tube('cable',graphite,curve([(-104,-62,-8),(-104,-82,-10),(-102,-107,-20),
          (-94,-130,-34),(-89,-154,-45),(-89,-177,-47)]),2.22,14)
    block('cable',edge,(-89,-182,-47),(10,17,8),3,1.8,1)
    block('cable',chrome,(-89,-194,-47),(7.6,8,3.6),1.65,.48,1)

def back(x): return 114-30*(x/85)**2
def front(x): return 143-41*(x/85)**2
def profile(a):
    # Narrower lower corners, with a bridge relief.
    w,h=86-a,31.8-a
    return [(x*(1+.035*v/h),6.3+v+16*gauss(x,19)*smooth(-v/h))
            for x,v in rounded(w,h,18-.48*a,8,(34,5))]
def visor():
    rings=[]; colors=[]
    # Curved front and back panels with a soft perimeter.
    def layer(a,zfn,m):
        rings.append([(x,y,zfn(x)) for x,y in profile(a)])
        colors.append(m)
    def fill(a,zfn,m,reverse):
        coords=profile(a)
        # Close both curved faces with concentric strips.
        steps=seq(.001,1,15)
        for f in (steps if reverse else reversed(steps)):
            rings.append([(x*f,12+(y-12)*f,zfn(x*f)) for x,y in coords])
            colors.append(m)
    fill(6,back,edge,True)
    for a,z,m in [(6,0,edge),(3,.6,edge),(1,2,graphite),(.1,4,graphite),(0,6,graphite)]:
        layer(a,lambda x:back(x)+z,m)
    for a,z,m in [(0,-11,graphite),(.4,-10,edge),(1.7,-9.6,edge),(1.7,-8.3,pearl),
                  (.45,-8,milk),(.25,-7,white),(.6,-4.7,white),(1.7,-2.7,white),
                  (3.2,-1.2,white),(5,-.35,white),(7,0,white)]:
        layer(a,lambda x:front(x)+z,m)
    fill(7,front,white,False)
    loft('visor',colors,rings)
    for s in [-1,1]:
        block('visor',graphite,(s*81.5,18,60),(12,28,88),13,3,0)
        block('visor',milk,(s*88,19,58),(5,23,84),11,2.15,0)
        if s==1:
            disc('visor',pearl,lambda u,v,t:(90.6+t,19+v,32+u),6,6,1.3,.45,32)
            disc('visor',white,lambda u,v,t:(91.25+t,19+v,32+u),4.8,4.8,1,.4,32)
        else:
            # Magnetic quick release on the right temple.
            block('latch',graphite,(-91.62,19,38),(2.12,14,30),6.8,.91,0)
            block('latch',pearl,(-92.70,19,38),(1.6,12,28),5.8,.68,0)
            block('latch',milk,(-93.58,19,38),(1.9,10,26),4.9,.88,0)
            for i in range(3):
                block('latch',pearl,(-94.52,19,35+i*3),(.5,5,1.2),.58,.22,0)
        # Two removable optical cells with separate magnetic contact rings.
        def optic(u,v,t): return (s*(33+u*.93),6+v*.84,101.5-.184*u+.77*t)
        disc('lens',graphite,optic,22.8,20.7,7.5,1.8,48)
        for radius,z,m,r in [(21,-3.6,pearl,.65),(19.7,-3.8,cu,.47),(21,3.6,chrome,.8)]:
            tube('lens',m,[optic(u,v,z) for u,v in oval(radius,radius-2,48)],r,8,True)
        for e in [-1,1]:
            loft('lens',glass,[[optic(u,v,e*(3.7+2.2*cos(a))) for u,v in oval(19*sin(a),17*sin(a),40)]
                               for a in seq(.03,pi/2,6)+[pi/2]])
    # Cushion follows the forehead and cheeks, with a central nose opening.
    rings=[]
    for a,t in [(6,1),(4,.96),(3,.84),(3,.25),(4,.09),(6,.02),(9,0),
                (12,.04),(13.5,.16),(14,.35),(14,.78),(13,.94),(11,1)]:
        ring=[]
        for x,y in profile(a):
            x*=.89
            y+=4*gauss(x,21)*smooth((6-y)/14) + (1 if y>6 else -1)*max(0,a-9)*.47
            z0=max(50,face(x,y)+2)
            z1=back(x)-.65
            ring.append((x,y,z0+(z1-z0)*t))
        rings.append(ring)
    loft('face_pad',soft,rings,True)
    # Compliant nose wings, open below the bridge.
    rings=[]
    for x in seq(-22,22,36)+[22]:
        f=abs(x)/22
        taper=3.7*smooth((f-.85)/.15)
        hi=-6-14*f**1.55-taper
        lo=-15-14*f**1.2+taper
        rings.append([(x,(hi+lo)/2+v,face(x,(hi+lo)/2+v)+3.6+u) for u,v in oval(2.1,(hi-lo)/2,14)])
    loft('nose_guard',edge,rings)
def earcups():
    for s,k in [(1,'L'),(-1,'R')]:
        part='ear_'+k
        def at(u,v,t): return (s*t,v-12,u-9-.10*v)
        # Pad, pick-up module, copper liner and outer cap, from inside out.
        rings=[]
        for t,w,h in [(89,31,39),(81,31,39),(77,30,38),(75.5,28,36),(75.5,24,33),(77,21,31),(81,19,29),(86,19,28),
                      (89,19,27),(93,20,28),(94,23,31),(94,28,36),(93,30,38)]:
            rings.append([at(u,v,t) for u,v in oval(w,h,52)])
        loft(part,soft,rings,True)
        def disk(name,m,t,w,h,d,b):
            disc(name,m,lambda u,v,z:at(u,v,t+z),w,h,d,b,48)
        disk('sensor_'+k,graphite,95.9,29,37,3,.95)
        disk('sensor_'+k,deep,94.1,17,24,2,.9)
        disk('sensor_'+k,pearl,93.1,11,16,1,.4)
        disk('sensor_'+k,edge,92.4,9.5,14.5,1,.4)
        disk('shield',cu,98.7,30.4,38.4,2,.72)
        for a in [-1,1]:
            for rad in [12,19,26]:
                tube('shield',satin,[at(u,v,98.7+a*.99) for u,v in oval(rad,rad+7,36)],.19,6,True)
        disk(part,edge,101.8,31,39,3.6,1.1)
        disk(part,white,106.4,30.8,38.8,9.4,4.5)
        disk(part,milk,110.9,21,28,1.2,.55)
        disk(part,white,111.4,19.9,26.9,1.5,.7)
        # Temple coupling stops at the end of the visor arm.
        block(part,graphite,(s*82.4,17,6),(10,18,19.7),5,2.8,0)
        block(part,edge,(s*82.4,17,14.1),(11,19,3.55),1.7,1.2,0)


def helmet():
    # The web asset keeps its original file name. No helmet dome or microphone.
    mannequin()
    headband()
    visor()
    earcups()

def export(kind):
    build_meshes()
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.clip_start=.001
            space.region_3d.view_distance=.55 if kind=='helmet' else 1.0
            space.region_3d.view_location=bl((0,0 if kind=='helmet' else 170,0))
            space.region_3d.view_rotation=Vector((.6,1,-.23)).to_track_quat('-Z','Y')
            space.shading.color_type='MATERIAL'
    bpy.ops.wm.save_as_mainfile(filepath=str(here/(kind+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(models/(kind+'.glb')),export_format='GLB',
        export_yup=True, export_animations=False, export_cameras=False,export_lights=False,
        export_materials='EXPORT',export_draco_mesh_compression_enable=False)
def verify(kind):
    clean()
    path=models/(kind+'.glb')
    raw=path.read_bytes()
    doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    roots=[doc['nodes'][i] for i in doc['scenes'][0]['nodes']]
    assert sorted(n['name'] for n in roots)==sorted(names[kind]) and len(doc['nodes'])==len(roots)
    assert all('mesh' in n and 'rotation' not in n and 'scale' not in n for n in roots)
    assert 'animations' not in doc and 'cameras' not in doc
    assert not any(x in str(doc.get('extensionsUsed')) for x in ['draco','meshopt','lights'])
    assert 'uri' not in doc['buffers'][0]
    tris=sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
    print('GLB',kind,len(raw),'bytes',tris,'triangles',flush=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects=sorted(bpy.context.scene.objects,key=lambda o:o.name)
    print('Imported', [o.name for o in objects])
    assert [o.name for o in objects]==sorted(names[kind])
    trees={}
    points={}
    faces={}
    for o in objects:
        assert o.parent is None and o.type=='MESH'
        assert (sum((Vector(v) for v in o.bound_box),Vector())/8).length<.00001
        pts=[mm(o.matrix_world@v.co) for v in o.data.vertices]
        fs=[p.vertices[:] for p in o.data.polygons]
        points[o.name]=pts
        faces[o.name]=fs
        trees[o.name]=BVHTree.FromPolygons(pts,fs,all_triangles=True)
        if 'draft' in args: print(o.name,len(fs))
    xx=[p.x for pts in points.values() for p in pts]
    print('width mm',max(xx)-min(xx))
    issues=[]
    for i,a in enumerate(trees):
        for b in list(trees)[:i]:
            cross=trees[a].overlap(trees[b])
            if not cross: continue
            issues.append((a,b))
            pts=np.array([points[a][k][:] for f,g in cross for k in faces[a][f]])
            print('Overlap',a,b,len(cross),pts.min(axis=0).round(2),pts.max(axis=0).round(2))
    print('Overlapping pairs',len(issues),flush=True)
    if 'draft' not in args:
        assert len(raw)<=10000000 and (kind!='helmet' or tris<=150000)
        assert not issues
def main():
    for kind in names:
        if set(args)&set(names) and kind not in args: continue
        if 'check' not in args:
            clean()
            palette()
            globals()[kind]()
            export(kind)
        verify(kind)
        if 'skip-render' not in args: render(kind)


def render(kind):
    sc=bpy.context.scene
    sc.render.engine='CYCLES'
    sc.cycles.samples=4 if 'draft' in args else 16
    sc.cycles.max_bounces=5
    sc.cycles.use_denoising=True
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    sc.render.resolution_percentage=100
    sc.world=bpy.data.worlds.new('Studio')
    if not sc.world.use_nodes: sc.world.use_nodes=True
    sc.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.64,.69,.78,1)
    sc.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.37
    sc.view_settings.view_transform='AgX'
    sc.view_settings.look='AgX - Medium High Contrast'
    obs={o.name:o for o in sc.objects}
    bpy.ops.object.camera_add()
    cam=sc.camera=bpy.context.object
    cam.data.type='ORTHO'
    cam.data.clip_start=.01
    cam.data.clip_end=12
    lights=[]
    for power,size,color in [(12,.46,(1,.918,.83)),(5,.36,(.82,.92,1)),(14,.29,(.88,.94,1))]:
        bpy.ops.object.light_add(type='AREA')
        l=bpy.context.object
        l.data.shape='DISK'
        l.data.size=size
        l.data.energy=power
        l.data.color=color
        lights.append(l)
    bpy.ops.mesh.primitive_plane_add(size=8)
    bg=bpy.context.object
    bg.data.materials.append(mats[finish('Backdrop','ACB8C0',.9)])
    def shot(name,angle,pitch,aspect=1,zoom=1.14):
        if 'one' in args and name not in args: return
        a,b=radians(angle),radians(pitch)
        normal=bl((sin(a)*cos(b),sin(b),cos(a)*cos(b))).normalized()
        rot=(-normal).to_track_quat('-Z','Y')
        cam.rotation_euler=rot.to_euler()
        bpy.context.view_layer.update()
        pts=np.array([(rot.inverted()@(o.matrix_world@v.co))[:] for o in obs.values() for v in o.data.vertices])
        center=rot@Vector((pts.max(axis=0)+pts.min(axis=0))/2)
        w,h,d=np.ptp(pts,axis=0)
        cam.location=center+normal*2
        cam.data.ortho_scale=max(w,h*aspect)*zoom
        bg.location=center-normal*.51
        bg.rotation_euler=cam.rotation_euler
        for l,pos in zip(lights,[(-.4,.48,.4),(.52,.1,.45),(.2,.39,-.29)]):
            v=rot@Vector(pos)
            l.location=center+v
            l.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler()
        sc.render.resolution_y=600 if 'draft' in args else 1440
        sc.render.resolution_x=round(sc.render.resolution_y*aspect)
        sc.render.filepath=str(preview/(name+'.png'))
        bpy.ops.render.render(write_still=True)
    if kind=='helmet':
        shot('angle45',-45,10)
        shot('front',0,0)
        shot('side',-90,0)
        shot('back',180,0)
        for name,offset in dict(shell=(0,128,-15),seal=(-73,119,-37),latch=(-40,-73,370),
             cable=(-214,-25,16),visor=(0,-13,395),lens=(0,3,255),face_pad=(0,18,165),
             nose_guard=(0,-64,147),ear_L=(275,0,0),ear_R=(-228,0,0),
             shield=(0,0,0),sensor_L=(83,39,0),sensor_R=(-42,0,0)).items():
            obs[name].location+=bl(offset)
        for v in obs['shield'].data.vertices:
            v.co.x+=.145 if v.co.x>0 else -.117
        shot('exploded',-47,25,1.6)
    else:
        shot('booth_angle45',-45,14)
        shot('booth_front',0,0)
        shot('booth_side',-90,0)
        shot('booth_back',180,0)
        for name,offset in dict(hood=(0,148,90),chin_rest=(0,47,320),screen=(-200,108,-212)).items():
            obs[name].location+=bl(offset)
        shot('booth_exploded',-41,17,1.4)


# Desktop viewer. The face end is open and the monitor is recessed.
def booth():
    block('base',edge,(0,4,0),(329,8,344),47,3,1)
    block('base',white,(0,16,0),(344,21,358),51,7,1)
    block('base',milk,(0,26,0),(325,3,339),45,1.4,1)
    # Flush mounting points and a central, telescoping support.
    for s in [-1,1]:
        for t in [-1,1]:
            disc('base',pearl,lambda u,v,d:(136*s+u,27.8+d,144*t+v),7,7,1.6,.6,28)
            disc('base',edge,lambda u,v,d:(136*s+u,28.5+d,144*t+v),3,3,.6,.2,6)
    block('base',graphite,(0,30,-76),(147,10,104),29,4,1)
    block('base',white,(0,92,-76),(137,123,94),26,5,1)
    block('base',pearl,(0,151,-76),(129,7,86),23,2,1)
    block('base',edge,(0,173,-76),(113,42,73),18,4,1)
    block('base',graphite,(0,198,-76),(194,18,121),24,7,1)
    # Hood outer shell, narrow black aperture and a replaceable face cushion.
    def section(z,w,h,r,bridge=0,curve_z=0):
        return [(x,310+y+bridge*gauss(x,24)*smooth(-y/h),z+curve_z*(x/w)**2)
                for x,y in rounded(w,h,r,12,(32,10))]
    profile=[
        (white, -148,137,96,26),(white,-142,144,102,31),(white,-134,146,102.7,33),
        (white,-102,145,102,33),(white,-34,138,94,34),(white,32,123,77,32,2,2),
        (white,85,107,59,29,9,6),(milk,109,101,52,27,14,9),(edge,111,100,51,26,14,10),
        (graphite,113,99,50,25,14,10),(soft,114,96,48,24,15,11),
        (soft,119,97,49,25,15,12),(soft,129,96,48,25,16,15),
        (soft,133,93,46,24,17,16),(soft,135,87,41,22,17,16),
        (soft,134,82,36,20,17,16),(edge,129,78,32,20,17,15),
        (edge,115,78,32,20,16,10),(graphite,110,81,34,18,13,9),
        (graphite,85,88,41,19,8,6),(graphite,32,105,59,20,1,2),
        (edge,-34,120,76,21),(edge,-101,129,86,21),(graphite,-132,130,87,21),
        (milk,-148,130,87,21)]
    loft('hood',[p[0] for p in profile],[section(*p[1:]) for p in profile],True)
    # Recessed opaque display without graphics.
    block('screen',graphite,(0,310,-141),(259,173,18),20,4)
    block('screen',deep,(0,310,-132),(246,160,5),15,2)
    block('screen',glass,(0,310,-129.45),(235,148,1.6),11,.7)
    block('screen',milk,(0,310,-151),(254,168,8),20,3.7)
    # Sliding chin support with soft concave saddle.
    block('chin_rest',edge,(0,32,119),(135,8,78),21,3,1)
    block('chin_rest',white,(0,44,119),(126,21,71),18,5,1)
    for s in [-1,1]:
        def post(m,y,h,r):
            disc('chin_rest',m,lambda u,v,t:(s*37+u,y+t,119+v),r,r,h,1.25,36)
        post(milk,92,84,15)
        post(graphite,133,8,15.4)
        post(cu,135,2.5,15.6)
        post(chrome,160,50,10.5)
        post(edge,184,10,13)
    def saddle(x,y,z): return (x,y+14*(x/68)**2,z-6*(x/68)**2)
    for m,y,w,h,d,b in [(white,184,142,18,70,6),(graphite,194,137,7,66,3),(soft,201,137,16,67,7.9)]:
        rings=[]
        for t,a in rim(h/2,b,5):
            rings.append([saddle(x,y+t,z+119) for x,z in rounded(w/2-a,d/2-a,27-a,8,(24,4))])
        # A gridded crown avoids a chord across the saddle.
        for f in [.9,.73,.55,.36,.17,.01]:
            rings.append([saddle(x*f,y+h/2,z*f+119) for x,z in rounded(w/2-a,d/2-a,27-a,8,(24,4))])
        loft('chin_rest',m,rings)


if __name__=='__main__':
    main()
