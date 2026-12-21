"""Build one face: geometry, moods, body-shape morphs, eyes, lashes for export.mjs (paint.py makes its pictures)"""
import sys,json,functools,numpy as np
import igl.embree as emb
from identity import *;from characters import get,C
from paint import mouthring
FU=mh.target
def vnormals(X,T):
    n=np.cross(X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]);r=np.zeros_like(X)
    # angle weights keep the lids and lips even
    for i in range(3):
        a=X[T[:,(i+1)%3]]-X[T[:,i]];b=X[T[:,(i+2)%3]]-X[T[:,i]];c=np.einsum('ij,ij->i',a,b)/np.maximum(np.linalg.norm(a,axis=1)*np.linalg.norm(b,axis=1),1e-9)
        w=np.arccos(np.clip(c,-1,1))/np.maximum(np.linalg.norm(n,axis=1),1e-9)
        np.add.at(r,T[:,i],n*w[:,None])
    return r/np.maximum(np.linalg.norm(r,axis=1),1e-9)[:,None]
MOODS={
 'Happy':{'mouthSmileLeft':.62,'mouthSmileRight':.62,'cheekSquintLeft':.5,'cheekSquintRight':.5,'eyeSquintLeft':.35,'eyeSquintRight':.35,'browInnerUp':.12},
 'Sad':{'mouthFrownLeft':.75,'mouthFrownRight':.75,'browInnerUp':.95,'mouthShrugLower':.35,'eyeBlinkLeft':.08,'eyeBlinkRight':.08,'eyeSquintLeft':.1,'eyeSquintRight':.1},
 'Sly':{'mouthSmileLeft':.62,'mouthSmileRight':.1,'cheekSquintLeft':.4,'eyeSquintLeft':.35,'eyeSquintRight':.45,'eyeBlinkLeft':0,'eyeBlinkRight':.05,'browOuterUpLeft':.7,'browDownRight':.65},
 'Cocky':{'mouthSmileRight':.55,'mouthSmileLeft':.18,'browOuterUpRight':.9,'browDownLeft':.3,'eyeBlinkLeft':.1,'eyeBlinkRight':.04,'mouthPressLeft':.2}}
# Elves: finer and a little longer in the chin, eyes lifted at the corners. Never by hollowing the cheeks, taking fat off or
# pushing the cheekbones out: on a head with real bone structure that reads as gaunt.
ELF={'male':{'head-invertedtriangular':.12,'chin-triangle':.2,'chin-width':-.2,'cheek-volume':.12,'eye-corner2':.6,'eye-scale':.25,'eyebrows-angle':.45,'nose-scale-horiz':-.3,'nose-width1':-.2},
     'female':{'head-invertedtriangular':.12,'chin-triangle':.22,'chin-width':-.18,'cheek-volume':.15,'eye-corner2':.6,'eye-scale':.3,'eyebrows-angle':.4,'nose-scale-horiz':-.25}}
def lash_strip(P,side,up):
    g=f'helper-{side}-eyelashes-{2 if up else 1}';fs=mh.faces(g);ids=np.unique([q[0] for f in fs for q in f]);m={i:k for k,i in enumerate(ids)}
    T=np.array([[m[f[a][0]] for a in t] for f in fs for t in((0,1,2),(0,2,3))])
    vt={};
    for f in fs:
        for q in f: vt[m[q[0]]]=mh.VT[q[1]]
    vt=np.array([vt[k] for k in range(len(ids))])
    # the strip is a plain grid: lay it out quad by quad, then read it as columns running from lid to tip
    qs=[[m[x[0]] for x in f] for f in fs];at={qs[0][0]:(0,0),qs[0][1]:(1,0),qs[0][2]:(1,1),qs[0][3]:(0,1)};todo=qs[1:]
    while todo:
        rest=[]
        for q in todo:
            for i in range(4):
                a,b_,c_,d_=q[i],q[(i+1)%4],q[(i+2)%4],q[(i+3)%4]
                if a in at and b_ in at:
                    A_,B_=np.array(at[a]),np.array(at[b_]);e=B_-A_;known=[k for k in at if tuple(at[k])==tuple(A_+[-e[1],e[0]])]
                    n_=np.array([-e[1],e[0]]) if (not known or known[0]==d_) else np.array([e[1],-e[0]])
                    at[d_]=tuple(A_+n_);at[c_]=tuple(B_+n_);break
            else: rest.append(q)
        todo=rest
    g_=np.array([at[k] for k in range(len(ids))]);ax_=int(np.ptp(g_[:,1])>np.ptp(g_[:,0]));cols=[np.where(g_[:,ax_]==c)[0].tolist() for c in range(g_[:,ax_].min(),g_[:,ax_].max()+1)]
    cols.sort(key=lambda c:abs(P[ids[c],0]).mean())
    return ids,T,vt,cols
