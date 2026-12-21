"""Template head per body: topology, texture layout, skin weights, seam and the old-head cage for beards. -> cache/tpl-<tag>.pkl"""
from fit2 import *
import pickle, heapq
def quads_to_tris(F): return np.array([t for f in F for t in ((f[0][0],f[1][0],f[2][0]),(f[0][0],f[2][0],f[3][0]))])
def bary_on(U,T,Q):
    d,i,c=igl.point_mesh_squared_distance(Q,U,T)
    a,b,cc=U[T[i,0]],U[T[i,1]],U[T[i,2]]
    w=igl.barycentric_coordinates(c,a,b,cc) if hasattr(igl,'barycentric_coordinates') else igl.barycentric_coordinates_tri(c,a,b,cc)
    return T[i],np.clip(w,0,1)/np.clip(w,0,1).sum(1,keepdims=True),c
def template(tag):
    r=build(tag);O=r['O'];P=r['full'].copy();sy=r['sy'];ey=r['ey']
    gap=6.
    F=[f for f in r['F'] if (P[[q[0] for q in f]][:,1]-sy(P[[q[0] for q in f]])).min()>gap*.6 and np.abs(P[[q[0] for q in f]][:,0]).max()<95]
    # biggest connected piece
    T=quads_to_tris(F)
    adj=sp.coo_matrix((np.ones(len(T)*3),(np.r_[T[:,0],T[:,1],T[:,2]],np.r_[T[:,1],T[:,2],T[:,0]])),shape=(len(P),)*2)
    _,lab=sp.csgraph.connected_components(adj,directed=False);big=np.bincount(lab[T[:,0]]).argmax();T=T[lab[T[:,0]]==big]
    ids=np.unique(T);m=-np.ones(len(P),int);m[ids]=np.arange(len(ids));T=m[T];X=P[ids]
    lps=loop(T);neck=min(lps,key=lambda l:X[l][:,1].mean());print(tag,'loops',[(len(l),X[l].mean(0).round(0).tolist()) for l in lps],'v',len(X),'t',len(T))
    # lay the cut edge on the old neck, a few mm over the seam
    for it in range(6):
        for i in neck: X[i,1]=.4*X[i,1]+.6*(sy(X[i])+gap)
        X[neck]=closest(O,X[neck])[0]
    # zipper to the body's own seam vertices
    L=r['L'];sv=O['U'][L];n0=len(X);X=np.vstack([X,sv]);seam=np.arange(n0,n0+len(sv))
    ang=lambda p:np.arctan2(p[:,0],p[:,2]+35)
    A=list(neck);B=list(seam)
    def order(l):
        l=list(l);a=ang(X[l]);k=int(np.argmin(a));l=l[k:]+l[:k];a=ang(X[l])
        if (np.diff(a)<0).mean()>.5: l=[l[0]]+l[1:][::-1]
        return l
    A=order(A);B=order(B);a=ang(X[A]);b=ang(X[B]);Z=[];i=j=0;na,nb=len(A),len(B)
    while i<na or j<nb:
        ai,bj=A[i%na],B[j%nb];nxa=a[(i+1)%na]+(2*np.pi if i+1>=na else 0);nxb=b[(j+1)%nb]+(2*np.pi if j+1>=nb else 0)
        if j>=nb or (i<na and nxa<=nxb): Z.append((ai,A[(i+1)%na],bj));i+=1
        else: Z.append((ai,B[(j+1)%nb],bj));j+=1
    Z=np.array(Z)
    # outward facing
    c=X[Z].mean(1);nn=np.cross(X[Z[:,1]]-X[Z[:,0]],X[Z[:,2]]-X[Z[:,0]]);out=c-np.array([0,0,-35])*[1,0,1]-c*[0,1,0]
    if (np.einsum('ij,ij->i',nn,out)<0).mean()>.5: Z=Z[:,::-1]
    T=np.vstack([T,Z]);print(' final loops',[len(l) for l in loop(T)])
    vm=np.r_[ids,-np.ones(len(seam),int)]
    # ---- weights and body-shape morphs from the old head (seam: exact)
    o=O['o'];tri,w,_=bary_on(O['U'],O['T'],X)
    bones=['neck_01','Head','clavicle_l','clavicle_r','spine_03'];W0=np.zeros((len(O['U']),5))
    for k,fi in enumerate(O['first']):
        for bn,v in o['w'][fi].items(): W0[k,bones.index(bn)]=v
    Wt=(W0[tri]*w[...,None]).sum(1)
    for k,s in enumerate(seam): Wt[s]=W0[L[k]]
    MO={}
    for k,v in o['morph'].items():
        d=np.array(v).reshape(-1,3)[O['first']]*1000;D=(d[tri]*w[...,None]).sum(1)
        for q,s in enumerate(seam): D[s]=d[L[q]]
        MO[k]=D
    seamN=np.array([O['N'][O['first'][k]] for k in L])
    return dict(tag=tag,X=X,T=T,vm=vm,seam=seam,seamN=seamN,neck=np.array(neck),W=Wt,bones=bones,morph=MO,ey=ey,full=P,r={k:r[k] for k in('ear','eye')},wsnap=(lambda a:np.r_[a,np.ones(len(seam))])(dict(zip(r['ids'],r['wsnap'])) and np.array([dict(zip(r['ids'],r['wsnap']))[i] for i in ids])))
