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
# What a good-looking face measures at this size, mm: eyes to chin, eyes to mouth, width at the cheekbones, between the
# pupils, one eye across and how far it opens. A character's `prop` moves away from it by a few mm; the sliders shape what is in between.
IDEAL={'male':dict(chin=105,mouth=64.5,wide=142,ipd=60.5,eye=29.,open=9.),'female':dict(chin=96,mouth=58.5,wide=135.5,ipd=59.5,eye=30.,open=12.)}
def eyeballs(P):
    r=[]
    for g in('helper-l-eye','helper-r-eye'):
        i=np.unique([q[0] for f in mh.faces(g) for q in f]);c=P[i];o=c.mean(0)
        for _ in range(20): dd=np.linalg.norm(c-o,axis=1);o=o+((c-o)*(1-dd.mean()/dd)[:,None]).mean(0)*1.5
        r.append((o,np.linalg.norm(c-o,axis=1).mean()))
    return r
def skin_front(X,T,q):
    """Height of the front of the skin over each point (x, y); inf where the face is open."""
    t=X[T];k=(t[...,0].min(1)<q[:,0].max())&(t[...,0].max(1)>q[:,0].min())&(t[...,1].min(1)<q[:,1].max())&(t[...,1].max(1)>q[:,1].min())&(t[...,2].min(1)>0)
    A,B,D=np.moveaxis(t[k],1,0);ar=(B[:,0]-A[:,0])*(D[:,1]-A[:,1])-(B[:,1]-A[:,1])*(D[:,0]-A[:,0]);k=ar>1e-6;A,B,D,ar=A[k],B[k],D[k],ar[k]
    a,b=q[:,:1],q[:,1:2];u=((B[:,0]-a)*(D[:,1]-b)-(B[:,1]-b)*(D[:,0]-a))/ar;v=((D[:,0]-a)*(A[:,1]-b)-(D[:,1]-b)*(A[:,0]-a))/ar;w=1-u-v
    z=np.where((u>=0)&(v>=0)&(w>=0),u*A[:,2]+v*B[:,2]+w*D[:,2],-np.inf).max(1) if len(ar) else np.full(len(q),-np.inf)
    return np.where(np.isfinite(z),z,np.inf)
def lids_clear(P,ids,balls,gap=.55):
    """No skin inside an eyeball, nor in the clear front that stands out from it (eye_mesh)."""
    for o,r in balls:
        d=P[ids]-o;l=np.linalg.norm(d,axis=1);R=r*(1+.03*S(.84,.95,d[:,2]/np.maximum(l,1e-9)))+gap;k=(l<R)&(l>r*.72)&(d[:,2]>-2)
        P[ids[k]]=o+d[k]*(R[k]/l[k])[:,None]
    return P
def measure(P,t):
    """The same measures of a face."""
    vm=t['vm'];ok=vm>=0;P=lids_clear(P.copy(),vm[ok],eyeballs(P));X=t['X'].copy();X[ok]=P[vm[ok]];o=eyeballs(P)[0][0];x,y,z=np.abs(X[:,0]),o[1]-X[:,1],X[:,2]
    q=X[(x<4)&(z>35)&(y>40)&(y<140)];chin=o[1]-q[np.argmax(q[:,2]*.6-q[:,1]),1]
    wide=max(2*x[(np.abs(y-h)<4)&(z>14)].max() for h in range(0,41,5))
    from paint import mouthring
    m=y[mouthring(t['tag'])<7.5].mean()
    o,r=eyeballs(P)[0];g=np.array([(a,b,0.) for b in np.arange(-6,3,1.) for a in np.arange(-22,22,.5)]);q=g+o;f=skin_front(X,t['T'],q);ball=o[2]+np.sqrt(np.maximum(r*r-(g**2).sum(1),0))
    a=g[(~np.isfinite(f)|(f<ball))&(np.hypot(g[:,0],g[:,1])<r*1.25),0]
    h=np.array([(a,b,0.) for b in np.arange(-16,14,.25) for a in(-2,0,2)])+o;f=skin_front(X,t['T'],h);see=~np.isfinite(f)|(f<o[2]+np.sqrt(np.maximum(r*r-((h-o)[:,:2]**2).sum(1),0)))
    return dict(chin=chin,mouth=m,wide=wide,ipd=2*o[0],eye=np.ptp(a),open=see.sum()/12)