def eye_mesh(o,r,rings,seg,side,down=0,out=0,iris=7.):
    th=np.r_[0,np.linspace(.10,1.0,rings)]*np.radians(71);p=[o*0+[0,0,1]];
    for t in th[1:]:
        a=np.linspace(0,2*np.pi,seg,endpoint=False);p+=[np.array([np.sin(t)*np.cos(x),np.sin(t)*np.sin(x),np.cos(t)]) for x in a]
    p=np.array(p);T=[(0,1+k,1+(k+1)%seg) for k in range(seg)]
    for i in range(rings-1):
        for k in range(seg):
            a,b=1+i*seg+k,1+i*seg+(k+1)%seg;c,d=a+seg,b+seg;T+=[(a,c,d),(a,d,b)]
    uv=.5+.5*p[:,:2]*(.465*r/iris)      # the picture's iris is .465 across
    bulge=1+.03*S(.90,.97,p[:,2])-.09*S(.60,.32,p[:,2])-.13*S(.46,.72,abs(p[:,1]))   # the clear front stands out a little; the sides sink away under the lids
    toe=np.arcsin(np.clip(out/r,-.3,.3));tilt=np.arcsin(np.clip(-down/r,-.4,.4))
    R=np.array([[np.cos(toe),0,np.sin(toe)],[0,1,0],[-np.sin(toe),0,np.cos(toe)]])@np.array([[1,0,0],[0,np.cos(tilt),-np.sin(tilt)],[0,np.sin(tilt),np.cos(tilt)]])
    q=p@R.T
    return o+q*(r*bulge)[:,None],q,np.array(T),uv
def gaze(o,r,X,T,iris):
    """Where the iris sits on the eyeball (up, across) so that it rests between the lids: the upper lid covers its
    top, the lower lid just meets it, no white shows underneath, and it looks straight ahead."""
    y=np.arange(-16,14,.25);op=[]
    for dx in(-2,0,2):
        q=np.c_[np.full(len(y),o[0]+dx),o[1]+y,np.zeros(len(y))];z=skin_front(X,T,q);ball=o[2]+np.sqrt(np.maximum(r*r-dx*dx-y*y,0));k=y[~np.isfinite(z)|(z<ball)];op.append((k.min(),k.max()))
    lo,hi=np.mean(op,0);down=lo+iris*.93
    x=np.arange(-20,20,.25);q=np.c_[o[0]+x,np.full(len(x),o[1]+down),np.zeros(len(x))];z=skin_front(X,T,q);ball=o[2]+np.sqrt(np.maximum(r*r-x*x-down*down,0));k=x[(~np.isfinite(z)|(z<ball))&(abs(x)<r*1.2)]
    return down,.6*(k.min()+k.max())/2
def socket(ev,o,r,X,T,seg):
    """Two rings from the edge of the eyeball out behind the lids, so no corner of the eye is see-through."""
    q,n,F,uv=ev;last=np.arange(len(q)-seg,len(q));d=q[last,:2]-o[:2];d/=np.linalg.norm(d,axis=1)[:,None];Q=[q];prev=q[last,2]
    for rad,dz in((1.02,.04),(1.32,.12)):
        g=np.c_[o[:2]+d*r*rad,prev-dz*r];near=np.min([skin_front(X,T,g+[a,b,0]) for a in(-2.5,0,2.5) for b in(-2.5,0,2.5)],0);g[:,2]=np.minimum(g[:,2],near-2.4);prev=g[:,2];Q.append(g)
    tri=[]
    for i in range(2):
        for k in range(seg):
            a,b=last[k]+i*seg,last[(k+1)%seg]+i*seg;tri+=[(a,a+seg,b+seg),(a,b+seg,b)]
    return np.vstack(Q),np.vstack([n]+[n[last]]*2),np.vstack([F,tri]),np.vstack([uv]+[uv[last]]*2)
