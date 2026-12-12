"""Offline Spined cranium. Coordinates are millimetres in Norne's FACE_FRAME.
Run with Blender in background mode. Rebuilds only the Spined head asset.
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
    # Spined has four swept temporal fans. The bases are part of the cranium.
    d=join(d,bulb((0,76,-111),(78,39,94)),8)
    d=join(d,lance((0,89,-106,30),(0,120,-224,.7),(1,.66,1)),7)
    for a,b,c,h in [
        ((47,79,-77,36),(84,103,-158,15),(109,123,-215,.9),.50),
        ((49,54,-106,39),(97,61,-193,15),(123,72,-253,.8),.64),
        ((46,14,-121,43),(93,8,-211,16),(116,4,-263,.7),.70),
        ((39,-21,-128,34),(75,-29,-190,11),(97,-36,-237,.7),.63)]:
        d=join(d,arc([a,b,c],5,(1,h,1)),4)
    for a,b in [((0,94,-78,19),(0,139,-105,.8)),((33,95,-93,15),(39,131,-121,.8)),((39,93,-149,12),(57,118,-184,.7)),((44,27,-49,20),(84,20,-105,4))]:
        d=join(d,lance(a,b),5)
    d=join(d,lance((49,34,-75,28),(79,-31,-107,2),(.68,1,1.33)),6)
    # Suborbital ridges, clypeus and jaw pivots.
    d=join(d,arc([(0,90,-61,31),(0,42,9,19),(0,13,24,12),(0,-5,33,3)],5,(1,.74,1)),4)
    d=join(d,lance((0,42,10,20),(37,22,0,14),(1,.7,1)),5)
    d=join(d,lance((0,21,21,14),(44,-11,-1,10),(1,.71,1)),4)
    d=join(d,bulb((36,-10,-20),(24,23,29)),4)
    d=join(d,arc([(19,63,-6,12),(42,70,-20,15),(66,78,-40,17),(100,95,-97,1)],5,(1,.8,1)),5)
    d=join(d,arc([(27,35,-6,10),(52,39,-26,11),(71,39,-56,10),(88,42,-90,2)],5,(1,.73,1)),4)
    d=join(d,lance((17,69,-17,11),(26,93,-12,8)),4)
    d=carve(d,bulb((58,55,-23),(21,12,21),.2),2.7)
    for i in range(3):
        d=carve(d,bulb((44+7*i,15+2*i,-6-13*i),(3,4,7)),1.8)
    # Channels down both sides of the keel and fluting across the neck.
    d+=1.9*g((x-6-.2*(y-20)-.09*z)/2)*smooth(-38,4,z)*smooth(0,22,y)
    r=(y-.34*x-.32*z+10)%21-10
    d+=smooth(-8,-46,y)*(2.5*g(r/2.5)-1.7*g((r-4)/3))
    return d
# Dual grid surface nets. Each crossing cell becomes a point at the mean of
# all zero crossings along its edges. Winding follows the sign of the field.
def mesh():
    step=1.85
    origin=np.array([-140.6,-212.75,-286.75])
    nx,ny,nz=153,204,194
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
    me=bpy.data.meshes.new("Spined cranium")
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
    for k in [-34,8,51,92]:
        cut(y-k+.21*(x-80)+.061*(z+134),smooth(55,80,x)*smooth(-72,-128,z),.98)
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
V,F=optimize(V,F,7300 if low else 21400)
V,C=carveLines(V,F)
assert V.shape[0]<65535 and np.isfinite(V).all()
head=dict(title='Spined',eye=[.049,.055,-.035,.016],eyeAx=[.56,.0,.8285],pupil='round',beakSkin=.82,
          pos=pack(np.rint(V*20),'<i2'),idx=pack(F,'<u2'),q=20000,tone=pack(C*96,'u1'))
Path('cranium-low.json' if low else 'cranium.json').write_text(json.dumps(head,separators=(',',':')))
print('Final:',V.shape,F.shape)
