from fit import *
def closest(O,Q):
    d,i,c=igl.point_mesh_squared_distance(Q,O['U'],O['T']);return c,i
def seamplane(O):
    L=max(loop(O['T']),key=len);q=O['U'][L];A=np.c_[np.ones(len(q)),q[:,2],q[:,2]**2];k=np.linalg.lstsq(A,q[:,1],rcond=None)[0]
    return L,lambda P:k[0]+k[1]*np.clip(P[...,2],-95,60)+k[2]*np.clip(P[...,2],-95,60)**2
def masks(tag,P,ey):
    """wc: 1 where the skin must sit on the old skull (under the hair)."""
    x,y,z=np.abs(P[:,0]),P[:,1]-ey,P[:,2]
    dz=0 if tag=='male' else -3
    top=S(42,68,y); back=S(8,-14,z-dz)*S(-75,-30,y+0*z); side=S(30,-2,z-dz)*S(-8,18,y)
    return np.maximum(np.maximum(top,back),side)
def build(tag):
    O,P,fs,ids,eye,ear,de=fit(tag);ey=P[eye][:,1].mean()
    dface=np.array([0,0,0.5 if tag=='male' else 9.])
    L,sy=seamplane(O)
    allf=[f for f in mh.faces('body')]
    def isl_of():
        return set(id(f) for f in fs)
    inbig=isl_of()
    # neck faces under the head island
    extra=[f for f in allf if id(f) not in inbig and max(mh.VT[q[1]][1] for q in f)>.8 and .2<min(mh.VT[q[1]][0] for q in f) and max(mh.VT[q[1]][0] for q in f)<.55 and P[[q[0] for q in f]][:,1].min()>ey-230]
    F=fs+extra;ids=np.unique([q[0] for f in F for q in f]);Q=P[ids]
    earset=np.isin(ids,ear)
    wc=masks(tag,Q,ey);n=closest(O,Q)[0]
    rng=np.random.default_rng(1)
    facev=(wc<.02)&(Q[:,2]>25)&(Q[:,1]>ey-105)&~earset
    neck=(Q[:,1]<sy(Q)+22)&(Q[:,1]>sy(Q)-25)
    cr=(wc>.98)&~earset&(np.abs(Q[:,0])<74 if tag=='male' else np.abs(Q[:,0])<73)
    nearear=np.min(np.linalg.norm(Q[:,None]-Q[earset][None,::4],axis=2),1)<14; cr&=~nearear
    pick=lambda m,k:rng.permutation(np.where(m)[0])[:k]
    a,b,c,d=pick(cr,350),pick(facev,260),pick(earset,60),pick(neck,160)
    C=Q.copy();
    for it in range(3):
        tgt=np.concatenate([closest(O,C[a])[0],Q[b]+dface,Q[c]+de,closest(O,C[d])[0]])
        src=np.concatenate([Q[a],Q[b],Q[c],Q[d]])
        f=RBFInterpolator(src,tgt-src,kernel='thin_plate_spline',smoothing=[8,.3,.02][it]*1.,neighbors=None)
        C=Q+f(Q)
    full=P.copy();full+=f(P)           # eyes, lashes ride the same field
    ne=S(4,16,np.min(np.linalg.norm(Q[:,None]-Q[earset][None,::2],axis=2),1))
    cp=closest(O,C)[0];w=np.maximum(wc*ne,S(18,4,C[:,1]-sy(C)))
    nr=C-cp; print(tag,'residual before snap',np.abs(nr[w>.9]).max(),np.linalg.norm(nr[w>.9],axis=1).mean())
    C=C+(cp-C)*w[:,None]
    # keep both halves the same
    full[ids]=C
    return dict(O=O,full=full,F=F,ids=ids,ey=ey+0*dface[1],L=L,sy=sy,wsnap=w,ear=ear,eye=eye)
if __name__=='__main__':
    from scene import scene
    S_=[]
    for g in('male','female'):
        r=build(g);S_.append(scene(g,r['full'],r['F'],r['ey']));O=r['O']
        S_.append(dict(name='old '+g,c=[0,r['ey']-20,0],meshes=[dict(pos=O['U'].round(2).ravel().tolist(),tris=O['T'].ravel().tolist(),color=[.4,.5,.6]),S_[-1]['meshes'][0]]))
    json.dump(S_,open('out/s.json','w'))
