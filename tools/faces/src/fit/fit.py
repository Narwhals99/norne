"""Fit the MakeHuman head to the maker's bodies: cranium, ears and neck land on the old head (hair, collars), the face keeps its own shape."""
import json,sys,numpy as np,igl,mh
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
import scipy.sparse as sp
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
REF={'male':{'caucasian':1,'african':.35,'asian':.35},'female':{'caucasian':1,'african':.35,'asian':.35}}
CFG={'male':dict(s=1.0,eye=(1700.5,None),dz=0.),'female':dict(s=1.055,eye=(1655.,None),dz=0.)}
def old(tag,lod=''):
    o=json.load(open(f'cache/old-{tag}{lod}.json'));P=np.array(o['pos']).reshape(-1,3)*1000
    u,first,inv=np.unique(P.round(3),axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
    T=inv[np.array(o['tris']).reshape(-1,3)];T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]
    return dict(o=o,P=P,U=u,first=first,inv=inv,T=T,N=np.array(o['nor']).reshape(-1,3))
def loop(T):
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);k=np.sort(e,1);_,i,c=np.unique(k,axis=0,return_inverse=True,return_counts=True);b=e[c[i.ravel()]==1]
    nx={a:d for a,d in b};out=[]
    while nx:
        s=next(iter(nx));lp=[s];n=nx.pop(s)
        while n!=s and n in nx: lp.append(n);n=nx.pop(n)
        out.append(lp)
    return out
def islands(fs):
    par={}
    def f(a):
        while par.setdefault(a,a)!=a: par[a]=par[par[a]];a=par[a]
        return a
    for q in fs:
        for x in q[1:]: par[f(x[1])]=f(q[0][1])
    r={}
    for k,q in enumerate(fs): r.setdefault(f(q[0][1]),[]).append(k)
    return r
def fit(tag):
    O=old(tag);c=CFG[tag];s=c['s']
    R=(mh.V+mh.macro(tag,0,REF[tag]))*100*s
    eyeids=np.unique([q[0] for g in('helper-l-eye','helper-r-eye') for f in mh.faces(g) for q in f])
    # head faces: the big UV island only (drops the mouth cavity and the inner ear/nose plugs)
    fs=[f for f in mh.faces('body') if min(mh.VT[q[1]][0] for q in f)>.62 and max(mh.VT[q[1]][0] for q in f)<1 and .13<min(mh.VT[q[1]][1] for q in f)]
    isl=islands(fs);big=max(isl.values(),key=len);fs=[fs[k] for k in big]
    ids=np.unique([q[0] for f in fs for q in f])
    P=R.copy();ec=P[eyeids].mean(0);crown=P[ids][:,1].max()
    P[:,1]+=c['eye'][0]-ec[1]
    k=(P[:,1]>c['eye'][0]-20)
    P[:,2]+=O['P'][:,2].min()-P[ids][k[ids]][:,2].min()
    ox=O['P'];
    # ears: match centre of the old ears
    ear=ids[(np.abs(P[ids,0])>(76 if tag=='male' else 74.5))&(P[ids,1]>c['eye'][0]-60)&(P[ids,1]<c['eye'][0]+45)]
    oe=ox[(np.abs(ox[:,0])>78)&(ox[:,1]>c['eye'][0]-70)]
    mc=lambda a:np.array([np.abs(a[:,0]).max(),(a[:,1].max()+a[:,1].min())/2,(a[:,2].max()+a[:,2].min())/2])
    de=mc(oe)-mc(P[ear]);print(tag,'ear',mc(oe),mc(P[ear]),'faces',len(fs),'verts',len(ids))
    return O,P,fs,ids,eyeids,ear,de
if __name__=='__main__':
    import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
    fig,ax=plt.subplots(2,3,figsize=(20,14))
    for r,g in enumerate(('male','female')):
        O,P,fs,ids,eye,ear,de=fit(g);o=O['P'];B=P[np.concatenate([ids,eye])]
        for a,(i,j) in enumerate(((0,1),(2,1),(0,2))):
            ax[r,a].plot(o[:,i],o[:,j],'k.',ms=3);ax[r,a].plot(B[:,i],B[:,j],'r.',ms=1.5);ax[r,a].plot(P[ear][:,i],P[ear][:,j],'b.',ms=2);ax[r,a].set_aspect('equal');ax[r,a].grid(1);ax[r,a].set_xlim(-130,130)
    plt.tight_layout();plt.savefig('out/ov.png',dpi=65)