def eye_shade(a,rings,seg):
    """Ambient light on one eyeball, evened out along and across its rings; the socket behind it is dark flesh."""
    a=a.copy();g=a[1:1+rings*seg].reshape(rings,seg)
    for _ in range(3): g=.5*g+.25*(np.roll(g,1,1)+np.roll(g,-1,1));e=np.vstack([g[:1],g,g[-1:]]);g=.5*g+.25*(e[:-2]+e[2:])
    a[1:1+rings*seg]=g.ravel();c=np.repeat(a[:,None],3,1);n=1+rings*seg;c[n:n+seg]=[.72,.55,.52];c[n+seg:]=[.42,.27,.24];return c
@functools.lru_cache(None)
def mouth_cap(tag):
    """The open edge inside the mouth, closed with a dark strip from the upper to the lower side."""
    t=tpl(tag);X=t['X'];T=t['T'];lp=list(max((l for l in loop(T) if abs(X[l][:,0].mean())<2),key=lambda l:X[l][:,2].mean()))
    i=int(np.argmax(X[lp][:,0]));lp=lp[i:]+lp[:i];j=int(np.argmin(X[lp][:,0]));a=lp[:j+1];b=[lp[0]]+lp[:j-1:-1];tri=[];p=q=0
    while p<len(a)-1 or q<len(b)-1:
        if q==len(b)-1 or (p<len(a)-1 and X[a[p+1],0]>=X[b[q+1],0]): n=(a[p],b[q],a[p+1]);p+=1
        else: n=(a[p],b[q],b[q+1]);q+=1
        if len(set(n))==3: tri.append(n)
    tri=np.array(tri);n=np.cross(X[tri[:,1]]-X[tri[:,0]],X[tri[:,2]]-X[tri[:,0]])[:,2].sum()
    if n<0: tri=tri[:,::-1]
    of={int(v):k for k,v in enumerate(t['src'])}
    return np.vectorize(of.get)(tri),tri
def headW(t):
    """The face itself rides the head bone alone, like the eyes in it; the throat keeps the body's blend."""
    X=t['X'];y=X[:,1]-t['ey'];k=(S(-78,-48,y)*S(6,34,X[:,2]))[:,None];return t['W']*(1-k)+k*np.array([0,1.,0,0,0])