def layout(t):
    """Texture layout: open the head down the back, flatten it, give the features more room."""
    X,T=t['X'],t['T'];n=len(X);ey=t['ey']
    # path down the back
    adj={}
    for a,b in np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]): adj.setdefault(a,set()).add(b);adj.setdefault(b,set()).add(a)
    crown=int(np.argmin(np.linalg.norm(X-[0,X[:,1].max(),-20],axis=1)));goal=int(t['seam'][np.argmin(X[t['seam']][:,2]+np.abs(X[t['seam']][:,0])*.01)])
    D={crown:0};pr={};q=[(0,crown)]
    while q:
        d,i=heapq.heappop(q)
        if i==goal:break
        if d>D[i]:continue
        for j in adj[i]:
            nd=d+np.linalg.norm(X[i]-X[j])+4*(abs(X[i,0])+abs(X[j,0]))
            if nd<D.get(j,1e9): D[j]=nd;pr[j]=i;heapq.heappush(q,(nd,j))
    path=[goal]
    while path[-1]!=crown: path.append(pr[path[-1]])
    path=path[::-1]                          # crown .. seam
    # faces on the +x side of the path get copies of the path vertices (except the crown)
    pe={}
    P2=list(range(n));T2=T.copy();dup={}
    pidx={v:k for k,v in enumerate(path)}
    # face adjacency flood across non-path edges among faces touching the path
    edge={}
    for fi,f in enumerate(T):
        for a,b in((f[0],f[1]),(f[1],f[2]),(f[2],f[0])): edge[(a,b)]=fi
    onpath=lambda a,b:a in pidx and b in pidx and abs(pidx[a]-pidx[b])==1
    left=set();st=[edge[(path[k],path[k+1])] for k in range(len(path)-1) if (path[k],path[k+1]) in edge]
    ps=set(path[1:])
    while st:
        fi=st.pop()
        if fi in left: continue
        left.add(fi);f=T[fi]
        for a,b in((f[0],f[1]),(f[1],f[2]),(f[2],f[0])):
            if onpath(a,b): continue
            g=edge.get((b,a))
            if g is None or g in left: continue
            if (a in ps or b in ps) : st.append(g)
    src=list(range(n))
    for fi in left:
        for k in range(3):
            v=T[fi,k]
            if v in ps:
                if v not in dup: dup[v]=len(src);src.append(v)
                T2[fi,k]=dup[v]
    src=np.array(src);Y=X[src]
    lps=loop(T2);outer=max(lps,key=lambda l:len(set(l)&set(dup.values()))*1000+len(l));print(' cut',len(path),'dups',len(dup),'loops',[len(l) for l in lps])
    fill=[]
    m=len(Y);YY=Y
    for l in lps:
        if l is outer: continue
        c=len(YY);YY=np.vstack([YY,YY[l].mean(0)]);fill+=[(l[(k+1)%len(l)],l[k],c) for k in range(len(l))]
    TT=np.vstack([T2,np.array(fill)]) if fill else T2
    # start: Tutte
    bp=np.r_[0,np.cumsum(np.linalg.norm(np.diff(YY[outer],axis=0),axis=1))];per=bp[-1]+np.linalg.norm(YY[outer[-1]]-YY[outer[0]]);th=2*np.pi*bp/per
    bc=np.c_[np.cos(th),np.sin(th)]*200;N=len(YY)
    I=np.r_[TT[:,0],TT[:,1],TT[:,2]];J=np.r_[TT[:,1],TT[:,2],TT[:,0]];A=sp.coo_matrix((np.ones(len(I)),(I,J)),shape=(N,N)).tocsr();A=((A+A.T)>0).astype(float)
    Lp=sp.diags(np.asarray(A.sum(1)).ravel())-A;inn=np.setdiff1d(np.arange(N),outer);U=np.zeros((N,2));U[outer]=bc
    U[inn]=sp.linalg.spsolve(Lp[inn][:,inn].tocsc(),-(Lp[inn][:,outer]@bc))
    # room: features big, scalp small.  Scale the target surface per triangle through a warped copy of the mesh
    c=YY[TT].mean(1);x,y,z=np.abs(c[:,0]),c[:,1]-ey,c[:,2]
    G=lambda a,w:np.exp(-(a/w)**2)
    face=S(-5,35,z)*S(85,45,y)*S(-135,-95,y)
    k=.33+.67*face+.75*G(x-30,24)*G(y-6,20)*face+.7*G(x,30)*G(y+72,18)*face+.25*G(x,16)*G(y+40,16)*face
    earc=X[t['vm']>=0][0]
    k=np.maximum(k,.75*S(70,76,x)*S(-75,-60,y)*S(40,28,y)*S(-45,-35,z)*S(20,8,z))
    # local/global with scaled reference triangles, log-ish weight by SLIM is not available for scaled refs, so symmetric Dirichlet via own ARAP with area weights
    e1=YY[TT[:,1]]-YY[TT[:,0]];e2=YY[TT[:,2]]-YY[TT[:,0]];l1=np.linalg.norm(e1,axis=1);px=np.einsum('ij,ij->i',e2,e1)/l1;py=np.linalg.norm(np.cross(e1,e2),axis=1)/l1
    ref=np.stack([np.zeros((len(TT),2)),np.c_[l1,0*l1],np.c_[px,py]],1)*k[:,None,None]
    area=np.maximum(ref[:,1,0]*ref[:,2,1]/2,1e-3)
    cot=np.zeros((len(TT),3))
    for i in range(3):
        a,b,cc=ref[:,i],ref[:,(i+1)%3],ref[:,(i+2)%3];u,v=b-a,cc-a;cr=np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0]);cot[:,i]=np.clip((u*v).sum(1)/np.maximum(cr,1e-6),.05,8)
    I=[];J=[];W=[]
    for i in range(3): a,b=TT[:,(i+1)%3],TT[:,(i+2)%3];I+=[a,b];J+=[b,a];W+=[cot[:,i],cot[:,i]]
    I=np.concatenate(I);J=np.concatenate(J);W=np.concatenate(W);A=sp.coo_matrix((W,(I,J)),shape=(N,N)).tocsr();Lp=(sp.diags(np.asarray(A.sum(1)).ravel())-A+1e-9*sp.eye(N)).tocsc();sol=sp.linalg.splu(Lp)
    sgn=np.sign(np.median((U[TT[:,1]]-U[TT[:,0]])[:,0]*(U[TT[:,2]]-U[TT[:,0]])[:,1]-(U[TT[:,1]]-U[TT[:,0]])[:,1]*(U[TT[:,2]]-U[TT[:,0]])[:,0]))
    if sgn<0: U[:,0]*=-1
    for it in range(220):
        C=np.zeros((len(TT),2,2))
        for i in range(3):
            a,b=(i+1)%3,(i+2)%3;C+=cot[:,i,None,None]*np.einsum('ij,ik->ijk',U[TT[:,b]]-U[TT[:,a]],ref[:,b]-ref[:,a])
        u,s,vt=np.linalg.svd(C);d=np.sign(np.linalg.det(u@vt));u[:,:,1]*=d[:,None];R=u@vt
        rhs=np.zeros((N,2))
        for i in range(3):
            a,b=(i+1)%3,(i+2)%3;v=cot[:,i,None]*np.einsum('ijk,ik->ij',R,ref[:,b]-ref[:,a]);np.add.at(rhs,TT[:,b],v);np.add.at(rhs,TT[:,a],-v)
        U=sol.solve(rhs)
    U=U[:len(Y)];ar=lambda U,T:((U[T[:,1]]-U[T[:,0]])[:,0]*(U[T[:,2]]-U[T[:,0]])[:,1]-(U[T[:,1]]-U[T[:,0]])[:,1]*(U[T[:,2]]-U[T[:,0]])[:,0])/2
    a=ar(U,T2);print(' flipped',(a<=0).sum(),'of',len(T2))
    # upright
    f=np.argmin(np.linalg.norm(Y-[0,ey+45,95],axis=1));g=np.argmin(np.linalg.norm(Y-[0,ey-110,90],axis=1));v=U[f]-U[g];an=np.pi/2-np.arctan2(v[1],v[0]);R=np.array([[np.cos(an),-np.sin(an)],[np.sin(an),np.cos(an)]]);U=U@R.T
    lo,hi=U.min(0),U.max(0);t.update(src=src,Tuv=T2,flat=U,flip=np.where(a<=0)[0]);print(' size mm',hi-lo)
    return t
if __name__=='__main__':
    for g in('male','female'):
        t=layout(template(g));pickle.dump(t,open(f'cache/tpl-{g}.pkl','wb'))
    import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt
    fig,ax=plt.subplots(1,2,figsize=(24,14))
    for a,g in zip(ax,('male','female')):
        t=pickle.load(open(f'cache/tpl-{g}.pkl','rb'));a.triplot(t['flat'][:,0],t['flat'][:,1],t['Tuv'],lw=.35,color='k')
        if len(t['flip']): c=t['flat'][t['Tuv'][t['flip']]].mean(1);a.plot(c[:,0],c[:,1],'r.',ms=4)
        a.set_aspect('equal')
    plt.tight_layout();plt.savefig('out/uv2.png',dpi=80)
