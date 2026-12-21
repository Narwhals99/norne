"""Skin pigment + brow mask (RGBA) and fine relief + gloss (RGB) for one face, 1024 x 768, in the head's own texture layout."""
import sys,functools,zlib,numpy as np,cv2
cv2.setNumThreads(1)      # its threads do not survive the fork at the end of this file
from PIL import Image
from base import ASSETS
from identity import *;from characters import get,C
W,H=1024,768
def raster(uv,T,W,H,rank=None):
    """triangle index + barycentrics per texel (painted a little past the borders)"""
    ti=-np.ones((H,W),np.int32);bc=np.zeros((H,W,3),np.float32)
    p=np.c_[uv[:,0]*W-.5,(1-uv[:,1])*H-.5]
    a=p[T];ar=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0])
    good=np.sign(ar)==np.sign(np.median(ar))
    for k in np.lexsort((good*np.abs(ar),np.zeros(len(T)) if rank is None else rank)):
        q=a[k];x0,y0=np.maximum(np.floor(q.min(0)).astype(int)-1,0);x1,y1=np.minimum(np.ceil(q.max(0)).astype(int)+1,[W-1,H-1])
        if x1<x0 or y1<y0 or abs(ar[k])<1e-9: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        w0=((q[1,0]-X)*(q[2,1]-Y)-(q[1,1]-Y)*(q[2,0]-X))/ar[k];w1=((q[2,0]-X)*(q[0,1]-Y)-(q[2,1]-Y)*(q[0,0]-X))/ar[k];w2=1-w0-w1
        m=(w0>=-.02)&(w1>=-.02)&(w2>=-.02)
        s=(slice(y0,y1+1),slice(x0,x1+1));ti[s][m]=k;b=bc[s];b[m]=np.stack([w0,w1,w2],-1)[m]
    return ti,bc
@functools.lru_cache(None)
def base(tag):
    f=WORK/f'paint-{tag}.npz'
    t=tpl(tag);uv=t['flat'];lo,hi=uv.min(0),uv.max(0);uvn=(uv-(lo+hi)/2)/[246.,184.5]+.5
    if not f.exists():
        ti,bc=raster(uvn,t['Tuv'],W,H,np.minimum(mouthring(tag)[t['src'][t['Tuv']]].mean(1),12));miss=(ti<0).astype(np.uint8)
        _,lab=cv2.distanceTransformWithLabels(miss,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
        yy,xx=np.where(ti>=0);lut=np.zeros(lab.max()+1,int);lut[lab[yy,xx]]=np.arange(len(yy));k=lut[lab]
        ti=ti[yy[k],xx[k]];bc=bc[yy[k],xx[k]]
        np.savez(f,ti=ti,bc=bc,inside=miss==0)
    z=np.load(f);ti,bc=z['ti'],z['bc'];tr=t['src'][t['Tuv'][ti]]
    P=(t['X'][tr]*bc[...,None]).sum(2).astype(np.float32)
    # MakeHuman's own mask pictures, through its texture layout
    vt={}
    for fc in mh.faces('body'):
        for v,q in fc: vt.setdefault(v,q) if mh.VT[q][0]>.6 or v not in vt else None
        for v,q in fc:
            if mh.VT[q][0]>.6: vt[v]=q
    MV=np.zeros((len(t['vm']),2))
    for i,v in enumerate(t['vm']):
        if v>=0: MV[i]=mh.VT[vt[v]]
    U=(MV[tr]*bc[...,None]).sum(2)
    def mask(n):
        im=np.array(Image.open(mh.DATA/f'{n}.jpg').convert('L')).astype(np.float32)/255;s=im.shape[0]
        return cv2.remap(im,(U[...,0]*s-.5).astype(np.float32),((1-U[...,1])*s-.5).astype(np.float32),cv2.INTER_LINEAR)
    return dict(tr=tr,bc=bc,P=P,lips=mask('lips'),lids=mask('eyelids'),ears=mask('ears'),inside=z['inside'],uv=uvn)
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
G=lambda a,w:np.exp(-(a/w)**2)
def noise(rng,scale,shape=(H,W)):
    h,w=shape;g=rng.standard_normal((int(h/scale)+3,int(w/scale)+3)).astype(np.float32);n=cv2.resize(g,(w,h),interpolation=cv2.INTER_CUBIC);return n/n.std()
def eyelm(tag):
    t=tpl(tag);X=t['X'];ey=t['ey'];lp=[l for l in loop(t['T'])];e=[l for l in lp if 15<X[l][:,0].mean()<50][0];q=X[e]
    return np.array([q[i%len(q)]*(1-f)+q[(i+1)%len(q)]*f for i in range(len(q)) for f in np.linspace(0,1,8,endpoint=False)])
@functools.lru_cache(None)
def mouthring(tag):
    """Distance along the skin from the open edge inside the mouth, per vertex."""
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import dijkstra
    t=tpl(tag);X=t['X'];T=t['T'];lp=loop(T);e=max((l for l in lp if abs(X[l][:,0].mean())<2 and X[l][:,2].mean()>30),key=lambda l:X[l][:,2].mean())
    E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);L=np.linalg.norm(X[E[:,0]]-X[E[:,1]],axis=1);n=len(X)
    return np.minimum(dijkstra(coo_matrix((L,(E[:,0],E[:,1])),(n,n)).tocsr(),directed=False,indices=np.array(e),min_only=True),99)