def build(id,save=True):
    sp=get(id);tag=sp['body'];t=tpl(tag);s=CFG[tag]['s'];P,X,w=sculpt(sp);vm=t['vm'];ok=vm>=0;T=t['T']
    balls=eyeballs(P);hid=vm[ok];P=lids_clear(P,hid,balls);X[ok]=P[hid]
    N=vnormals(X,T);N[t['seam']]=t['seamN']
    k=np.where(ok)[0];dn=np.min(np.linalg.norm(X[k][:,None]-X[t['seam']][None],axis=2),1)
    nb=np.argmin(np.linalg.norm(X[k][:,None]-X[t['seam']][None],axis=2),1);b=S(9,0,dn)[:,None];N[k]=N[k]*(1-b)+t['seamN'][nb]*b;N/=np.linalg.norm(N,axis=1)[:,None]
    ey=t['ey']
    # moods
    full=len(P)
    mo={}
    amp=sp.get('mood',{})
    both=np.r_[hid,np.unique([q[0] for sd in 'lr' for n_ in '12' for f_ in mh.faces(f'helper-{sd}-eyelashes-{n_}') for q in f_])]
    A_=t['ease'][0];f0=t['full'];yy=f0[:,1]-t['ey'];mr_=np.full(full,99.);mr_[hid]=np.minimum(mouthring(tag)[ok],99)
    smile=(.8*S(8,18,mr_)*S(14,24,np.abs(f0[:,0]))*S(-92,-76,yy)*S(-14,-26,yy)*S(20,40,f0[:,2]))[:,None]
    def morph(d,clear=True):
        Q=P+d
        if clear: Q=lids_clear(Q,both,balls,.6)
        D=np.zeros_like(X);D[ok]=Q[hid]-P[hid];return D,Q-P
    for name,rec in MOODS.items():
        d=sum(v*mh.target(k_) for k_,v in rec.items())*100*s*amp.get(name,1)
        d=d*w[:,None]
        for _ in range(14): d=d*(1-smile)+(A_@d)*smile
        mo[name]=morph(d)
    e=sum(slider(a,v) for a,v in ELF[tag].items())*100*s*sp.get('elf',1)
    e=e*w[:,None];
    bal2=eyeballs(P+e);Q=lids_clear(P+e,hid,bal2);eD=np.zeros_like(X);eD[ok]=Q[hid]-P[hid];elf=(eD,Q-P,[ (b2[0]-b1[0],b2[1]/b1[1]) for b1,b2 in zip(balls,bal2)])
    # weight / muscle: the body's own morphs on the neck, plus real fullness in the face
    ex={'Heavy':{'head-fat':.55,'cheek-volume':.35,'neck-double':.35},'Thin':{'head-fat':-.45,'cheek-volume':-.35},'Bulky':{'head-square':.15,'chin-bones':.25},'Soft':{'head-fat':.12}}
    for name in('Thin','Heavy','Soft','Bulky'):
        d=sum(slider(a,v) for a,v in ex[name].items())*100*s*w[:,None];D=np.zeros_like(X);D[ok]=d[hid]
        old=t['morph'][name];f=np.zeros(len(X));f[ok]=w[hid];face=S(0,1,f)[:,None]
        D=D+old*(1-.8*face)
        Pd=np.zeros_like(P);Pd[hid]=D[ok]
        # eyes stay clear
        Q=lids_clear(P+Pd,hid,balls,.3);D[ok]=Q[hid]-P[hid];d2=d.copy();d2[hid]=D[ok];mo[name]=(D,d2)
    # ambient light: skin and eyeballs shade each other
    ir=sp.get('iris',6.5 if tag=='male' else 7.)
    ev=[socket(eye_mesh(o,r,12,28,1 if o[0]>0 else -1,*gaze(o,r,X,T,ir),ir),o,r,X,T,28) for o,r in balls]
    VA=np.vstack([X]+[a[0] for a in ev]);TA=np.vstack([T]+[a[2]+len(X)+i*len(ev[0][0]) for i,a in enumerate(ev)]);NA=np.vstack([N]+[a[1] for a in ev])
    ao=1-np.asarray(emb.ambient_occlusion(VA.astype(np.float64),TA.astype(np.int64),(VA+NA*.25).astype(np.float64),NA.astype(np.float64),900)).ravel()
    aoS=ao[:len(X)];A=None
    I=np.r_[T[:,0],T[:,1],T[:,2]];J=np.r_[T[:,1],T[:,2],T[:,0]]
    import scipy.sparse as ss
    A=ss.coo_matrix((np.ones(len(I)),(I,J)),shape=(len(X),)*2).tocsr();A=((A+A.T)>0).astype(float);A=ss.diags(1/np.asarray(A.sum(1)).ravel())@A
    aoS=.5*aoS+.5*(A@aoS)
    for o,_ in balls: aoS=1-(1-aoS)*(1-.5*S(34,16,np.hypot(X[:,0]-o[0],X[:,1]-o[1]-6))*S(30,50,X[:,2]))     # sockets stay open and awake
    aoS=np.clip(aoS,0,1);aoS[t['seam']]=1;fade=np.ones(len(X));fade[k]=S(2,40,dn);fade[t['seam']]=0;aoS=1-(1-aoS)*fade
    mr=mouthring(tag);aoS=aoS*(.22+.78*S(1.,6.,mr))
    src=t['src'];uv=t['flat'];lo=uv.min(0);hi=uv.max(0);W,H=246.,184.5;uvn=(uv-(lo+hi)/2)/[W,H]+.5;uvn[:,1]=1-uvn[:,1]
    L=[]
    for side in 'lr':
        for up in(True,False):
            ids,lt,lv,cols=lash_strip(P,side,up);b=balls[0 if side=='l' else 1][0];uvl=np.zeros((len(ids),2));q=P[ids]
            for ci,cc in enumerate(cols):
                d=np.linalg.norm(q[cc]-b,axis=1);o=np.array(cc)[np.argsort(d)]
                for j,a in enumerate(o): uvl[a]=[ci/(len(cols)-1),j/(len(o)-1)]
                # length: shorter on men, longer towards the outer corner, short along the lower lid
                kl=sp.get('lash',.62 if tag=='male' else .95)*(.7+.4*ci/(len(cols)-1) if up else .36);root_=q[o[1]] if len(o)>1 else q[o[0]]
                for j,a in enumerate(o):
                    if j>1: P[ids[a]]=root_+(P[ids[a]]-root_)*kl
            L.append(dict(ids=ids,T=lt,vt=lv,luv=uvl*[1,.5]+[0,0 if up else .5],up=up,side=side,ncol=len(cols)))
    cu,cs=mouth_cap(tag)
    out=dict(id=id,tag=tag,X=X,N=N,T=np.vstack([T,cs]),Tuv=np.vstack([t['Tuv'],cu]),src=src,uv=uvn,ao=aoS,W=headW(t),bones=t['bones'],mo={a:b[0] for a,b in mo.items()},moF={a:b[1] for a,b in mo.items()},elf=elf,P=P,balls=balls,eyes=ev,eyeao=[eye_shade(ao[len(X)+i*len(ev[0][0]):len(X)+(i+1)*len(ev[0][0])],12,28) for i in range(2)],lash=L,ey=ey,vm=vm)
    if save: pickle.dump(out,open(WORK/f'faces/{id}.pkl','wb'))
    return out
