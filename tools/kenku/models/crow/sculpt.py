"""Offline Crow cranium. Coordinates are millimetres in Norne's FACE_FRAME.
Run with Blender in background mode. Rebuilds only the Crow head asset.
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
    # Bent neck, submandibular pouch and full rounded occiput. The neck
    # remains a single ring below the chin for the bridge into the torso.
    neck=arc([(0,-140,-156,56),(0,-83,-145,61),(0,-36,-115,65),(0,10,-92,64)],14,(1,1,1.17))
    d=join(neck,bulb((0,47,-86),(86,79,106),-.057),15)
    d=join(d,bulb((0,30,-43),(74,66,85),.13),11)
    d=join(d,bulb((0,9,-19),(64,48,71),.21),10)
    d=join(d,bulb((0,76,-21),(51,36,59),.37),10)
    # The supercilium sweeps up and back from the nasal bristles.
    d=join(d,arc([(3,63,33,10),(31,72,19,11),(51,76,0,12),
                  (71,81,-27,10),(76,86,-68,9),(74,79,-113,3)],9,(1,.80,1)),9)
    d=join(d,arc([(37,32,14,16),(58,32,-3,16),(75,31,-35,14),(81,25,-77,7),
                  (80,15,-121,1)],5,(1,.81,1)),6)
    d=join(d,arc([(18,-15,32,10),(42,-10,15,14),(64,-3,-18,13),
                  (69,-16,-58,10),(71,-37,-89,3)],5),5)
    # The gape turns narrowly up into the cheek just below the eye.
    d=join(d,arc([(52,10,20,6),(60,12,-2,6),(68,15,-24,4),
                  (73,20,-39,1)],4,(1,.78,1)),3)
    d=carve(d,arc([(53,6,19,3),(62,9,-5,3),(71,13,-32,1)],3),2)
    # Orbital edge is modelled in the plane perpendicular to the gaze.
    X=x-63;Y=y-54;Z=z+14
    u=.64*X-.768*Z; w=.768*X+.64*Z
    v=Y-.115*u
    rho=sqrt((u/21.5)**2+(v/15.7)**2)
    d=carve(d,(sqrt((u/24)**2+(v/21.2)**2+((w-15)/19)**2)-1)*18,3.2)
    d=join(d,sqrt(((rho-1)*17)**2+(w-10.4)**2)-4.8,3.7)
    d=join(d,sqrt(((rho-1.31)*17)**2+(w-6.2)**2)-4.4,2.4)
    d=carve(d,(sqrt((u/19.3)**2+(v/13.8)**2+((w-14)/16)**2)-1)*15,1.7)
    # Rhythm of narrow ridges across the forehead and the jaw hinges.
    d+=1.04*sin(x*.363+z*.066-y*.021)*smooth(84,117,y)
    d+=1.15*sin(.40*y-.1*z)*smooth(49,78,x)*smooth(30,0,y)*smooth(-46,0,z)
    return d

# Dual grid surface nets. Each crossing cell becomes a point at the mean of
# all zero crossings along its edges. Winding follows the sign of the field.
def mesh():
    step=1.69
    origin=np.array([-107.63,-223.04,-240.30])
    nx,ny,nz=129,223,183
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
    me=bpy.data.meshes.new("Crow cranium")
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
    print('Non manifold edges',sum(not e.is_manifold for e in bm.edges))
    bm.free()
    me.calc_loop_triangles()
    v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',v)
    f=np.empty(len(me.loop_triangles)*3,np.int32);me.loop_triangles.foreach_get('vertices',f)
    return v.reshape(-1,3),f.reshape(-1,3)

def carveLines(V,F):
    x,y,z=V.T;x=abs(x)
    u=.64*(x-63)-.768*(z+14)
    v=y-54-.115*u;w=.768*(x-63)+.64*(z+14)
    rho=sqrt((u/21.5)**2+(v/15.7)**2)
    orbit=smooth(39,16,abs(w-7))
    value=(.63+.21*smooth(-42,45,y)+.25*smooth(68,114,y))
    value*=1-.965*orbit*g(rho/1.51)
    value*=1+.37*g((rho-1.06)/.12)*orbit
    value*=1-.75*g((rho-1.24)/.1)*orbit
    value*=1-.85*g((y-7+.14*z)/2.4)*g((x-62)/18)*g((z+9)/32)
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
V,F=optimize(V,F,5900 if low else 18200)
V,C=carveLines(V,F)
assert V.shape[0]<65535 and np.isfinite(V).all()
head=dict(title='Crow',eye=[.0614,.054,-.0155,.0191],eyeAx=[.768,.004,.640],pupil='round',beakCol='#37363b',
          pos=pack(np.rint(V*20),'<i2'),idx=pack(F,'<u2'),q=20000,tone=pack(C*96,'u1'))
Path('cranium-low.json' if low else 'cranium.json').write_text(json.dumps(head,separators=(',',':')))
print('Final:',V.shape,F.shape)
