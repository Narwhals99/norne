"""Offline Strider cranium. Coordinates are millimetres in Norne's FACE_FRAME.
Run with Blender in background mode. Rebuilds only the Strider head asset.
"""
from pathlib import Path
import base64,json,sys
from math import pi
import numpy as np
import bpy,bmesh
from mathutils import Vector
from numpy import sqrt, sin, cos, maximum as mx, minimum as mn, exp, abs
def g(x):
    return exp(-x*x)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def join(a,b,k):
    return mn(a,b)-(.25/k)*mx(k-abs(a-b),0)**2
def carve(a,b,k):
    return -join(-a,b,k)
def field(x,y,z):
    # Smooth distances to the cranium, retracted jaw and flexing neck.
    x=abs(x)
    def bulb(p,r,slope=0):
        a,b,c=p;i,j,k=r
        X=(x-a)/i;Z=(z-c)/k;Y=(y-b+slope*(z-c))/j
        return (sqrt(X*X+Y*Y+Z*Z)-1)*min(r)
    def lance(A,B,scale=(1.,1.,1.)):
        a,b,c,r=A;i,j,k,s=B
        u,v,w=scale
        X=(x-a)/u;Y=(y-b)/v;Z=(z-c)/w
        i=(i-a)/u;j=(j-b)/v;k=(k-c)/w
        t=np.clip((X*i+Y*j+Z*k)/(i*i+j*j+k*k),0,1)
        return sqrt((X-i*t)**2+(Y-j*t)**2+(Z-k*t)**2)-r+(r-s)*t
    def arc(P,k=4,scale=(1.,1.,1.)):
        d=lance(P[0],P[1],scale)
        for i in range(2,len(P)):
            d=join(d,lance(P[i-1],P[i],scale),k)
        return d
    neck=arc([(0,-141,-144,49),(0,-74,-136,55),(0,-27,-118,53),(0,8,-91,63)],9,(.95,1,1.05))
    skull=bulb((0,44,-105),(78,71,99),.065)
    skull=join(skull,bulb((0,18,-54),(63,49,69),.23),10)
    d=join(skull,neck,18)
    # Cocked-back crown, swept temporal shields and serrated edges. All of
    # these features are unions in the field before the skull is surfaced.
    d=join(d,arc([(12,88,-43,13),(37,96,-91,16),(42,94,-138,11),(45,109,-200,.75)],6,(1.37,.78,1)),9)
    d=join(d,arc([(0,82,-27,12),(0,105,-92,15),(0,110,-137,8),(0,127,-184,.45)],6,(.65,1,1)),8)
    for j in range(3):
        d=join(d,arc([(57,69-27*j,-65,14),(72,72-j*33,-105,14),(73,77-j*39,-148,10),(65,83-j*44,-180,6),(63+j*6,96-j*54,-219-j*8,.3)],4,(.95,1.42,1)),6)
    d=join(d,arc([(42,11,-111,17),(51,-25,-130,15),(60,-57,-154,10),(65,-88,-180,1)],5,(.96,1.0,1.75)),6)
    # Orbital horns, inward-facing brow and a raised upper edge of the malar plate.
    d=join(d,arc([(14,52,-4,13),(34,66,-20,15),(51,75,-40,16),(69,78,-69,13),(92,86,-113,.5)],5,(1.23,.84,1.25)),7)
    d=join(d,arc([(25,18,1,11),(41,32,-18,13),(59,35,-42,12),(74,37,-83,9),(91,46,-123,.5)],5,(1,.88,1)),5)
    d=join(d,lance((46,29,-47,17),(55,0,-23,11)),4)
    d=join(d,lance((32,9,-18,19),(32,-14,5,10)),4)
    # Narrow central clypeus ends in a downward hook. Keep the nostril pits
    # separate from the recessed orbital sockets.
    d=join(d,arc([(0,78,-39,15),(0,55,-1,18),(0,25,16,17),(0,-6,24,12),(0,-24,22,6)],8,(1.18,1,1)),6)
    d=join(d,arc([(14,55,0,11),(24,43,4,10),(23,23,13,10),(18,-7,22,7)],4),5)
    d=join(d,lance((22,88,-46,15),(29,119,-39,6)),5)
    d=join(d,bulb((24,103,-43),(12,9,12)),3)
    d=join(d,lance((52,91,-85,8),(64,118,-108,.4)),3)
    d=join(d,lance((13,20,-100,18),(35,-30,-79,12)),5)
    # Rings follow the throat as it leans forward.
    ring=(y-20*(x/54)**1.6+7*sin(z*.024))/18
    r=ring-np.floor(ring)
    throat=smooth(-24,-56,y)*smooth(-140,-95,y)
    d+=throat*(2.8*g((r-.23)*6)-1.65*g((r-.51)*5)+.78*cos(.35*x+.055*y))
    # Eye sockets and sinuses are hollowed out after the ridges are fused.
    # Swept eyelids carry through the hollow between the temple and rostrum.
    d=join(d,arc([(28,50,-7,7),(42,59,-15,10),(58,66,-32,12),(71,67,-57,11)],6,(1.17,.86,1)),6)
    d=join(d,arc([(34,39,-12,8),(48,39,-21,9),(62,41,-37,10),(72,49,-66,9)],5,(1,.78,1)),6)
    d=carve(d,bulb((57,51,-27),(19,9,18),.34),2.8)
    d=carve(d,bulb((25,38,12),(4,6,8),.68),1.75)
    d=carve(d,bulb((23,24,20),(3,4,6),.4),1.5)
    d=carve(d,bulb((57,-5,-15),(9,8,9),.3),2)
    return d