def pack(id):
    """raw arrays for export.mjs"""
    f=pickle.load(open(WORK/f'faces/{id}.pkl','rb'));src=f['src'];mm=1000.
    R=lambda a,n=6:np.asarray(a,float).round(n).ravel().tolist()
    names=['Thin','Heavy','Soft','Bulky','Sly','Happy','Sad','Cocky','Elf']
    def mnorm(D): 
        N=vnormals(f['X']+D,f['T']);d=N-vnormals(f['X'],f['T']);d[t_seam]=0;return d
    t=tpl(f['tag']);t_seam=t['seam'];MO={n:f['mo'][n] for n in names if n!='Elf'};MO['Elf']=f['elf'][0]
    W=f['W'][src];ao=f['ao'][src]
    sk=dict(name=f'Face_{id}_Head',mat='Skin',pos=R(f['X'][src]/mm),nor=R(f['N'][src],4),uv=R(f['uv'],5),tris=f['Tuv'].ravel().tolist(),w=R(W,4),col=R(np.c_[ao,ao,ao],3),morph={n:R(d[src]/mm) for n,d in MO.items()},mnor={n:R(mnorm(d)[src],4) for n,d in MO.items()})
    E=np.vstack([np.vstack([l['P'] if 'P' in l else f['P'][l['ids']] for l in f['lash'] if l['side']==sd]) for sd in 'lr'])
    from scipy.spatial import cKDTree
    X_=f['X'][src];sk['keep']=np.where((cKDTree(E).query(X_)[0]<10.5)&(X_[:,2]>20)|(mouthring(f['tag'])[src]<7.5))[0].tolist()
    out=[sk]
    ep=[];en=[];eu=[];ec=[];et=[];ee=[];n=0
    for i,(q,nn,T,uv) in enumerate(f['eyes']):
        o,r=f['balls'][i];dc,sc=f['elf'][2][i]
        a=f['eyeao'][i];ep.append(q);en.append(nn);eu.append(uv);ec.append(a);et.append(T+n);n+=len(q);ee.append(dc+(q-o)*(sc-1))
    ep=np.vstack(ep);out.append(dict(name=f'Face_{id}_Eyes',mat='PortraitEye',pos=R(ep/mm),nor=R(np.vstack(en),4),uv=R(np.vstack(eu),5),tris=np.vstack(et).ravel().tolist(),w=R(np.tile([0,1,0,0,0],(len(ep),1)),3),col=R(np.vstack(ec),3),morph={'Elf':R(np.vstack(ee)/mm)},mnor={}))
    lp=[];lt=[];lu=[];lm={k:[] for k in names};n=0;ln=[]
    for l in f['lash']:
        ids=l['ids'];q=f['P'][ids];b=f['balls'][0 if l['side']=='l' else 1][0]
        lp.append(q);lt.append(l['T']+n);n+=len(ids);lu.append(l['luv']);nn=q-b;ln.append(nn/np.linalg.norm(nn,axis=1)[:,None])
        for k in names: lm[k].append((f['elf'][1] if k=='Elf' else f['moF'][k])[ids])
    out.append(dict(name=f'Face_{id}_Lashes',mat='Lash',pos=R(np.vstack(lp)/mm),nor=R(np.vstack(ln),4),uv=R(np.vstack(lu),5),tris=np.vstack(lt).ravel().tolist(),w=R(np.tile([0,1,0,0,0],(n,1)),3),morph={k:R(np.vstack(v)/mm) for k,v in lm.items()},mnor={}))
    json.dump(dict(id=id,tag=f['tag'],bones=f['bones'],meshes=out),open(WORK/f'faces/{id}.json','w'))
def one_(i): build(i);pack(i);return i
if __name__=='__main__':
    import multiprocessing as mp
    ids=[c['id'] for c in C] if sys.argv[1:] in([],['all']) else sys.argv[1:]
    with mp.get_context('fork').Pool(4) as p: print(*p.map(one_,ids))