def proportion(Q,t,ey,own):
    """How far to move each point so that the face measures up."""
    P=Q.copy();goal={k:v+own.get(k,0) for k,v in IDEAL[t['tag']].items()}
    for _ in range(3):
        m=measure(P,t);balls=eyeballs(P);N=P.copy()
        for o,r in balls:
            e=P-o;dist=np.hypot(e[:,0]/1.15,e[:,1]);deep=S(-40,0,e[:,2]);k=np.clip(goal['eye']/m['eye']-1,-.15,.15)
            N+=(S(44,12,dist)*deep)[:,None]*e*[k,k,.1*k];N[:,0]+=S(52,10,dist)*deep*np.sign(o[0])*(goal['ipd']-m['ipd'])/2
        y=balls[0][0][1]-P[:,1];a,b=goal['mouth']-m['mouth'],goal['chin']-m['chin']
        N[:,1]-=a*S(8,m['mouth']+4,y)+(b-a)*S(m['mouth']-4,m['chin']+4,y)
        x=np.abs(P[:,0]);N[:,0]+=np.sign(P[:,0])*S(12,66,x)*(goal['wide']-m['wide'])/2*S(-40,30,P[:,2])*S(-60,-10,-np.abs(y-20))
        P=N
    lid=(mh.target('eyeBlinkLeft')+mh.target('eyeBlinkRight'))*100*CFG[t['tag']]['s'];lo,hi=-.1,.5       # how far the lids rest
    for _ in range(7): v=(lo+hi)/2;lo,hi=(v,hi) if measure(P+v*lid,t)['open']>goal['open'] else (lo,v)
    return P+v*lid-Q
# Firm eyelids: a low fold close to the lashes, the eye set back under the brow, a flat lower lid, corners level or lifted.
LIDS={'male':{'eye-eyefold':-.6,'eye-push2':.5,'eye-bag-height':.6,'eye-corner2':.4,'eyebrows-trans':-.3},'female':{'eye-eyefold':.15,'eye-push2':.2,'eye-bag-height':.4,'eye-corner2':.4}}
def lids(tag,age,own):
    r={k:v*(1-.4*age) for k,v in LIDS[tag].items()}
    return {**r,**{k:v+r.get(k,0) for k,v in own.items()}}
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
    for k,v in lids(tag,ma.get('age',0),spec.get('t',{})).items():
        if k.startswith('ear-'): ears=ears+slider(k,v)
        else: d=d+slider(k,v*(.75 if k=='cheek-bones' else 1))
    for k,v in spec.get('fu',{}).items(): d=d+v*mh.target(k)
    d=d*100*s;ears=ears*100*s
    f=t['full'];ey=t['ey']
    d=d+proportion(f+d,t,ey,spec.get('prop',{}))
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
    # no pouch or hollow under the eyes of the young: ease the skin between the lower lid and the cheek
    o=eyeballs(P)[0][0];u,v=np.abs(P[:,0])-o[0],P[:,1]-o[1]
    k=(S(27,16,np.abs(u))*S(-8.5,-11.5,v)*S(-31,-21,v)*S(20,34,P[:,2])*(1-.85*ma.get('age',0))*(np.asarray(A.sum(1)).ravel()>.5))[:,None]
    q=np.array([[c[0] for c in fc] for fc in mh.faces('body')]);q=q[k[q,0].max(1)>0]
    for _ in range(60):             # along the normal only, so nothing slides
        N=np.zeros_like(P);n=np.cross(P[q[:,2]]-P[q[:,0]],P[q[:,3]]-P[q[:,1]])
        for i in range(4): np.add.at(N,q[:,i],n)
        N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None];P=P+k*N*((A@P-P)*N).sum(1)[:,None]*.8
    X=t['X'].copy();X[ok]=P[vm[ok]]
    return P,X,w
