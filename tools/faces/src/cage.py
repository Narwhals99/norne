"""Where every vertex of the maker's old male head sits in the new faces' texture layout (beards are bound to those vertices)."""
import json,base64,pickle,numpy as np,igl
from pathlib import Path
from scipy.interpolate import RBFInterpolator
from base import *
from mh import DATA
from paint import eyelm,mouthring;from characters import C
def mouthlm(tag):
    X=tpl(tag)['X'];q=X[max((l for l in loop(tpl(tag)['T']) if abs(X[l][:,0].mean())<2),key=lambda l:X[l][:,2].mean())]
    return np.array([q[i%len(q)]*(1-f)+q[(i+1)%len(q)]*f for i in range(len(q)) for f in np.linspace(0,1,5,endpoint=False)])
B=np.load(DATA/'beard-head.npz');L={k:B[k].tolist() for k in('mouth','width','eye')}   # the head the beards were made on
t=tpl('male');X=t['X'];O_=np.array([0,1656.9,115.2]);ey=t['ey']
full=B['fullpos'].astype(float).reshape(-1,3)*1000
U0=X[t['src']]
def prof(P,y,dy=2.5):
    q=P[(np.abs(P[:,0])<4)&(np.abs(P[:,1]-y)<dy)];return q[:,2].max()
def surf(P,x,y):   # front surface point nearest (x,y)
    d=np.hypot(P[:,0]-x,P[:,1]-y)-.25*(P[:,2]-60).clip(0,40)*0;c=np.where(P[:,2]>10)[0];return P[c[np.argmin(d[c])]]
ml=mouthlm('male');w=np.abs(ml[:,0]).max();lyc=ml[np.abs(ml[:,0])<2][:,1].mean();lyk=ml[np.abs(ml[:,0])>w-1.5][:,1].mean()
E=eyelm('male');nt=X[np.argmax(X[:,2])];nto=full[np.argmax(full[:,2])]
chin_o=min(full[(np.abs(full[:,0])<3)&(full[:,2]>60)][:,1]);chin_n=min(X[(np.abs(X[:,0])<3)&(X[:,2]>60)][:,1])
def pog(P,c): q=P[(np.abs(P[:,0])<3)&(P[:,1]>c+4)&(P[:,1]<c+26)];return q[np.argmax(q[:,2])]
S_=[];D_=[]
def add(a,b): S_.append(a);D_.append(b)
add(nto,nt);add(pog(full,chin_o),pog(X,chin_n));add([0,chin_o,70],[0,chin_n,70])
def subn(P,top,bot,x=0):      # where the lip meets the base of the nose
    q=P[(np.abs(P[:,0]-x)<3)&(P[:,1]<top-3)&(P[:,1]>bot+3)&(P[:,2]>60)];s_=[]
    for y in np.arange(bot+4,top-2,.5):
        r=q[np.abs(q[:,1]-y)<2.2]
        if len(r): s_.append((r[:,2].max(),y))
    z=np.array(s_);k=np.argmin(z[:,0]+.12*np.abs(z[:,1]-(top*.72+bot*.28)));return np.array([x,z[k,1],z[k,0]])
_mo=L['mouth'][0]+O_[1]
a_,b_=subn(full,nto[1],_mo+8),subn(X,nt[1],lyc+7);print('nose base',nto[1]-a_[1],a_[1]-_mo,nt[1]-b_[1],b_[1]-lyc)
for x_ in(0,9,-9): add(surf(full,x_,a_[1]),surf(X,x_,b_[1]))
m=np.array(L['mouth'])+O_[1];W=L['width']
for s in(1,-1):
    for f in(0,.3,.6,.85,1.):
        yo=np.interp(f,np.linspace(0,1,13),m);yn=np.interp(f,[0,1],[lyc,lyk]);add(surf(full,s*f*W,yo),surf(X,s*f*w,yn))
    # vermilion edges, half way out and middle
    add(surf(full,s*8,m[0]+8.5),surf(X,s*8,lyc+7.5));add(surf(full,s*8,m[0]-10),surf(X,s*8,lyc-9.5))
    add(surf(full,s*L['eye'][0],L['eye'][1]+O_[1]-12),surf(X,s*E[:,0].mean(),E[:,1].mean()-12))