# Dual grid surface nets. Each crossing cell becomes a point at the mean of
# all zero crossings along its edges. Winding follows the sign of the field.
def mesh():
    step=1.95
    origin=np.array([-103.35,-206.7,-251.55])
    nx,ny,nz=107,180,158
    x,y,z=[np.arange(n,dtype=np.float32)*step+np.float32(o) for n,o in zip((nx,ny,nz),origin)]
    D=np.empty((nx,ny,nz),dtype=np.float32)
    for i in range(0,nx,9):
        D[i:i+9]=field(x[i:i+9,None,None],y[None,:,None],z[None,None,:])
    inside=D<0
    vertex=np.zeros((nx,ny,nz,4),np.float32)
    faces=[]
    for a in range(3):
        diff=np.diff(inside,axis=a)
        ix=np.stack(np.where(diff),axis=1)
        ix=ix[(ix.min(axis=1)>0)&(ix[:,0]<nx-1)&(ix[:,1]<ny-1)&(ix[:,2]<nz-1)]
        e=np.eye(3,dtype=int)
        k=tuple(ix.T);v0=D[k];v1=D[tuple((ix+e[a]).T)]
        hit=ix+e[a]*(v0/(v0-v1))[:,None]
        u=e[(a+1)%3];v=e[(a+2)%3]
        ids=[]
        for off in [u+v,v,0,u]:
            j=tuple((ix-off).T)
            vertex[j]+=np.column_stack((hit,np.ones(len(ix))))
            ids.append(np.ravel_multi_index(j,D.shape))
        f=np.stack(ids,axis=1)
        f[v0>=0]=f[v0>=0,::-1]
        faces.append(f)
    vertex=vertex.reshape(-1,4)
    mask=vertex[:,3]>0
    q=vertex[mask]
    V=origin+step*q[:,:3]/q[:,3:]
    F=(np.cumsum(mask)-1)[np.vstack(faces)]
    return V,F

def optimize(v,f,count):
    me=bpy.data.meshes.new("Strider cranium")
    me.from_pydata(v.tolist(),[],f.tolist());me.update()
    ob=bpy.data.objects.new("Sculpt",me)
    bpy.context.collection.objects.link(ob)
    ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    mod=ob.modifiers.new('Smooth facets','SMOOTH')
    mod.iterations=2;mod.factor=.48
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=ob.modifiers.new('Adaptive tessellation','DECIMATE')
    mod.ratio=min(1,count/len(me.vertices))
    mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    me.calc_loop_triangles()
    v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',v)
    f=np.empty(len(me.loop_triangles)*3,np.int32);me.loop_triangles.foreach_get('vertices',f)
    return v.reshape(-1,3),f.reshape(-1,3)

