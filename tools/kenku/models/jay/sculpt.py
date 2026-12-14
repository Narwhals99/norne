"""Offline Jay cranium. Coordinates are millimetres in Norne's FACE_FRAME.
Run with Blender in background mode. Rebuilds only the Jay head asset.
"""
from pathlib import Path
import base64,json,sys
from math import pi
import numpy as np
import bpy,bmesh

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
    # S-curve into a compact, round skull and narrow bill saddle.
    neck=arc([(0,-140,-151,55),(0,-94,-147,55),(0,-41,-126,57),
              (0,1,-94,63)],15,(1,1,1.08))
    d=join(neck,bulb((0,49,-83),(83,78,101),.022),13)
    d=join(d,bulb((0,53,-40),(71,67,82),.092),10)
    d=join(d,bulb((0,10,-38),(60,48,74),.05),8)
    d=join(d,bulb((0,76,-26),(48,39,64),.28),8)
    d=join(d,arc([(3,66,30,10),(21,71,19,11),(42,76,-1,10),
                  (61,80,-28,11),(72,81,-63,9),(74,75,-89,4)],7),7)
    # A tilted upper eyelid, full cheek and tapered jaw.
    d=join(d,arc([(25,22,23,12),(44,24,13,13),(63,27,-12,14),
                  (74,31,-49,12),(72,19,-107,6)],5,(1,.77,1)),6)
    d=join(d,arc([(18,-2,24,9),(41,-4,6,13),(61,1,-20,11),
                  (68,-18,-59,8),(60,-39,-83,3)],5),5)
    d=join(d,arc([(34,11,26,5),(46,12,13,6),(56,16,-6,6),(66,20,-28,3)],3),3)
    d=carve(d,arc([(38,7,24,3),(53,10,2,3),(65,15,-21,1)],3),2)
    X=x-58;Y=y-54;Z=z+16
    u=.644*X-.765*Z;w=.765*X+.644*Z
    v=Y-.151*u
    rho=sqrt((u/22.3)**2+(v/17.1)**2)
    d=carve(d,(sqrt((u/26)**2+(v/22)**2+((w-16)/21)**2)-1)*18,3.3)
    d=join(d,sqrt(((rho-1)*18)**2+(w-10.6)**2)-4.8,4.6)
    d=join(d,sqrt(((rho-1.33)*18)**2+(w-6.1)**2)-4.0,3.5)
    d=carve(d,(sqrt((u/20.2)**2+(v/15.1)**2+((w-15)/18)**2)-1)*16,2)
    d+=.79*sin(x*.44+.09*z)*smooth(74,112,y)
    d+=.6*sin(.54*y-.12*z)*smooth(45,74,x)*smooth(31,0,y)*smooth(-59,-12,z)
    return d

# Dual grid surface nets. Each crossing cell becomes a point at the mean of
# all zero crossings along its edges. Winding follows the sign of the field.
def mesh():
    step=1.69
    origin=np.array([-107.63,-223.04,-240.30])
    nx,ny,nz=129,231,190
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
    me=bpy.data.meshes.new("Jay cranium")
    me.from_pydata(v.tolist(),[],f.tolist());me.update()
    ob=bpy.data.objects.new("Sculpt",me)
    bpy.context.collection.objects.link(ob)
    ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    # Resolve ambiguous saddle cells in the eyelid creases before reduction.
    me.remesh_voxel_size=1.14
    me.use_remesh_preserve_volume=True
    bpy.ops.object.voxel_remesh()
    me=ob.data
    mod=ob.modifiers.new('Smooth facets','SMOOTH')
    mod.iterations=2;mod.factor=.48
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=ob.modifiers.new('Adaptive tessellation','DECIMATE')
    mod.ratio=min(1,count/len(me.vertices))
    mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bm=bmesh.new()
    bm.from_mesh(me)
    assert all(e.is_manifold for e in bm.edges), 'Non-manifold cranium'
    bm.free()
    me.calc_loop_triangles()
    v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',v)
    f=np.empty(len(me.loop_triangles)*3,np.int32);me.loop_triangles.foreach_get('vertices',f)
    return v.reshape(-1,3),f.reshape(-1,3)

def carveLines(V,F):
    x,y,z=V.T;x=abs(x)
    u=.644*(x-58)-.765*(z+16)
    v=y-54-.151*u;w=.765*(x-58)+.644*(z+16)
    rho=sqrt((u/22.3)**2+(v/17.1)**2)
    orbit=smooth(39,16,abs(w-7))
    value=(.63+.21*smooth(-42,45,y)+.25*smooth(68,114,y))
    value*=1-.965*orbit*g(rho/1.51)
    value*=1+.37*g((rho-1.06)/.12)*orbit
    value*=1-.75*g((rho-1.24)/.1)*orbit
    value*=1-.85*g((y-10+.17*z)/2.4)*g((x-62)/18)*g((z-6)/32)
    value*=1-.48*g((z-19)/21)*g((y-18)/41)
    ht=np.zeros(len(x))
    phase=.49*x+.042*z+.003*(z+93)**2
    flank=.59*y-.12*z+.00084*(z+48)**2+.2*sin(.7*x)
    for q,mask in [(phase,smooth(75,108,y)),(flank,smooth(45,86,x))]:
        f=mask*(1-orbit*g(rho/1.6))
        ht+=.72*sin(q)*f
        value*=1+f*(.23*sin(q)+.13*cos(q*1.97)+.1*sin(q*3.7))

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
V,F=optimize(V,F,5750 if low else 18500)
V,C=carveLines(V,F)
assert V.shape[0]<65535 and np.isfinite(V).all()
head=dict(title='Jay',eye=[.0569,.054,-.017,.0202],eyeAx=[.765,.018,.644],pupil='round',beakCol='#303034',
          pos=pack(np.rint(V*20),'<i2'),idx=pack(F,'<u2'),q=20000,tone=pack(C*96,'u1'))
Path('cranium-low.json' if low else 'cranium.json').write_text(json.dumps(head,separators=(',',':')))
print('Final:',V.shape,F.shape)