def brow_lines(sp,rng,tag):
    """Hair strokes in face mm (x from the middle, y from the eye line), right half; drawn at 10 px/mm."""
    b=dict(inn=11.,out=47.,y0=15.,peak=20.,py=.68,end=15.5,th=6.,dens=1.,len=8.,wild=.12,taper=.75,fade=1.)
    if tag=='female': b.update(inn=11.5,out=46.,y0=15.5,peak=21.,end=16.,th=4.3,len=7.2,wild=.07)
    b.update(sp.get('brow',{}));K=10;w,h=600,360
    out=[]
    for side in(1,-1):
        im=np.zeros((h*2,w*2),np.uint8)
        L=b['out']-b['inn'];u=np.linspace(0,1,50)
        def cy(u):
            p=b['py'];a=b['y0']+(b['peak']-b['y0'])*np.sin(np.clip(u/p,0,1)*np.pi/2)**1.15;c=b['peak']+(b['end']-b['peak'])*(np.clip((u-p)/(1-p),0,1)**1.6);return np.where(u<p,a,c)
        def th(u): return b['th']*(np.where(u<.18,.72+.28*np.sin(np.clip(u/.18,0,1)*np.pi/2),1))*(1-b['taper']*np.clip((u-.45)/.55,0,1)**1.2)
        n=int(520*b['dens'])
        lift=b.get('lift',0)*(1 if side>0 else -.3)
        for k in range(n):
            q=rng.random()**.92;v=rng.uniform(-.5,.5)
            x=b['inn']+L*q;y=cy(q)+v*th(q)+lift
            dy=(cy(min(q+.03,1.))-cy(max(q-.03,0.)))/(L*(min(q+.03,1)-max(q-.03,0)));tang=np.arctan2(dy,1)
            fan=(1-q)**1.6*1.15*(.7+.6*(v+.5))+(.30 if v<0 else -.12)*(1-.5*q)+rng.normal(0,b['wild'])
            a=tang+fan;ln=b['len']*(.62+.5*rng.random())*(1-.35*q);bend=-.35*rng.random()*np.sign(fan+1e-6)
            pts=[]
            for s_ in np.linspace(0,1,7): pts.append((x+ln*s_*np.cos(a+bend*s_),y+ln*s_*np.sin(a+bend*s_)))
            if b.get('gap') and side==b.get('gapside',1):
                g0,g1=b['gap'];pts=[p for p in pts if not(g0<p[0]+(p[1]-18)*.25<g1)]
                if len(pts)<3: continue
            pp=(np.array(pts)*[K*2,-K*2]+[0,h*2-40]).round().astype(int)
            f=min(1,.35+q*5*b['fade']) if b['fade'] else 1
            cv2.polylines(im,[pp.reshape(-1,1,2)],False,int(255*f*(.7+.3*rng.random())),3 if rng.random()<.5 else 2,cv2.LINE_AA)
        im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
        out.append(im)
    return out,b
