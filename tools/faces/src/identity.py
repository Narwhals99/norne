"""One character = MakeHuman (CC0) macro mix + named sliders, laid on the fitted template."""
import functools,pickle,numpy as np
import mh
from base import REF,CFG,S,tpl,loop,WORK
PAIRS=[('incr','decr'),('up','down'),('out','in'),('forward','backward'),('convex','concave')]
def tname(group,name,side,val):
    base=f'targets/{group}/'
    for a,b in PAIRS+[('uncompress','compress')]:
        for x,y in((a,b),):
            f=f'{group}/{side}{name}-{x if val>0 else y}'
            if f in mh.INDEX: return f
    f=f'{group}/{side}{name}'
    if f in mh.INDEX: return f
    raise KeyError(f'{group}/{side}{name} {val}')
GROUP={'eye':'eyes','cheek':'cheek','ear':'ears'}
def slider(name,val):
    """'nose-hump': .4 ; 'eye-scale': both sides; 'eye-scale@l' one side; 'head-round' plain"""
    side=''
    if '@' in name: name,side=name.split('@')
    g=name.split('-')[0];g={'eye':'eyes','eyebrows':'eyebrows','ear':'ears'}.get(g,g)
    if g in('eyes','cheek','ears'):
        ss=[side+'-'] if side else ['l-','r-']
        return sum(abs(val)*mh.target(tname(g,name,s,val)) for s in ss)
    return abs(val)*mh.target(tname(g,name,'',val))
@functools.lru_cache(None)
def refm(tag): return mh.macro(tag,0,REF[tag])
def ease_graph(f,w,xw):
    import scipy.sparse as ss
    from scipy.spatial import cKDTree
    q=np.array([[v[0] for v in fc] for fc in mh.faces('body')]);E=np.concatenate([q[:,[i,(i+1)%4]] for i in range(4)]);n=len(f)
    A=ss.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(n,n)).tocsr();A=((A+A.T)>0).astype(float);A=ss.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    k=np.unique(q);k=k[f[k,1]>f[k,1].max()-330];edge=k[(w[k]>.03)&(w[k]<.97)];d=np.full(n,99.);d[k]=cKDTree(f[edge]).query(f[k])[0]
    free=np.where((d<16)&(xw<.93)&(np.abs(f[:,0])>44)&(f[:,2]<62))[0]
    return A,free
def sculpt(spec):
    tag=spec['body'];t=tpl(tag);s=CFG[tag]['s'];ma=spec.get('macro',{})
    d=mh.macro(ma.get('gender',tag),ma.get('age',0),ma.get('eth'),ma.get('muscle',.5),ma.get('weight',.5))
    if 'fem' in ma: d=(1-ma['fem'])*d+ma['fem']*mh.macro('female' if tag=='male' else 'male',ma.get('age',0),ma.get('eth'),ma.get('muscle',.5),ma.get('weight',.5))
    d=d-refm(tag)
    d=d*ma.get('k',1.)
    vm=t['vm'];ok=vm>=0;n=len(vm)
    sk=vm[ok][(t['wsnap'][ok]>.97)&(t['X'][ok][:,1]>t['ey']+10)]
    d=d-d[sk].mean(0)
    ears=np.zeros_like(d)
    for k,v in spec.get('t',{}).items():
        if k.startswith('ear-'): ears=ears+slider(k,v)
        else: d=d+slider(k,v*(.75 if k=='cheek-bones' else 1))
    for k,v in spec.get('fu',{}).items(): d=d+v*mh.target(k)
    d=d*100*s;ears=ears*100*s
    f=t['full'];ey=t['ey']
    x,y,z=np.abs(f[:,0]),f[:,1]-ey,f[:,2]
    dz=0 if tag=='male' else -3
    w=1-np.maximum(np.maximum(S(30,64,y),S(24,-14,z-dz)*S(-75,-30,y)),0)
    neckd=np.min(np.linalg.norm(f[:,None]-t['X'][t['neck']][None,::3],axis=2),1) if 'neckw' not in t else None
    if neckd is not None: t['neckw']=S(3,34,neckd)
    w=w*t['neckw']
    xw=S(64,80,x)*S(34,-4,z)*S(-75,-60,y)      # ears keep their place
    w=w*(1-xw)
    # the face narrows and widens while skull, ears and neck stay: ease the skin between them
    if 'soft' not in t: t['soft']=(.7*S(34,46,np.abs(f[:,0]))*S(-88,-70,y)*S(14,2,y)*S(80,66,f[:,2])*S(3,30,f[:,2]))[:,None]
    A,free=t.setdefault('ease',ease_graph(f,w,xw)) if 'ease' not in t else t['ease']
    D=d*w[:,None]
    for _ in range(30): D[free]=.4*D[free]+.6*(A@D)[free]
    for _ in range(10): D=D*(1-t['soft'])+(A@D)*t['soft']
    P=f+D+ears*t['neckw'][:,None]
    X=t['X'].copy();X[ok]=P[vm[ok]]
    return P,X,w
def eyeballs(P):
    r=[]
    for g in('helper-l-eye','helper-r-eye'):
        i=np.unique([q[0] for f in mh.faces(g) for q in f]);c=P[i];o=c.mean(0)
        for _ in range(20): dd=np.linalg.norm(c-o,axis=1);o=o+((c-o)*(1-dd.mean()/dd)[:,None]).mean(0)*1.5
        r.append((o,np.linalg.norm(c-o,axis=1).mean()))
    return r
