"""Generate diffuse skin variation and the tintable brow mask in neutral face space."""
import numpy as np
from pathlib import Path as P
import json,sys
root = P(__file__).resolve().parent
output = P(sys.argv[1])
data = json.loads((root / "landmarks.json").read_text("utf8"))
styles = json.loads((root / "styles.json").read_text("utf8"))

def run(name, family=''):
 rng=np.random.default_rng(171+list(styles).index(name))
 info=data[name];female=name.startswith('fc-');rogue=name=='md-scoundrel'
 radius,rise,arch,thick,sun,age,freckles,lift,jaw,cheek,nose,beard=styles[name]
 elf=family=='elf'
 if family:
  age*=.46 if elf else .76
  freckles=(.02+.30*freckles) if elf else min(.95,.42+.7*freckles)
  beard*=.07 if elf else .41
 ex,ey,_=info['eye'];l,r=info['range']
 W,H=768,832
 xx=(np.arange(W,dtype='f')+.5)/4-96;yy=(np.arange(H,dtype='f')+.5)/4-88
 X=xx[None,:];Y=yy[:,None];x=np.abs(X);y=Y
 def g(d,w):return np.exp(-np.square(d/w))
 def S(a,b,v):
  t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
 def noise(k):
  a=rng.normal(0,1,(H//k+2,W//k+2)).astype('f')
  index=np.arange(W)/k;i=index.astype(int);w=S(0,1,index-i).astype('f')
  b=a[:,i]*(1-w)+a[:,i+1]*w
  index=np.arange(H)/k;i=index.astype(int);w=S(0,1,index-i).astype('f')[:,None]
  return b[i]*(1-w)+b[i+1]*w
 def at(x0,y0,w,h):return g(x-x0,w)*g(y-y0,h)
 P1=noise(1);P2=noise(3);P3=noise(6);P4=noise(15);P5=noise(39)
 pores=.016*P1+.017*P2+.012*P3+.012*P4+.012*P5
 C=np.ones((H,W,3),dtype='f')
 def glaze(a,c):
  for j,k in enumerate(c):C[:,:,j]*=1+a*(k-1)
 def shade(a,f):glaze(a,[f]*3)
 # Cool temples, warm capillary zones, pale high planes and reflected cheek light.
 glaze(g(x,81)*g(y-16,89),(1.031,.973,.966))
 glaze(at(57,47,17,26),(.851,.825,.884))
 glaze(at(43,9,28,23)*(.186+.24*sun+.076*P5+.039*P4),(1.077,.70,.71))
 glaze(at(19,-6,18,13)*(.34+.14*sun+.04*P4),(1.056,.75,.73))
 glaze(at(6,2,15,12),(.995,.922,.91))
 glaze(at(4,35,6.7,25),(1.046,1.043,1.062))
 glaze(at(42,18+.21*(x-35),17,6.6),(1.12,1.09,1.06))
 glaze(at(48,-18+.51*(x-44),15,10),(.93,.86,.84) if family else (.859,.778,.739))
 if family:
  # Swept malar highlight on elves, rounder flushed apples on half-elves.
  blush=at(46,10+.41*(x-43),21,10) if elf else at(38,6,23,15)
  glaze(blush*(.52 if female else .25)*(1+.12*P4+.07*P3),(1.08,.87,.91) if elf else (1.14,.81,.79))
  glaze(at(44,18+.28*(x-39),15,5),(1.09,1.07,1.09))
  glaze(at(4,20,4.8,19),(1.12,1.095,1.09))
 glaze(at(19,75,24,20),(1.067,1.046,1.015))
 glaze(at(55,61,22,18),(.966,.92,.91))
 # Directional orbital creases, tear duct and the waterline track the actual socket.
 def across(vals):return np.interp(x,np.linspace(l,r,len(vals)),vals).astype('f')
 low,high=across(info['lo']),across(info['hi'])
 L=S(l-2,l+1.1,x)*S(r+2,r-1.5,x)
 t=np.clip((x-l)/(r-l),0,1)
 orbit=at(ex,ey+2,24,13.8)
 glaze(orbit,(.76,.61,.60))
 glaze(at(16,ey+2,8.0,14),(.8,.67,.626))
 glaze(at(35,ey-9.4,18,7)*(.63+.49*age),(.841,.823,.924))
 glaze(g(y-low+4.5,3)*L,(.982,1.036,1.059))
 bag=g(y-(low-7.6-4.6*t),1.15+age)*L
 glaze(bag*(.03+age*.43),(.74,.61,.613))
 glaze(g(y-(low-7-4.6*t)+2.6,1.6)*L*(.09+age*.49),(1.15,1.12,1.11))
 fold=high+2.28+2.7*np.sin(t*3.1)+1.15*t
 glaze(g(y-fold,1.09)*L,(.64,.52,.47))
 glaze(g(y-high-2.46,1.6)*L,(1.25,1.18,1.139))
 glaze(g(y-high,1.24 if female else .94)*L,(.045,.031,.02))
 glaze(g(y-high+1.24,1.5)*L,(.17,.10,.083))
 # Fine strokes sweep outwards from the upper lid.
 lashline=(.9 if female else .57)*S(.13,.72,t)*L
 lash= g(y-high-.76,1.27)*lashline
 shade(lash,.18)
 shade(g(y-high-1.21,1.45)*lashline*np.maximum(0,np.cos(5.1*x-2.4*(y-high))),.31)
 shade(g(y-low-.71,.82)*L,.49)
 glaze(g(y-low,1.05)*L,(.67,.521,.47))
 glaze(g(y-low+1.26,.66)*L,(1.15,1.116,1.126))
 glaze(at(l+1,low,3,2.1),(.98,.58,.61))
 glaze(at(r,high,4.1,1.9),(.52,.35,.328))
 if family:
  # The line continues the upper rim beyond the last measured lid sample.
  wing=(12 if elf else 8) if female else (7 if elf else 4)
  d=x-r
  root=info['hi'][-1]
  k=S(-6,-1,d)*S(wing,2,d)
  tip=root+.55*d+.016*d*d
  glaze(g(y-tip,1.76)*k,(.024,.018,.021))
  glaze(g(y-tip-.65,1.13)*k,(.10,.045,.07))
  glaze(g(y-high-.7,1.32 if female else 1.05)*L,(.11,.05,.065))
  shade(g(y-high-.88,2.27)*L*S(.32,.89,t),.22 if female else .53)
  glaze(g(y-low+1.98,1.9)*L,(.84,.70,.69))
  glaze(at(ex+1,ey-5,22,7),(.88,.83,.82))
  glaze(at(l+1,low-.3,1.45,.73),(1.78,1.82,1.72))
  glaze(at(ex+5,ey+9,18,7),(.84,.71,.73))
  if female:
   for j in range(11):
    u0=r-16+j*1.45
    h0=np.interp(u0,np.linspace(l,r,len(info['hi'])),info['hi'])
    dx=x-u0
    length=2+.31*j
    shade(g(y-h0-.15-.33*dx-.076*dx**2,.65)*S(-1,0,dx)*S(length,0,dx),.06)
 for j in range(3):
  q=y-(info['lo'][-1]+(x-r)*(.31-.33*j)+1.3-2.6*j)
  u=g(x-r-5,7)*g(q,.71+.32*age)
  shade(u*(.16+age*.7),.53)
  shade(g(q+1.44,1.2)*g(x-r-5,7)*age,1.15)
 # Nasal sidewall, alar fold, philtrum.
 glaze(at(11,17,6.3,14),(.84,.751,.736))
 glaze(at(2.8,2.8,5,3.2),(1.20,1.13,1.116))
 glaze(at(10,-8.9,6,3.5),(.795,.726,.715))
 glaze(at(16,-6,3.1,6.5),(.90,.78,.74))
 shadow=g(x-(16.5+.65*(-y-8)-.006*(-y-8)**2),1.6+age*1.4)*g(y+19,14)
 shade(shadow*(.17+.64*age),.56)
 glaze(at(0,-16.9,2.3,6.1),(.939,.854,.801))
 glaze(at(4.1,-17.3,1.65,6.5),(1.106,1.083,1.062))
 # Faint, irregular beard shadow under the lower lip and jaw.
 if beard:
  a=S(-6,-31,y-.18*x)*S(16,52,x)+S(-31,-54,y)*g(x,55)
  a=np.minimum(1,a+g(y+23.8,7)*g(x-12,16)*.71+.44*at(28,-39,13,13))
  grain=np.clip(P1*.8+P2*.4+.45,0,2.6)
  glaze(a*beard*(.92+.34*grain+.07*P4),(.452,.538,.619))
 # Lip contour measured at the duplicated mouth edge for each sculpt.
 w=info['width'];u=np.clip(x/w,0,1)
 line=np.interp(x,np.linspace(0,w,len(info['mouth'])),info['mouth']).astype('f')
 v=y-line
 cupid=(6.8 if female else 5.65)+.89*g(x-6.2,3.7)-.66*g(x,3.5)
 a=cupid*(1-u**1.93)**.85
 b=(8.25 if female else 7.18)*(1-u**2)**.93
 if family:
  a=((7.48 if female else 6.62)+.82*g(x-6.4,4.3)-.59*g(x,4))*(1-u**1.98)**.9
  b=(9.0 if female else 8.68)*(1-u**2.12)**1.03
 edge=S(w+1,w-1.6,x)
 mouth=S(-b-1.25,-b+1.18,v)*S(a+1.4,a-1.45,v)*edge
 lip=mouth*(1+.042*P3+.057*P2+.049*P1)
 if family:
  # Taper the natural pigment at the corners and catch light on the
  # centre of the lower lip. Keep the bow legible at phone scale.
  mouth=S(-b-1.32,-b+1.36,v)*S(a+1.06,a-1.12,v)*edge
  pigment=mouth*(1+.027*P3+.045*P2+.031*P1)
  glaze(pigment,(.89,.41,.464) if female else (.89,.499,.521))
  glaze(g(v-.54*a,3.9)*mouth,(1.075,1.055,1.06))
  shade(g(v+.48*b,4.2)*mouth,.73)
  shade(g(v+.53*b,1.86)*g(x,11.5)*mouth,1.42)
  shade(g(v+.49*b,.82)*g(X+3.8,4.6)*mouth,1.31)
  shade(g(v-a-.73,1.06)*g(x-6,6),1.18)
  shade(g(v+b+1.64,2.5)*g(x,15)*edge,.83)
  glaze(g(v,1.28)*edge,(.685,.49,.46))
  shade(g(v,.69)*edge,.62)
  shade(at(w-.84,line,3.6,2.32),.77)
 else:
  glaze(lip,(.937,.537,.556) if female else (.941,.73,.738))
  glaze(lip*S(-1,2,v),(1.15,1.074,1.084))
  shade(g(v+.44*b,3.8)*mouth,.726)
  shade(g(v+1.55,1.42)*mouth,.74)
  shade(g(v-a-1.25,.9)*edge*g(x-8,9),1.11)
  shade(g(v+b+1.84,2.43)*edge*g(x,18),.743)
  glaze(g(v+.19,1.04)*edge,(.67,.491,.466))
  glaze(g(v,.51)*edge,(.661,.472,.421))
  shade(at(w-.33,line,3.5,2.25),.615)
  shade(at(w+2,line-2.4,1.88,2.58),.858)
 glaze(at(1,-59,14,5.8),(1.07,1.027,.997))
 # Age, sun and the individual scar paths.
 for i in range(3):
  q=y-(74+i*9-.0019*(x-14)**2+.68*np.sin(.145*X+.52*i)+.15*P4)
  length=g(x-9,28-3*i)
  shade(g(q,1.0)*length*age**1.83,.65)
  shade(g(q-1.45,1.4)*length*age**1.6,1.16)
 q=x-(5.4+.29*(y-ey-12)+.35*np.sin(y*.51))
 shade(g(q,1.35)*g(y-ey-15,8.4)*age,.568)
 shade(g(q-1.85,1.6)*g(y-ey-15,9.5)*age,1.13)
 haze=g(x-30,25)*g(y-11,10)+.5*at(10,11,10,8)
 specks=np.clip((P2*.8+P1*.24+P3*.52-1.1)*1.9,0,1)
 glaze(specks*freckles*haze,(.56,.39,.34))
 for i in range(int(170*freckles**1.8)):
  cx=rng.normal(0,34);cy=rng.normal(12+.04*cx,7.4);size=rng.uniform(.26,1.03)
  ix=round((cx+96)*4);iy=round((cy+88)*4)
  if ix<14 or ix>=W-14 or iy<14 or iy>=H-14:continue
  q=g(X[:,ix-12:ix+13]-cx,size)*g(Y[iy-12:iy+13]-cy,size*.8)
  C[iy-12:iy+13,ix-12:ix+13]*=1-q[:,:,None]*rng.uniform(.09,.45)*np.array([.8,1,1.12])
 if name in ('brawler','fc-veteran','md-scoundrel','fc-inquisitor'):
  sign=1 if name in ('fc-veteran','brawler')else -1
  scar=sign*X-(41+.208*(y-43)+.63*np.sin(y*.24)+.2*P3)
  extent=S(-2,13,y)*S(72,62,y)*(1-.8*L*g(y-ey,7))
  if name=='md-scoundrel':extent*=S(32,23,y)
  if name=='fc-inquisitor':extent*=S(44,53,y)*.76
  glaze(g(scar,2.7)*extent,(1,.63,.62))
  shade(g(scar-.62,.68)*extent,.58);glaze(g(scar+1,.84)*extent,(1.5,1.71,1.75))
 fade=S(85,62,x)*S(119,86,y)*S(-82,-54,y)
 C=1+((C*(1+pores[:,:,None]*(.77 if elf else 1)))-1)*fade[:,:,None]
 # A tapering set of overlapping strokes for the two brows. Alpha controls the
 # hair swatch independently of the complexion.
 brow=np.zeros_like(P1)
 for side in [-1,1]:
  inner=13 if female else 10.9
  outer=60 if female else 59
  if family:
   inner=11 if female else 9
   outer=62 if female and elf else 59
  div=outer-inner
  asym=side*(2.82 if rogue or name in ("sunny","fc-spark") else 1.16)
  def path(q):
   if family:
    h=(13.25 if female else 10.4)+.46*(rise-(18 if female else 16))
    swing=((13.4 if female else 10.7)*q-1.4*q**4) if elf else (7.5*q-6.8*q**4)
    return ey+h+swing+(.57*arch+.7)*np.sin(3.22*q)+asym*.54*(1-q*.6)
   return ey+rise-(5.15 if not female else 4.03)+(arch+1.0)*np.sin(2.46*q)-3.4*q**4+1.41*q+asym*(1-.49*q)+(.72 if female else .32)*q
  def radius(q):
   if family:
    return (thick*.22+(1.79 if female else 2.54))*(1-.96*q**1.67)*(.57+.43*S(0,.23,q))
   return thick*.52*(1-.71*q**2.48)*(.49+.51*S(-.01,.2,q))
  v=np.clip((side*X-inner)/div,0,1)
  dist=Y-path(v)
  a=S(inner-1.2,inner+6,side*X)*S(outer+1,outer-8,side*X)
  shade(g(dist,6)*a,.815)
  brow+=g(dist,radius(v)*.95)*a*.79
  for j in range(int(45*thick)):
   t0=rng.uniform(.024,.95);dt=rng.uniform(.065,.26)*(.38+.62*S(0,.34,t0))
   q0=max(.001,t0);q1=min(1.04,t0+dt)
   off=rng.uniform(-1.2,.93)
   a0=path(q0)+radius(q0)*off-1.3*g(t0,.32)
   a1=path(q1)+radius(q1)*(.69*off+.12)+1.32*g(t0,.46)-.26*t0
   x0=side*(inner+q0*div);x1=side*(inner+q1*div)
   w0=rng.uniform(.20,.52)
   i0=max(0,int((min(x0,x1)+94)*4));i1=min(W,int((max(x0,x1)+98)*4))
   j0=max(0,int((min(a0,a1)+86)*4));j1=min(H,int((max(a0,a1)+92)*4))
   dx=X[:,i0:i1]-x0;dy=Y[j0:j1]-a0
   vx=x1-x0;vy=a1-a0;u=np.clip((dx*vx+dy*vy)/(vx*vx+vy*vy+.0001),0,1)
   curve=np.hypot(dx-u*vx,dy-u*vy-.57*np.sin(u*np.pi))
   h=g(curve,w0*(1.14-.73*u))*rng.uniform(.43,.98)
   b0=brow[j0:j1,i0:i1];b0+=h*(1-b0)
 if name in ('brawler','fc-veteran','fc-inquisitor'):
  brow*=1-.85*g(scar,1.85)
 out=np.empty((H,W,4),dtype='uint8')
 out[:,:,:3]=np.clip(np.round(255*(1.055*np.maximum(0,.7084*C)**(1/2.4)-.055)),0,255)
 out[:,:,3]=np.clip(np.round(255*(1-(.931 if female else .969)*brow)),1,255)
 key=(family+'-' if family else '')+name
 out.tofile(output / (key + '.rgba'))
 print(key,flush=True)
for name in data:
    for family in ('','elf','half-elf'):
        run(name,family)