def carveLines(V,F):
    # Raised worn lips along the split forehead and bilateral cheek plates.
    x,y,z=V.T;x=abs(x)
    front=smooth(-80,-12,z);up=smooth(0,65,y)
    ht=np.zeros(len(x))
    value=.9+.22*up+.14*cos(x*.108+y*.04)
    def cut(s,band,k=1):
        a=band*g(s/1.83)
        b=band*g((s-3.1)/2.48)
        value[:]*=np.maximum(.07,1-.88*a+.36*b)
        ht[:]+=(-1.4*a+.81*b)*k
    cut(x,front+.61*up*(1-front))
    for d in [-11,5,21,37,55,72,89]:
        cut(y-d-.43*x+.13*z,front*smooth(46,22,x))
    for d in [10,40,73]:
        cut(y-d-.07*(z+106)+6*sin(z/28),smooth(42,72,x)*smooth(-47,-86,z),1.18)
    cut(x-(17+.19*y),front*smooth(65,25,y))
    cut(y-62-.36*(x-23),front*smooth(12,29,x))
    cut(x-(35-11*cos((z+15)*.034)),up*smooth(62,100,y))
    # The rims of the cheek fans and the narrow, swept channels under the eyes.
    side=smooth(37,56,x)*smooth(-172,-76,z)
    for j in range(3):
        cut(y-10-11*j+.23*(z+37)-5*cos((z+29)*.064),side*(1-smooth(-31,-6,z)),.81)
    for j in range(3):
        cut(z+37+j*14-.32*y,side*smooth(38,10,y),.76)
    for j in range(4):
        a=16+4*j
        ring=sqrt((x-a)**2+(y-15-12*j-.16*(x-a))**2)
        m=front*smooth(-19,2,z)
        value*=1-.83*m*g(ring/3.3)
        ht+=m*(-1.42*g(ring/3.1)+.53*g((ring-4.6)/1.1))
    cut(y+7-1.08*x,front*smooth(54,20,x),.7)
    # Pronounced ribs below the jaw, running into the lateral crease.
    throat=smooth(-7,-40,y)*smooth(-116,-49,y)
    cut(x-39-.21*y,throat,1.2)
    cut(x-46-.18*y,throat,.8)
    for j in range(6):
        cut(y+27+j*17-.74*x+.043*z,throat,.89)
    shadow=g((x-55)/20)*g((y-52-.2*(x-55))/15)*g((z+30)/26)
    value*=1-.9*shadow
    value*=1-.7*g((x-25)/6)*g((y-38)/8)*front
    value*=.83+.17*smooth(-48,10,y)
    value*=1-.38*abs(cos(.17*y-.003*x*x+.92*sin(z/37)))**9*smooth(-16,-47,y)
    value*=1+.17*cos(x*.12+z*.036+y*.08)+.11*sin(.14*y+z*.21)
    def normals(p):
        a,b,c=p[F].transpose(1,0,2)
        w=np.cross(b-a,c-a);n=np.zeros_like(p)
        for i in range(3):np.add.at(n,F[:,i],w)
        return n/np.maximum(1e-8,np.linalg.norm(n,axis=1,keepdims=True))
    norm=normals(V)
    V=V+norm*ht[:,None]
    # Baked occlusion in the fissures. Retain highlights on convex edges.
    q=normals(V)
    curv=np.zeros(len(V))
    for j in range(3):
        a,b=F[:,j],F[:,(j+1)%3]
        d=V[a]-V[b]
        np.add.at(curv,a,(d*q[a]).sum(1)/np.maximum(.01,np.linalg.norm(d,axis=1)))
    value*=np.clip(.9+.43*curv,.19,1.55)
    return V,np.clip(value,.035,2.55)
def pack(a,t):
    return base64.b64encode(np.asarray(a,dtype=t).tobytes()).decode('ascii')
V,F=mesh()
print('Surface:',V.shape,F.shape)
low='--low' in sys.argv
V,F=optimize(V,F,5400 if low else 20200)
V,C=carveLines(V,F)
assert V.shape[0]<65535 and np.isfinite(V).all()
head=dict(title='Strider',eye=[.048,.050,-.037,.0157],eyeAx=[.47,-.021,.88],pupil='round',beakSkin=.82,
          pos=pack(np.rint(V*20),'<i2'),idx=pack(F,'<u2'),q=20000,tone=pack(C*96,'u1'))
Path('cranium-low.json' if low else 'cranium.json').write_text(json.dumps(head,separators=(',',':')))
print('Final:',V.shape,F.shape)
