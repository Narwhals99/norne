"""Offline Longjaw cranium. Coordinates are millimetres in Norne's FACE_FRAME.
Run with Blender in background mode. Rebuilds only the Longjaw head asset.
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
    # A long clypeus that widens at the cheek, pointing down and forwards.
    neck=arc([(0,-144,-149,47),(0,-79,-136,48),(0,-38,-117,51),(0,7,-87,55)],11,(1,1,1.14))
    d=join(neck,bulb((0,41,-90),(78,70,99),.095),14)
    d=join(d,bulb((0,25,-26),(64,51,83),.32),12)
    d=join(d,bulb((0,-5,25),(45,35,63),.28),8)
    # Broad occipital vault and interleaved lateral scales.
    d=join(d,arc([(0,68,-18,18),(0,99,-64,17),(0,105,-119,15),(0,89,-166,12),(0,56,-196,3)],6,(1.8,.7,1)),6)
    for i in range(3):
        d=join(d,arc([(39,72-21*i,-51,24),(53,78-19*i,-91,19),(56+5*i,69-21*i,-138,15),
                      (43+7*i,47-i*28,-176,10),(28+7*i,22-i*30,-194,.8)],7,(1.15,.79,1.2)),5)
    # Fluted, low temple and raised, rounded brow that shades the eyes.
    d=join(d,arc([(22,54,23,15),(35,62,9,15),(48,70,-6,15),(65,77,-25,13),
                  (75,78,-46,11),(74,70,-75,9),(64,50,-106,4)],4,(1,.86,1)),4)
    d=join(d,arc([(30,21,21,15),(49,26,6,14),(65,30,-15,13),(74,33,-39,10),
                  (77,34,-59,8),(73,19,-90,3)],5,(1,.87,1.1)),4)
    d=join(d,arc([(33,34,4,8),(48,34,-2,7),(65,38,-17,7),(70,51,-35,6),(68,59,-42,9)],4),4)
    # Hinges merge into the mandible bases and a short lower lip.
    d=join(d,arc([(66,25,-44,18),(68,10,-59,16),(66,-8,-77,14),(60,-27,-98,5)],6),5)
    d=join(d,arc([(62,17,-20,17),(54,3,-8,14),(45,-7,23,12),(38,-17,44,11)],4),5)
    d=join(d,bulb((0,-26,43),(32,19,39),.24),6)
    d=join(d,bulb((52,1,7),(14,16,17)),4)
    d=join(d,bulb((67,14,-21),(14,15,13)),3)
    d=join(d,bulb((35,-15,47),(12,14,18)),4)
    # The central plate folds onto the lip in a shallow arch. Paired low
    # keels define its edges all the way out to the bases of the incisors.
    d=join(d,arc([(0,84,-33,22),(0,66,10,24),(0,43,43,23),
                  (0,17,69,21),(0,-7,83,17),(0,-24,84,12)],6,(1.32,1,.85)),5)
    d=join(d,arc([(33,30,17,17),(36,14,37,16),(32,1,56,12),(27,-17,68,10),(23,-30,70,5)],5),4)
    d=join(d,arc([(14,57,27,11),(21,27,53,11),(20,4,73,9),(15,-22,83,7),(13,-34,81,2)],5),4)
    d=join(d,arc([(0,77,1,12),(0,64,28,10),(0,55,44,4)],5,(1.34,1,.8)),4)
    d=join(d,arc([(18,77,-23,16),(29,89,-14,13),(34,103,-5,8)],4),4)
    d=join(d,bulb((32,94,-9),(14,9,14)),3)
    # Double eyelid, the lower margin sweeps up into the side of the mask.
    d=join(d,arc([(35,45,4,6),(42,38,4,6),(53,35,0,6.8),(66,38,-8,7.6),
                  (73,47,-22,7),(74,59,-36,6)],3,(1,.76,1)),3)
    d=join(d,arc([(29,52,14,9),(43,56,8,8),(56,61,1,9),(67,66,-11,9),(75,68,-31,8)],3,(1,.8,1)),3)
    d=join(d,arc([(33,24,17,6),(46,19,14,7),(57,19,6,7),(71,28,-15,8)],3),3)
    d=join(d,arc([(32,30,34,9),(39,12,45,9),(33,-9,59,7),(28,-22,69,6)],4),3)
    d=join(d,arc([(0,94,-28,9),(0,86,2,10),(0,73,23,10),(0,54,41,5)],5,(1.38,.97,1.1)),4)
    # Carve sockets last, with a solid seat behind each eye.
    d=carve(d,bulb((56,48,-10),(22,9.8,23),.28),2)
    d=carve(d,bulb((31,32,45),(6,9,7),.65),2.1)
    d=carve(d,bulb((32,15,60),(4,5,6),.53),1.5)
    d=carve(d,bulb((24,-32,79),(12,5,14),.26),2)
    r=(y-.44*x-.11*z+2)%17-8.5
    d+=smooth(-12,-41,y)*smooth(-17,-53,z)*(2.65*g(r/2.99)-2.1*g((r-5)/3.1))
    return d


# Dual grid surface nets. Each crossing cell becomes a point at the mean of
# all zero crossings along its edges. Winding follows the sign of the field.
def mesh():
    step=1.69
    origin=np.array([-99.71,-210.12,-232.30])
    nx,ny,nz=119,211,207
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
    me=bpy.data.meshes.new("Longjaw cranium")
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
    # Inset borders on the nasal plates, shallow growth lines, and orbital rim.
    x,y,z=V.T;x=abs(x)
    face=smooth(-18,20,z)
    vault=smooth(40,94,y)
    crown=smooth(70,97,y)*smooth(-9,-67,z)
    ht=np.zeros(len(x))
    value=.95+.23*vault+.095*cos(x*.132-y*.033)
    def cut(s,band,k=1,w=1.53):
        a=band*g(s/w);b=band*g((s-1.94*w)/(1.21*w))
        value[:]*=np.maximum(.08,1-.91*a+.34*b)
        ht[:]+=(-1.47*a+.87*b)*k
    # Distinct lines sweep outwards towards the cheek. The first two
    # meet the base of the antenna in a pair of V-shaped escutcheons.
    cut(x,.96*face+.78*(1-face)*vault,1.17)
    mid=face*smooth(50,21,x)
    for j,a in enumerate([-25,-9,8,26,44,65,83]):
        t=y-a-.61*x+.07*(z-50)+.002*x*x
        cut(t,mid,1.25,2.17)
        cut(t-5.1,mid*.24,.48,1.)
    cut(x-(14.1+.115*y),face*smooth(67,24,y))
    cut(x-(25+.17*y),face*smooth(58,13,y))
    cut(x-37-.15*y,face*smooth(26,6,y),.79)
    cheek=smooth(32,65,x)*smooth(-92,-51,z)*smooth(40,1,y)
    for j in range(6):
        cut(z+44-j*14-.45*y,cheek,.91)
    roll=smooth(31,51,x)*smooth(94,71,y)*smooth(57,67,y)*smooth(-85,-46,z)
    for j in range(7):
        cut(z+68-j*13+.24*(x-64),roll*.86,.91,1.24)
    cut(y-54-.32*(x-21)+.095*z,smooth(-48,4,z)*smooth(9,28,x),1.12)
    cut(y-39-.135*(x-49)+.006*(z-3)**2,smooth(-45,-2,z)*smooth(35,48,x),1.08)
    cut(y-55-.31*(x-39),smooth(-33,-2,z)*smooth(27,48,x),.85)
    cut(x-10-.0011*(z+100)**2,crown)
    cut(x-34-.0009*(z+124)**2,crown)
    for j in range(4):
        cut(y-14-22*j+.0032*(z+84)**2,smooth(36,63,x)*smooth(-41,-82,z))
    for j in range(6):
        cut(z+83+j*18-.43*(y-57),smooth(-61,-93,z)*smooth(8,55,x)*.64)
    cut(x-21-.11*y,smooth(-24,-61,z)*smooth(10,-21,y),.8)
    throat=smooth(-13,-42,y)*smooth(-112,-69,y)*smooth(-21,-56,z)
    for j in range(7):
        cut(y+23+17*j-.44*x-.11*z,throat*.89)
    cut(x-37-.14*y,throat)
    cut(x-42-.08*y,throat,.85)
    orbit=g((x-55)/25)*g((y-49-.22*(x-52))/14)*g((z+13)/25)
    value*=1-.99*orbit
    value*=1-.97*g((x-30)/6)*g((y-32)/9)*g((z-43)/12)
    value*=1-.98*g((x-32)/5)*g((y-15)/6)*g((z-58)/10)
    value*=.69+.31*smooth(-44,3,y)
    value*=.82+.23*face+.16*vault
    value*=1+.08*cos(x*.26+z*.07+y*.056)+.05*sin(.27*y+z*.16)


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
V,F=optimize(V,F,7750 if low else 26400)
V,C=carveLines(V,F)
assert V.shape[0]<65535 and np.isfinite(V).all()
head=dict(title='Longjaw',eye=[.049,.048,-.022,.017],eyeAx=[.535,.001,.846],pupil='round',beakSkin=.82,
          pos=pack(np.rint(V*20),'<i2'),idx=pack(F,'<u2'),q=20000,tone=pack(C*96,'u1'))
Path('cranium-low.json' if low else 'cranium.json').write_text(json.dumps(head,separators=(',',':')))
print('Final:',V.shape,F.shape)