def paint(id):
    sp=get(id);tag=sp['body'];B=base(tag);t=tpl(tag);k=sp.get('skin',{});rng=np.random.default_rng(zlib.crc32(id.encode()))
    f=pickle.load(open(WORK/f'faces/{id}.pkl','rb'))
    P=B['P'];x=P[...,0];ax=np.abs(x);y=P[...,1]-t['ey'];z=P[...,2];side=np.sign(x)
    age=k.get('age',sp['macro'].get('age',0));sun=k.get('sun',.5);fr=k.get('freckles',0);rouge=k.get('blush',.5);lipc=k.get('lip',.5 if tag=='female' else .2);beard=k.get('beard',0 if tag=='female' else .4)
    front=S(5,45,z);E=eyelm(tag);ex,eyy=E[:,0].mean(),E[:,1].mean()-t['ey'];elx,ehx=E[:,0].min(),E[:,0].max()
    X=t['X'];lipv=np.maximum(B['lips'],S(9,7,(mouthring(tag)[B['tr']]*B['bc']).sum(2)));ly=(y*(lipv>.5)).sum()/(lipv>.5).sum();lw=np.percentile(ax[lipv>.5],99.5);ntip=X[np.argmax(X[:,2])];ny=ntip[1]-t['ey']
    r=np.ones((H,W));g=np.ones((H,W));b=np.ones((H,W))
    def mul(m,c):
        nonlocal r,g,b
        r=r*(1+m*(c[0]-1));g=g*(1+m*(c[1]-1));b=b*(1+m*(c[2]-1))
    # broad zones: warm mid face and ears, a cooler jaw, a lighter forehead
    cheek=G(ax-40,17)*G(y+30,17)*front;nose=G(ax,13)*G(y-ny-1,13)*S(70,100,z)
    mul(np.clip(cheek*(.35+.5*rouge)+nose*(.35+.3*sun),0,1),(1.03,.80,.78))
    mul(B['ears']*.6,(1.02,.84,.80))
    mul(G(ax,45)*G(y-45,22)*front,(1.02,1.015,.985))
    n1,n2,n3=noise(rng,70),noise(rng,22),noise(rng,5)
    v=1+.016*n1+.013*n2+.010*n3;red=.012*noise(rng,40)+.012*noise(rng,12)
    r*=v;g*=v*(1-red);b*=v*(1-red)
    # beard shadow
    jaw=S(ly+26,ly-2,y+.45*(ax-30)*(ax>30))*S(-8,28,z)*S(-128,-105,y);mous=G(y-(ly+13),7)*S(34,20,ax)*S(60,80,z);bz=np.clip(jaw*S(16,40,ax+np.maximum(0,(ly-8)-y)*1.4)+mous*.9,0,1)*(1-S(.15,.6,lipv))
    if beard: mul(bz*beard,(.86,.90,.945))
    # lips
    lm=S(.12,.75,cv2.GaussianBlur(lipv,(0,0),1.2));up=S(-1.2,1.6,y-ly)
    mul(cv2.GaussianBlur(lm,(0,0),3)*.35,(.96,.87,.87))
    col=np.array(k.get('lipcol',(.90,.60,.58) if tag=='female' else (.89,.70,.67)));c=1-(1-col)*(.55+.9*lipc)
    mul(lm,tuple(c));mul(lm*up,(.97,.94,.95));mul(lm*(1-up)*G(ax,14)*G(y-(ly-5.5),4),(1.07,1.05,1.05))
    # eyes: warm lid, crease, lash line, a little shade under
    d=np.hypot((ax-ex)/((ehx-elx)/2+3),(y-eyy)/11);lid=S(1.35,.8,d)*S(45,60,z)
    mul(lid*(.55+.25*age),(.92,.80,.79))
    dist=np.min(np.stack([np.hypot(ax-q[0],np.hypot(y-(q[1]-t['ey']),(z-q[2])*.7)) for q in E]),0)
    upl=S(-3,3,y-(eyy-.12*(ax-ex)*0));liner=k.get('liner',.55 if tag=='female' else .32)*1.35
    ll=S(3.2,.9,dist-.0)
    mul(ll*(.25+.75*upl)*min(1,liner),(.42,.36,.36))
    if k.get('shadow'): mul(S(1.5,.7,d)*S(0,5,y-eyy)*S(45,60,z)*k['shadow'],(.70,.62,.66))
    bag=G((ax-ex+3)/1.0,15)*G(y-eyy+13,5)*front;mul(bag*(.04+.4*age+k.get('tired',0)),(.92,.86,.89))
    # age spots, freckles, moles
    if fr or age>.6:
        amt=fr if fr else (age-.5)*.5;m=np.zeros((H,W),np.float32);inn=np.argwhere(B['inside']);zone=np.clip((G(ax-22,30)*G(y+28,20)+.35*G(ax,45)*G(y-42,18))*front if fr else (S(20,60,ax)*.8+G(y-50,20))*front*.6,0,1)
        c=0
        for _ in range(int(2600*amt)):
            i,j=inn[rng.integers(len(inn))]
            if rng.random()>zone[i,j]: continue
            cv2.circle(m,(int(j*8+rng.integers(8)),int(i*8+rng.integers(8))),int((6+rng.random()**2*13)*(1 if fr else 1.8)),float(.3+.6*rng.random()),-1,cv2.LINE_AA,3)
        m=cv2.GaussianBlur(m,(0,0),.8);mul(np.clip(m,0,1)*(.6+.4*fr if fr else .3),(.70,.50,.38))
    for mx,my,mr in k.get('moles',[]): mul(S(mr*1.25,mr*.7,np.hypot(x-mx,y-my))*front,(.42,.30,.27))
    # ---- relief (mm height in texture space -> normals)
    hgt=np.zeros((H,W),np.float32);ppm=W/246.*1.35
    pores=noise(rng,2.2)*.5+noise(rng,3.6)*.5;zone=np.clip(.35+.8*G(ax-22,20)*G(y+25,20)+.8*nose+.4*G(ax,40)*G(y-42,16),0,1.2)
    hgt+=(.020*pores*zone*(.7+.9*age+.3*(tag=='male')))
    lines=[]
    def crease(pts,wd,dep,mir=True,colr=.5):
        nonlocal hgt
        pts=np.array(pts,float);q=np.array([[np.interp(s_,np.linspace(0,1,len(pts)),pts[:,0]),np.interp(s_,np.linspace(0,1,len(pts)),pts[:,1])] for s_ in np.linspace(0,1,40)]);xx=ax if mir else x
        from scipy.ndimage import gaussian_filter1d
        q=np.c_[gaussian_filter1d(q[:,0],3,mode='nearest'),gaussian_filter1d(q[:,1],3,mode='nearest')]
        dd=np.full((H,W),99.,np.float32);bm=(xx>q[:,0].min()-6)&(xx<q[:,0].max()+6)&(y>q[:,1].min()-6)&(y<q[:,1].max()+6)&(z>10)
        px,py=xx[bm],y[bm];D=np.hypot(px[:,None]-q[None,:,0],py[:,None]-q[None,:,1]);i=D.argmin(1);e=np.sin(np.clip(i/39,0,1)*np.pi)**.6;dd=D.min(1)
        m=np.exp(-(dd/wd)**2)*e;hgt[bm]-=dep*m;mm=np.zeros((H,W));mm[bm]=m;mul(mm*colr*min(1,dep*3),(.80,.70,.68))
    A=max(0,age-.18)/.82
    if A>0:
        for i,yy in enumerate((38,46,54)):
            j=rng.normal(0,1.2,7);crease([(xx,yy+2*np.sin(xx/14+i)+jj) for xx,jj in zip(np.linspace(-38,38,7),j)],1.0,.34*A,False,.7*A)
        for j_,(a_,l_) in enumerate(((.42,11),(.05,13),(-.35,12),(-.72,10))): crease([(ehx+3+s_*l_*np.cos(a_),eyy+1+s_*l_*np.sin(a_)-.02*(s_*l_)**2) for s_ in np.linspace(0,1,5)],.6,.26*A,True,.8*A)
        crease([(17,ny+4),(23,ny-6),(28,ny-17),(31,ny-29)],1.4,.38*A,True,.9*A)
        crease([(lw+2,ly-2),(lw+5,ly-10),(lw+5,ly-20)],1.2,.26*A,True,.7*A)
        crease([(4.5,14),(5.5,20),(4.8,27)],.8,.28*A,True,.8*A)
        crease([(elx+3,eyy-7),(ex,eyy-13),(ehx-3,eyy-11)],.9,.18*A,True,.5*A)
    lipm=lm*(.10*np.sin(ax*4.6+.6*np.sin(y*.9)+np.sign(x)*1.3)+.05*noise(rng,3));hgt+=lipm.astype(np.float32)*.55
    # scars: raised pale line with a pink edge
    for sc in k.get('scars',[]):
        pts=np.array(sc['p'],float);q=np.array([[np.interp(s_,np.linspace(0,1,len(pts)),pts[:,0]),np.interp(s_,np.linspace(0,1,len(pts)),pts[:,1])] for s_ in np.linspace(0,1,60)]);q[:,0]+=np.interp(np.linspace(0,1,60),np.linspace(0,1,9),rng.normal(0,.35,9))
        px,py=x,y;bm=(px>q[:,0].min()-8)&(px<q[:,0].max()+8)&(py>q[:,1].min()-8)&(py<q[:,1].max()+8)&(z>10);D=np.hypot(px[bm][:,None]-q[:,0],py[bm][:,None]-q[:,1]);i=D.argmin(1);wd=sc.get('w',1.)*(.45+.55*np.sin(np.clip(i/59,.02,.98)*np.pi));dd=D.min(1)
        m=np.zeros((H,W));m[bm]=np.exp(-(dd/wd)**2);e=np.zeros((H,W));e[bm]=np.exp(-((dd-wd*1.5)/(wd*.9))**2)
        mul(np.clip(e*.6+m,0,1),(.98,.80,.77));mul(m*.8,(1.10,1.06,1.04));hgt+=(-.10*e-.16*m).astype(np.float32)
    # brows
    (br,bl),bp=brow_lines(sp,rng,tag);K=10;h=360
    cx,cyy=(ax*K).astype(np.float32),(h-20-y*K).astype(np.float32)
    m=np.where(x>0,cv2.remap(br,cx,cyy,cv2.INTER_LINEAR),cv2.remap(bl,cx,cyy,cv2.INTER_LINEAR))*(z>30);m=np.clip(m*1.05,0,1)
    soft=cv2.GaussianBlur(m,(0,0),2.2);brow=np.clip(m*.92+.30*soft,0,1)*bp.get('dark',.92);hgt+=.10*m.astype(np.float32)
    # inside of the mouth and the lid rims never show bare skin
    hs=cv2.GaussianBlur(hgt,(0,0),.6);gy,gx=np.gradient(hs);nx=-gx*ppm;nyy=gy*ppm;nz=1/np.sqrt(1+nx**2+nyy**2)
    gl=.62-.05*nose-.03*G(ax,40)*G(y-42,18)-.18*lm*(.6+.8*lipc)+.02*n2;gl=np.where(brow>.3,.75,gl)
    rgb=np.stack([r,g,b],-1)/1.25;enc=lambda c:np.where(c<=.0031308,12.92*c,1.055*np.clip(c,1e-5,None)**(1/2.4)-.055)
    A8=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8)
    im=np.dstack([A8(enc(np.clip(rgb,0,1))),A8(1-brow)]);nm=np.dstack([A8(.5+.5*nx*nz),A8(.5+.5*nyy*nz),A8(np.clip(gl,0,1))])
    return Image.fromarray(im,'RGBA'),Image.fromarray(nm,'RGB')
