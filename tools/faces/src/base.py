"""Shared pieces: the head template of each body (made by fit/template.py) and small helpers."""
import functools,os
from pathlib import Path
import numpy as np
from mh import DATA
WORK=Path(os.environ.get('FACES_WORK','/tmp/norne-faces'));ASSETS=Path(__file__).resolve().parents[3]/'maker'/'assets'
for d in(WORK/'faces',): d.mkdir(parents=True,exist_ok=True)
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
REF={t:{'caucasian':1,'african':.35,'asian':.35} for t in('male','female')}      # the mix the template was fitted with
CFG={'male':dict(s=1.0),'female':dict(s=1.055)}                                  # MakeHuman to maker size
def loop(T):
    """The open edges of a triangle mesh, as lists of points."""
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);k=np.sort(e,1);_,i,c=np.unique(k,axis=0,return_inverse=True,return_counts=True);b=e[c[i.ravel()]==1]
    nx={a:d for a,d in b.tolist()};out=[]
    while nx:
        s=next(iter(nx));lp=[s];n=nx.pop(s)
        while n!=s and n in nx: lp.append(n);n=nx.pop(n)
        out.append(lp)
    return out
@functools.lru_cache(None)
def tpl(tag):
    z=np.load(DATA/f'template-{tag}.npz');t={k:z[k] for k in z.files};t['ey']=float(t['ey']);t['bones']=t['bones'].tolist()
    for k in('X','full','W','wsnap','flat'): t[k]=t[k].astype(float)
    t['morph']={k[5:]:t.pop(k).astype(float) for k in list(t) if k.startswith('morph')};t['tag']=tag
    return t
