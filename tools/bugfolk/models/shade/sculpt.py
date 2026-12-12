"""Offline Shade cranium. Coordinates are millimetres in Norne's FACE_FRAME.
Run with Blender in background mode. Rebuilds only the Shade head asset.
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
    # Shade. A long prow and low profile sweep into a continuous nape.
    neck=arc([(0,-146,-149,45),(0,-71,-140,47),(0,-25,-118,53),(0,22,-96,54)],9,(.97,1,1.11))
    skull=bulb((0,43,-105),(73,67,96),.13)
    d=join(skull,neck,16)
    d=join(d,bulb((0,28,-50),(57,51,68),.34),11)
    # Overlapping carinae along the occiput, and a low paired crown.
    for i in range(3):
        d=join(d,arc([(17,81-18*i,-51,14),(44,92-19*i,-101,16),(48+7*i,85-20*i,-154,13),
                      (38+7*i,63-i*21,-195,8),(25+6*i,41-i*23,-217,1)],4,(1.19,.72,1.13)),5)
    d=join(d,arc([(0,57,-10,16),(0,91,-49,14),(0,111,-107,12),(0,105,-154,9),(0,80,-196,.6)],6,(1.4,.78,1)),5)
    # Hooded eyes, flared outer corners and the curved seam under the orbital plate.
    d=join(d,arc([(17,52,1,12),(32,58,-5,14),(48,66,-17,14),(68,76,-41,14),
                  (77,81,-78,9),(88,82,-115,1)],4,(1.12,.77,1)),6)
    d=join(d,arc([(24,22,3,10),(40,33,-4,12),(59,40,-23,11),(73,39,-58,10),(77,30,-93,4)],4,(1,.76,1)),5.4)
    d=join(d,arc([(59,36,-48,16),(64,14,-69,13),(66,-7,-103,8),(62,-22,-128,1)],4,(.89,1,1.32)),5)
    d=join(d,lance((48,20,-39,21),(38,-11,-8,15)),6)
    d=join(d,bulb((28,-5,-10),(20,23,27)),4)
    # Tapered front plate. Keep the snout narrow between the mandibles.
    d=join(d,arc([(0,85,-41,21),(0,54,-1,23),(0,31,19,19),(0,1,32,13),(0,-23,29,8),(0,-34,21,2)],6,(1.18,1,.79)),4.5)
    d=join(d,arc([(19,57,-6,13),(23,34,7,12),(20,9,21,10),(16,-14,21,7)],5),4)
    d=join(d,lance((19,81,-46,16),(30,104,-32,8)),5)
    d=join(d,bulb((27,91,-33),(14,12,13)),4)
    d=join(d,arc([(6,54,12,9),(17,65,0,11),(27,83,-17,7)],4,(1,.88,1)),3)
    # Narrow apertures after the surrounding cuts have fused.
    d=join(d,arc([(30,54,-3,7),(46,60,-13,9),(58,64,-24,10),(72,65,-51,10)],5,(1,.74,1)),4)
    d=join(d,arc([(33,40,-7,6),(45,39,-13,7),(61,43,-24,8),(72,50,-52,9)],5,(1,.79,1)),3.5)
    d=carve(d,bulb((51,51,-22),(22,9.9,21),.28),2.75)
    d=carve(d,bulb((24,35,16),(5,6,7),.65),1.6)
    d=carve(d,bulb((23,21,24),(3.6,4.8,6),.3),1.6)
    d=carve(d,bulb((41,-11,7),(10,6,9),.5),2)
    # A chevron overlaps the base of the next throat scale.
    r=(y-.67*x-.09*z+6)%15-7.5
    d+=smooth(-12,-41,y)*(2.5*g(r/2.7)-1.8*g((r-4)/2.8))
    return d

# Dual grid surface nets. Each crossing cell becomes a point at the mean of
# all zero crossings along its edges. Winding follows the sign of the field.
def mesh():
    step=1.69
    origin=np.array([-99.71,-210.12,-232.30])
    nx,ny,nz=119,211,177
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
    me=bpy.data.meshes.new("Shade cranium")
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
    # Bilateral channels frame the midline. The smooth broad faces of the plates
    # are broken up by smaller engraved ridges at the cheeks and orbital rims.
    cut(x,.91*front+.82*up*(1-front))
    cut(x-6,front*smooth(59,84,y),.7)
    for i,a in enumerate([-16,1,18,36,56,78]):
        cut(y-a-.59*x+.14*z,front*smooth(39,19,x),1.14)
        cut(y-a-.59*x+.14*z-4,front*smooth(36,16,x)*.33,.48)
    cut(x-14-.16*y,front*smooth(65,21,y),1.35)
    cut(x-25-.24*y,front*smooth(38,19,y),.81)
    cut(y-57-.46*(x-23)+.08*z,front*smooth(10,29,x))
    crown=smooth(58,98,y)
    cut(x-13-.0015*(z+112)**2,crown)
    cut(x-31+.17*(z+108),crown,.8)
    for j in range(4):
        cut(y-36-17*j+.0014*(z+92)**2,smooth(35,66,x)*smooth(-45,-91,z))
    for i in range(4):
        cut(z+19+i*13-.41*y,smooth(30,59,x)*smooth(46,17,y)*smooth(-103,-68,z),.75)
    for i in range(3):
        cut(y-11-10*i+.29*(z+28),smooth(33,55,x)*smooth(-93,-68,z)*smooth(-6,-21,z),.8)
    throat=smooth(-2,-34,y)*smooth(-111,-58,y)
    for j in range(8):
        cut(y+20+15*j-.67*x-.09*z,throat,.84)
    cut(x-31-.18*y,throat,1.11)
    cut(x-39-.10*y,throat,.82)
    orbit=g((x-52)/21)*g((y-51-.23*(x-52))/15)*g((z+24)/28)
    value*=1-.99*orbit
    value*=1-.89*g((x-24)/6)*g((y-35)/7)*front
    value*=1-.85*g((x-23)/5)*g((y-21)/6)*front
    value*=.67+.33*smooth(-51,13,y)
    value*=.77+.27*up+.31*front
    value*=1+.11*cos(x*.22+z*.057+y*.062)+.077*sin(.29*y+z*.21)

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
V,F=optimize(V,F,7150 if low else 20900)
V,C=carveLines(V,F)
assert V.shape[0]<65535 and np.isfinite(V).all()
head=dict(title='Shade',eye=[.046,.051,-.032,.0173],eyeAx=[.50,-.04,.866],pupil='round',beakSkin=.82,
          pos=pack(np.rint(V*20),'<i2'),idx=pack(F,'<u2'),q=20000,tone=pack(C*96,'u1'))
Path('cranium-low.json' if low else 'cranium.json').write_text(json.dumps(head,separators=(',',':')))
print('Final:',V.shape,F.shape)