for P,Q in((full,X),):
    # jaw line and cheeks by height, widest skin at each level in front of the ear
    for y in np.linspace(chin_o+12,1690,8):
        for z in(5,30,55):
            for s in(1,-1):
                g=lambda P:(lambda q:q[np.argmax(q[:,0]*s)] if len(q) else None)(P[(np.abs(P[:,1]-y)<7)&(np.abs(P[:,2]-z)<7)&(np.abs(P[:,0])<76)])
                a,b=g(P),g(Q)
                if a is not None and b is not None: add(a,[b[0],a[1],a[2]])
nk=full[(full[:,1]<1600)&(full[:,2]<40)][::4]
for a in nk: add(a,a)
S_=np.array(S_,float);D_=np.array(D_,float);_,k=np.unique(S_.round(1),axis=0,return_index=True);S_,D_=S_[k],D_[k]
f=RBFInterpolator(S_,D_-S_,kernel='thin_plate_spline',smoothing=3.)
uv=t['flat'];lo,hi=uv.min(0),uv.max(0);uvn=(uv-(lo+hi)/2)/[246.,184.5]+.5;uvn[:,1]=1-uvn[:,1];out={}
for k in('full','lod'):
    P=B[k+'pos'].astype(float).reshape(-1,3)*1000;Q=P+f(P);d,i,c=igl.point_mesh_squared_distance(Q,U0,t['Tuv']);T=t['Tuv'][i];b=igl.barycentric_coordinates(c,U0[T[:,0]],U0[T[:,1]],U0[T[:,2]]) if hasattr(igl,'barycentric_coordinates') else igl.barycentric_coordinates_tri(c,U0[T[:,0]],U0[T[:,1]],U0[T[:,2]])
    b=np.clip(b,0,1);b/=b.sum(1,keepdims=True);q=(uvn[T]*b[...,None]).sum(1);print(k,'median gap mm',np.sqrt(np.median(d)),'95%',np.sqrt(np.percentile(d,95)))
    out[k]=base64.b64encode((q*65535).round().astype('<u2').tobytes()).decode()
    # how far the cage must stand off the skin so that no face pokes through it (largest need over the men)
    ti=B[k+'tris'].astype(int).reshape(-1,3);lift=np.zeros(len(P))
    for c_ in C:
        if c_['body']!='male': continue
        fc=pickle.load(open(WORK/f"faces/{c_['id']}.pkl",'rb'));Y=fc['X'];V=Y[t['src']];cg=(V[T]*b[...,None]).sum(1)
        z_=(Y[:,1]<ey-22)&(Y[:,1]>ey-125)&(Y[:,2]>-12)&(mouthring('male')>9);pts=Y[z_]
        d2,ii,cc=igl.point_mesh_squared_distance(pts,cg,ti);N_=np.cross(cg[ti[ii,1]]-cg[ti[ii,0]],cg[ti[ii,2]]-cg[ti[ii,0]]);N_/=np.maximum(np.linalg.norm(N_,axis=1),1e-9)[:,None]
        h=np.einsum('ij,ij->i',pts-cc,N_);ok_=(h>.05)&(np.sqrt(d2)<7)
        for q_ in range(3): np.maximum.at(lift,ti[ii[ok_],q_],h[ok_])
    lift=np.clip(lift+.7*(lift>0),0,4.2);print('lift',np.percentile(lift[lift>0],[50,90,100]).round(2),(lift>0).sum())
    out[k+'Lift']=base64.b64encode((lift*60).round().astype('u1').tobytes()).decode()
json.dump(out,open(Path(__file__).resolve().parents[1]/'cage.json','w'),indent=0)
