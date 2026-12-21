"""Looks at the eyes of the faces last built: python check_eyes.py   (about a minute)
holes = views (15 directions, 5 moods, both eyes) through a corner of an eye into the head: a few dozen thin ones from far
to the side are normal. lids = the least room between the outside of a lid and the eyeball, mm: must stay above 0."""
import pickle,numpy as np
from base import *
from characters import C
def holes(X,TF,balls,eyes):
    V=[X];T=[TF];n=len(X)
    for q,_,t,_ in eyes: V.append(q);T.append(t+n);n+=len(q)
    V=np.vstack(V);T=np.vstack(T);tot=0
    for yaw in(-50,-25,0,25,50):
        for pit in(-15,0,15):
            y,p=np.radians([yaw,pit]);d=np.array([np.sin(y)*np.cos(p),np.sin(p),np.cos(y)*np.cos(p)]);r=np.cross([0,1,0],d);r/=np.linalg.norm(r);u=np.cross(d,r)
            for o,R in balls:
                L=np.c_[(V-o)@r,(V-o)@u,(V-o)@d];t=L[T];k=(t[...,0].min(1)<1.4*R)&(t[...,0].max(1)>-1.4*R)&(t[...,1].min(1)<R)&(t[...,1].max(1)>-R);t=t[k]
                a,b=np.meshgrid(np.linspace(-1.4,1.4,45)*R,np.linspace(-.9,.9,31)*R);a=a.ravel()[:,None];b=b.ravel()[:,None]
                A,B,D=t[:,0],t[:,1],t[:,2];ar=(B[:,0]-A[:,0])*(D[:,1]-A[:,1])-(B[:,1]-A[:,1])*(D[:,0]-A[:,0]);ok=abs(ar)>1e-9;A,B,D,ar=A[ok],B[ok],D[ok],ar[ok]
                w0=((B[:,0]-a)*(D[:,1]-b)-(B[:,1]-b)*(D[:,0]-a))/ar;w1=((D[:,0]-a)*(A[:,1]-b)-(D[:,1]-b)*(A[:,0]-a))/ar;w2=1-w0-w1
                h=(w0>=0)&(w1>=0)&(w2>=0);fr=(h&(ar>0)).any(1);bk=(h&(ar<0)).any(1)
                bad=int((bk&~fr).sum());tot+=bad
    return tot
def lids(X,TF,balls):
    k=9
    for o,r in balls:
        t=X[TF]-o;t=t[(np.linalg.norm(t,axis=2).max(1)<r*1.35)&(np.linalg.norm(t,axis=2).min(1)>r*.72)&(t[...,2].min(1)>r*.45)]
        n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);t=t[(n*t.mean(1)).sum(1)>0]
        P=np.vstack([t.mean(1)]+[(t[:,i]+t[:,(i+1)%3])/2 for i in range(3)]+[t[:,i] for i in range(3)]);l=np.linalg.norm(P,axis=1);k=min(k,(l-r*(1+.03*S(.90,.97,P[:,2]/l))).min())
    return k
def one(id):
    f=pickle.load(open(WORK/f'faces/{id}.pkl','rb'));X=[f['X']+(f['mo'][m] if m else 0) for m in(None,'Sly','Happy','Sad','Cocky')]
    return id,sum(holes(x,f['T'],f['balls'],f['eyes']) for x in X),min(lids(x,f['T'],f['balls']) for x in X)
if __name__=='__main__':
    import multiprocessing as mp
    bad=0
    with mp.get_context('fork').Pool(4) as p:
        for id,h,l in p.imap(one,[c['id'] for c in C]): print(f'{id:16} holes {h:4}  lids {l:.2f}');bad+=h>250 or l<=0
    raise SystemExit(bool(bad))
