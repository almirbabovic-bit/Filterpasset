# Renderar en 3D-bild av ett filter efter måtten i data/filter.json.
# Kräver Python 3.13 och:  pip install bpy
# Kör från repots rot:  python verktyg/rendera.py flexit-s4 0 1400 32 render
#   argument: filternyckel, smuts (0-1), bredd i pixlar, kvalitet, mapp. SOLO=1 före kommandot ger ett enda filter i bild.
import bpy, math, json, sys, random, os
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
argv=sys.argv[1:]; key=argv[0]; smuts=float(argv[1]) if len(argv)>1 else 0; W=int(argv[2]) if len(argv)>2 else 1400; SPP=int(argv[3]) if len(argv)>3 else 96
ut=argv[4] if len(argv)>4 else 'ut'; SOLO=os.environ.get('SOLO')
F=json.load(open('data/filter.json'))[key]
DJUP={'nibe-445':12,'nibe-195':12,'ivt-480':13,'nibe-s735':35,'flexit-s4':31,'flexit-cl':48,'systemair-vtr300':70,'swegon-casa-w':24,'heru-s':265,'heru-nextgen':250}
S=0.01 # 1 enhet = 100 mm
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
random.seed(4)

def nodmat(namn):
    m=bpy.data.materials.new(namn); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); return m,n
def media(namn,bas,smuts=0,fin=60):
    m,n=nodmat(namn); N=n.nodes; L=n.links
    out=N.new('ShaderNodeOutputMaterial'); mix=N.new('ShaderNodeMixShader'); mix.inputs[0].default_value=.28
    d=N.new('ShaderNodeBsdfDiffuse'); t=N.new('ShaderNodeBsdfTranslucent'); d.inputs['Roughness'].default_value=1
    tc=N.new('ShaderNodeTexCoord'); no=N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=fin; no.inputs['Detail'].default_value=8; no.inputs['Roughness'].default_value=.75
    L.new(tc.outputs['Object'],no.inputs['Vector'])
    r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.7
    b=bas; r.color_ramp.elements[0].color=(b[0]*.86,b[1]*.86,b[2]*.86,1); r.color_ramp.elements[1].color=(*b,1)
    L.new(no.outputs['Fac'],r.inputs[0]); col=r.outputs[0]
    if smuts>0:
        n2=N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=1.3; n2.inputs['Detail'].default_value=9; n2.inputs['Roughness'].default_value=.62; L.new(tc.outputs['Object'],n2.inputs['Vector'])
        r2=N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position=.22; r2.color_ramp.elements[1].position=.62
        r2.color_ramp.elements[0].color=(smuts*.72,)*3+(1,); r2.color_ramp.elements[1].color=(smuts,)*3+(1,); L.new(n2.outputs['Fac'],r2.inputs[0])
        mx=N.new('ShaderNodeMixRGB'); L.new(r2.outputs[0],mx.inputs[0]); L.new(col,mx.inputs[1]); mx.inputs[2].default_value=(.075,.068,.06,1); col=mx.outputs[0]
    L.new(col,d.inputs[0]); L.new(col,t.inputs[0])
    bu=N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.35; bu.inputs['Distance'].default_value=.02; L.new(no.outputs['Fac'],bu.inputs['Height']); L.new(bu.outputs[0],d.inputs['Normal'])
    L.new(d.outputs[0],mix.inputs[1]); L.new(t.outputs[0],mix.inputs[2]); L.new(mix.outputs[0],out.inputs[0]); return m
def kartong(namn,c,rough=.75):
    m,n=nodmat(namn); N=n.nodes; L=n.links; out=N.new('ShaderNodeOutputMaterial'); p=N.new('ShaderNodeBsdfPrincipled')
    p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=rough
    tc=N.new('ShaderNodeTexCoord'); no=N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=40; no.inputs['Detail'].default_value=6; L.new(tc.outputs['Object'],no.inputs['Vector'])
    bu=N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.08; bu.inputs['Distance'].default_value=.01; L.new(no.outputs['Fac'],bu.inputs['Height']); L.new(bu.outputs[0],p.inputs['Normal'])
    L.new(p.outputs[0],out.inputs[0]); return m
VIT=media('media',(.93,.935,.93),smuts); RAM=kartong('ram',(.88,.895,.90)); LIM=kartong('lim',(.34,.33,.31) if smuts else (.9,.9,.88),.4); BLA=kartong('tryck',(.02,.075,.12),.6)