def one(id,out=ASSETS):
    a,n=paint(id);a.save(f'{out}/face-{id}.webp',quality=88,method=5,alpha_quality=90,exact=True);n.save(f'{out}/face-{id}-relief.webp',quality=82,method=5);return id
def stubble(out=ASSETS):
    B=base('male');t=tpl('male');P=B['P'];ax=np.abs(P[...,0]);x=P[...,0];y=P[...,1]-t['ey'];z=P[...,2];rng=np.random.default_rng(5);lv=cv2.morphologyEx(B['lips'],cv2.MORPH_CLOSE,np.ones((75,75),np.uint8));ly=(y*(B['lips']>.5)).sum()/(B['lips']>.5).sum()
    away=S(.02,.0,cv2.GaussianBlur((lv>.3).astype(np.float32),(0,0),4)-.12)
    edge=y-(ly+4+.62*(ax-34)*(ax>34))         # cheek line: from the mouth corner up to the ear
    m=S(6,-8,edge)*S(-14,2,z)*S(-122,-100,y);chin=S(ly-6,ly-12,y)*S(50,30,ax);mo=G(y-(ly+14),7.5)*S(36,24,ax)*S(55,75,z)*(.6+.4*S(1,5,ax))
    side=S(2,-10,z)*0
    c=np.clip(np.maximum(np.maximum(m*S(14,34,ax+np.maximum(0,(ly-6)-y)*1.6),chin),mo),0,1)*away
    im=np.zeros((H*4,W*4),np.uint8);inn=np.argwhere((c>.02)&B['inside'])
    for _ in range(52000):
        i,j=inn[rng.integers(len(inn))]
        if rng.random()>c[i,j]**.8: continue
        p=(int(j*4+rng.integers(4)),int(i*4+rng.integers(4)));a=np.pi/2+rng.normal(0,.5)+.012*x[i,j];l=5+6*rng.random();cv2.line(im,p,(int(p[0]+l*np.cos(a)),int(p[1]+l*np.sin(a))),int(150+105*rng.random()),2,cv2.LINE_AA)
    im=cv2.resize(im,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    o=np.clip(im*.95+.20*cv2.GaussianBlur(c.astype(np.float32),(0,0),3),0,.92);A=(o*255).astype(np.uint8);Image.fromarray(np.dstack([A]*3)).save(f'{out}/face-stubble.webp',quality=80,method=5)
if __name__=='__main__':
    if sys.argv[1:2] in([],["all"],["stubble"]): stubble()
    if sys.argv[1:2]==['stubble']: sys.exit()
    ids=[c['id'] for c in C] if sys.argv[1:2] in([],["all"]) else sys.argv[1:]
    base('male');base('female')
    if len(ids)==1: one(ids[0])
    else:
        import multiprocessing as mp
        with mp.get_context('fork').Pool(4) as p: p.map(one,ids)