def mesh(namn,v,f,mat,smooth=False,uv=None):
    me=bpy.data.meshes.new(namn); me.from_pydata(v,[],f); me.update(); o=bpy.data.objects.new(namn,me); sc.collection.objects.link(o); me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def lada(x0,x1,y0,y1,z0,z1,mat,bev=.012):
    v=[(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
    f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    o=mesh('l',v,f,mat); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    for p in o.data.polygons: p.use_smooth=True
    return o
def grupp(obs,loc=(0,0,0),yaw=0,tilt=0):
    e=bpy.data.objects.new('g',None); sc.collection.objects.link(e)
    for o in obs: o.parent=e
    e.location=loc; e.rotation_euler=(tilt,0,yaw); return e

def panel(w,h,d):
    w,h,d=w*S,h*S,d*S; t=.035; obs=[]
    obs+=[lada(-w/2,-w/2+t,0,d,0,h,RAM),lada(w/2-t,w/2,0,d,0,h,RAM),lada(-w/2+t,w/2-t,0,d,0,t,RAM),lada(-w/2+t,w/2-t,0,d,h-t,h,RAM)]
    # veck: rundad sicksack längs x
    pitch=max(.085,min(.13,d*.24)); inner=w-2*t; n=round(inner/pitch); pitch=inner/n; y0,y1=.035,d-.03; prof=[]
    seg=14
    for i in range(n*seg+1):
        ph=i/seg; tri=abs((ph%1)*2-1); s=tri; s=.5-.5*math.cos(math.pi*s); s=.72*tri+.28*s
        jit=.004*math.sin(i*.9+3*math.sin(i*.07)); prof.append((-w/2+t+ph*pitch+jit*.3,y0+(1-s)*(y1-y0)+jit))
    Z=26; v=[];f=[]
    for k in range(Z+1):
        z=t+(h-2*t)*k/Z
        for (x,y) in prof: v.append((x+.003*math.sin(k*.8+x*9),y,z))
    m=len(prof)
    for k in range(Z):
        for i in range(m-1): f.append((k*m+i,k*m+i+1,(k+1)*m+i+1,(k+1)*m+i))
    obs.append(mesh('veck',v,f,VIT,True))
    # limsträngar håller isär vecken
    ns=max(3,round(h/.42)); 
    for k in range(ns):
        z=t+(h-2*t)*(k+.5)/ns
        cu=bpy.data.curves.new('lim','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0075; sp=cu.splines.new('POLY'); pts=[p for j,p in enumerate(prof) if j%2==0]; sp.points.add(len(pts)-1)
        for a,(x,y) in zip(sp.points,pts): a.co=(x,min(y,y0+.10)-.006,z,1)
        o=bpy.data.objects.new('lim',cu); cu.materials.append(LIM); sc.collection.objects.link(o); obs.append(o)
    # luftriktningspil tryckt på ovansidan
    if d>.2:
        a=min(.16,d*.5); z=h+.0015; xc=w/2-.5
        obs.append(mesh('pil',[(xc-.05*a/.16,d*.2,z),(xc+.05*a/.16,d*.2,z),(xc+.05*a/.16,d*.5,z),(xc-.05*a/.16,d*.5,z),(xc-.12*a/.16,d*.5,z),(xc+.12*a/.16,d*.5,z),(xc,d*.8,z)],[(0,1,2,3),(4,5,6)],BLA))
    return obs
def duk(w,h,d,klipp=0,seed=0):
    rnd=random.Random(seed); w,h,d=w*S,h*S,d*S; nx,nz=150,int(150*h/w); c=klipp*S; obs=[]
    def ins(x,z):
        dx=w/2-abs(x); dz=min(z,h-z); return not(c and dx+dz<c)
    def brus(x,z,s): return .010*math.sin(x*7+s)*math.sin(z*6+s*2)+.006*math.sin(x*23+s)*math.cos(z*19+s)+rnd.uniform(-.0035,.0035)
    def kant(x,z):
        e=min(w/2-abs(x),z,h-z); 
        if c: e=min(e,(w/2-abs(x)+min(z,h-z)-c)/1.414)
        e=max(e,0); r=d*.5; return 1 if e>=r else math.sqrt(max(0,1-(1-e/r)**2))
    v=[];idx={};f=[]
    for sida in(0,1):
        for k in range(nz+1):
            for i in range(nx+1):
                x=-w/2+w*i/nx; z=h*k/nz
                if c:
                    dx=w/2-abs(x); dz=min(z,h-z); q=c-(dx+dz)
                    if q>0: x-=math.copysign(q/2,x); z+=(q/2 if z<h/2 else -q/2)
                th=d/2*kant(x,z); bend=.05*math.sin(z/h*math.pi)*(1 if klipp else .6)
                y=d/2+(-1 if sida==0 else 1)*(th+brus(x,z,sida+seed)*kant(x,z))+bend
                idx[(sida,k,i)]=len(v); v.append((x,y,z))
        for k in range(nz):
            for i in range(nx):
                a=[idx[(sida,k,i)],idx[(sida,k,i+1)],idx[(sida,k+1,i+1)],idx[(sida,k+1,i)]]; f.append(a if sida==0 else a[::-1])
    obs.append(mesh('duk',v,f,VIT,True))
    cu=bpy.data.curves.new('fiber','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0011; cu.bevel_resolution=0
    for _ in range(9000):
        x=rnd.uniform(-w/2,w/2); z=rnd.uniform(0,h)
        if rnd.random()<.06:
            if rnd.random()<.5: x=rnd.choice((-w/2,w/2))
            else: z=rnd.choice((0,h))
        if not ins(x,z): continue
        side=-1 if rnd.random()<.8 else 1; ang=rnd.uniform(0,6.283); ln=rnd.uniform(.03,.11); sp=cu.splines.new('POLY'); sp.points.add(4); bend=.05*math.sin(z/h*math.pi)*(1 if klipp else .6)
        y=d/2+side*d/2*kant(x,z)+bend; cv=rnd.uniform(-1.6,1.6)
        for j,p in enumerate(sp.points):
            u=j/4-.5; a=ang+cv*u; p.co=(x+math.cos(a)*ln*u,y+side*(.012*(1-4*u*u)+rnd.uniform(-.002,.004)),z+math.sin(a)*ln*u,1)
    o=bpy.data.objects.new('fiber',cu); cu.materials.append(VIT); sc.collection.objects.link(o); obs.append(o); return obs
def pase(w,h,d,k):
    w,h,d=w*S,h*S,d*S; t=.12; fd=.2; obs=[]
    obs+=[lada(-w/2,-w/2+t,0,fd,0,h,RAM),lada(w/2-t,w/2,0,fd,0,h,RAM),lada(-w/2+t,w/2-t,0,fd,0,t,RAM),lada(-w/2+t,w/2-t,0,fd,h-t,h,RAM)]
    pw=(w-2*t)/k
    for i in range(1,k): obs.append(lada(-w/2+t+i*pw-.03,-w/2+t+i*pw+.03,.0,fd*.6,t,h-t,RAM))
    nu,nv=70,60
    for i in range(k):
        xc=-w/2+t+(i+.5)*pw; v=[];f=[]
        for s in(-1,1):
            for a in range(nu+1):
                u=a/nu; y=.03+(d-.03)*u
                for b in range(nv+1):
                    q=b/nv; z=t*.9+(h-1.8*t)*q
                    prof=(1-u)**.75; kz=max((max(0,1-(2*q-1)**6))**.5,.22*(1-u))
                    sting=sum(math.exp(-((q-c)/.02)**2) for c in(.25,.5,.75))
                    sm=min(1,u/.22); sm=sm*sm*(3-2*sm); th=pw*.5*prof*(1-sm+sm*kz)*(1-.24*sting*min(1,u*5))+.006
                    skr=.012*math.sin(u*31+q*9+i)*kz*u+.008*math.sin(q*47+u*13)*u
                    v.append((xc+s*(th+skr),y+.02*math.sin(q*14+i)*u,z-.05*u*u*(1 if q<.5 else 1)))
        off=(nu+1)*(nv+1)
        for s in(0,1):
            for a in range(nu):
                for b in range(nv):
                    p=s*off+a*(nv+1)+b; g=[p,p+1,p+nv+2,p+nv+1]; f.append(g if s else g[::-1])
        for a in range(nu):
            for b in(0,nv):
                p=a*(nv+1)+b; f.append([p,p+nv+1,off+p+nv+1,off+p])
        for b in range(nv):
            p=nu*(nv+1)+b; f.append([p,p+1,off+p+1,off+p])
        obs.append(mesh('ficka',v,f,VIT,True))
    return obs

typ=F['typ']; w,h=F['bredd'],F['hojd']; d=DJUP[key]
azim,elev=-32,17
if typ in('duk','matta'):
    n=1 if SOLO else 4; kl=26 if F.get('klippaHorn') else 0
    for i in range(n): grupp(duk(w,h,d,kl,i),(i*.36,i*.95,0),0,math.radians(-9))
    bx=(w,h,d); tilt=math.radians(-9)
elif typ=='pase':
    grupp(pase(w,h,d,F['fickor']),(0,0,0),math.radians(0)); azim,elev=-38,24
    bx=(w,h,d); tilt=0
    g=grupp(pase(w,h,d,F['fickor']),(w*S*1.02,d*S*.62,0),0)
else:
    grupp(panel(w,h,d)); bx=(w,h,d); tilt=0
    if key!='nibe-s735' and not SOLO: 
        if key=='swegon-casa-w': grupp(duk(355,215,14,0,3),(.95,1.15,0),0,math.radians(-3))
        else: grupp(panel(w,h,d),(w*S*.27,1.05+d*S,0))
    elif not SOLO:
        for i in(1,2,3): grupp(panel(w,h,d),(i*.42,i*.78,0))
# skuggfångare
g=mesh('golv',[(-60,-60,-.004),(60,-60,-.004),(60,60,-.004),(-60,60,-.004)],[(0,1,2,3)],kartong('g',(.8,.86,.9))); g.is_shadow_catcher=True
bpy.context.view_layer.update()
# kamera: långt objektiv, rama in allt
cam=bpy.data.cameras.new('c'); cam.lens=110; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
H=int(W*.8); sc.render.resolution_x=W; sc.render.resolution_y=H
pts=[]
for o in list(sc.objects):
    if o.type in('MESH','CURVE') and o.name!='golv':
        for c in o.bound_box: pts.append(o.matrix_world@Vector(c))
mid=sum(pts,Vector())/len(pts); lo=Vector(map(min,zip(*pts))); hi=Vector(map(max,zip(*pts))); mid=(lo+hi)/2
a,e=math.radians(azim),math.radians(elev); dirv=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
dist=20
def satt(): co.location=mid+dirv*dist; co.rotation_euler=(-dirv).to_track_quat('-Z','Y').to_euler(); bpy.context.view_layer.update()
for _ in range(30):
    satt(); uv=[world_to_camera_view(sc,co,p) for p in pts]; x0,x1=min(p.x for p in uv),max(p.x for p in uv); y0,y1=min(p.y for p in uv),max(p.y for p in uv)
    dist*=max((x1-x0)/.80,(y1-y0)/.72); rt=co.matrix_world.to_3x3()
    vh=2*dist*math.tan(cam.angle/2); mid+=rt@Vector((((x0+x1)/2-.5)*vh,((y0+y1)/2-.5)*vh*.8,0))
satt()
# måttpunkter för det främre filtret
fram=[o for o in sc.objects if o.type=='EMPTY'][0].matrix_world; B=[bx[0]*S/2,bx[1]*S,bx[2]*S]
P={'vn':(-B[0],0,0),'hn':(B[0],0,0),'vu':(-B[0],0,B[1]),'hu':(B[0],0,B[1]),'vb':(-B[0],B[2],0),'vub':(-B[0],B[2],B[1]),'hub':(B[0],B[2],B[1]),'hb':(B[0],B[2],0)}
pr={k:(lambda q:[round(q.x,4),round(1-q.y,4)])(world_to_camera_view(sc,co,fram@Vector(p))) for k,p in P.items()}
os.makedirs(ut,exist_ok=True); json.dump({'punkter':pr,'djup':d},open(f"{ut}/{key}{'-solo' if SOLO else ''}.json",'w'))
# ljus
def yta(loc,mal,storl,eff,farg=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=storl; l.energy=eff; l.color=farg; o=bpy.data.objects.new('a',l); o.location=mid+Vector(loc); o.rotation_euler=(-(Vector(loc)-Vector(mal))).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
yta((-9,-5,9),(0,0,0),5,1150,(1,.975,.94)); yta((9,3,5),(0,0,0),6,420,(.86,.94,1)); yta((0,10,7),(0,0,0),7,350)
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.80,.89,.96,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.42
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.03; cy.use_denoising=True; cy.max_bounces=7; cy.diffuse_bounces=5
sc.render.film_transparent=True; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.72
sc.render.filepath=os.path.abspath(f"{ut}/{key}{'-solo' if SOLO else ''}{'-smuts' if smuts else ''}.png"); bpy.ops.render.render(write_still=True)
