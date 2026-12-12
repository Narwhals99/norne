from math import *
from array import array
from pathlib import Path
import json,base64,sys
low='--low' in sys.argv
V,F,C=[],[],[]
def norm(p):
 l=hypot(*p) or 1
 return [v/l for v in p]
def cross(p,q):
 a,b,c=p;x,y,z=q
 return [b*z-c*y,c*x-a*z,a*y-b*x]
def interp(P,t):
 u=t*(len(P)-1);j=min(len(P)-2,int(u));u-=j
 a,b,c,d=[P[min(len(P)-1,max(0,k))] for k in (j-1,j,j+1,j+2)]
 return [y+.5*u*((z-x)+u*((2*x-5*y+4*z-w)+u*(3*y-3*z+w-x))) for x,y,z,w in zip(a,b,c,d)]
def grid(n,h,fn):
 for j in range(h+1):
  for k in range(n):
   p,c=fn(k*tau/n,j/h);i=len(V);V.append(p);C.append(c);l=i-1 if k else i+n-1
   if j:F.extend([l-n,i-n,i,l-n,i,l])
def horn(P,n=14,h=18,flute=.05,rib=0):
 prev=[0,0,1] if abs(P[-1][2]-P[0][2])<abs(P[-1][1]-P[0][1]) else [0,1,0]
 def point(a,t):
  nonlocal prev
  x,y,z,r,w,b=interp(P,t)
  if a==0:
   d=norm([i-j for i,j in zip(interp(P,min(1,t+.001))[:3],interp(P,max(0,t-.001))[:3])]);u=norm(cross(prev,d));prev=cross(d,u);point.axes=(u,prev)
  u,v=point.axes
  phase=(t*rib+.19)%1
  joint=exp(-((phase-.46)/.092)**2) if rib else 0
  ridge=exp(-((phase-.32)/.108)**2) if rib else 0
  f=1+flute*cos(a*3)+.127*ridge-.135*joint
  return [q+f*(max(.08,r)*cos(a)*i+max(.08,w)*sin(a)*j) for q,i,j in zip([x,y,z],u,v)],max(.05,b*((.87+.16*cos(a*4+t*3)+.084*cos(15*a+t*7))*(1+.54*ridge-.87*joint)))
 grid(7 if low else n,max(10,round(h*.42)) if low else h,point)
def encode(seq,fmt='H'):
 return base64.b64encode(array(fmt,seq)).decode()
def data():
 return dict(pos=encode([round(x*20) for p in V for x in p],'h'),idx=encode(F),q=20000,tone=encode([max(3,min(255,round(c*96))) for c in C],'B'))

head=json.loads(Path('cranium-low.json' if low else 'cranium.json').read_text())
# Antennae bend forward over the jaw and flare out to frame the face.
for s in [-1,1]:
 def grow(points,**kw):
  horn([[s*x,*p] for x,*p in points],**kw)
 grow([[28,83,-16,10,11,.37],[36,104,-2,9,9,1.27],[49,135,24,7,7,.78],
       [69,169,58,5.7,5.7,1.17],[97,194,99,5,5,.74],[123,204,143,4.4,4.4,1.14],
       [149,198,186,4,4,.84],[171,176,223,3.7,3.7,1.19],[187,139,251,3.4,3.4,.79],
       [196,92,271,3,3,.97],[197,63,279,2.3,2.3,.55],[195,48,282,.17,.2,.31]],n=13,h=252,rib=24,flute=.019)
 # Short proximal incisors beneath the lip, long opposing cheek hooks and
 # forked, ribbed feelers descending in three distinct arcs on either side.
 grow([[17,-13,73,10,10,.23],[19,-29,84,8,8,1.39],[17,-46,94,6,6,.96],[15,-60,91,4.5,4,.59],[10,-74,81,.1,.1,.11]],h=48,rib=2)
 grow([[35,-8,39,12,13,.3],[41,-21,56,11,10,1.26],[46,-42,71,8.4,9,.72],[46,-64,83,7,7,1.05],
       [42,-84,89,5.8,5.1,.84],[34,-99,90,3.8,3.7,.55],[21,-109,78,.1,.15,.15]],h=76,rib=4)
 grow([[49,5,1,11,13,.55],[58,-5,12,12,11,1.42],[69,-23,22,10,10,.72],[76,-44,31,8.1,8,1.24],
       [78,-62,42,6,6,.68],[74,-80,50,4,4,.47],[60,-89,59,.1,.1,.16]],n=16,h=73,rib=5)
 grow([[66,17,-32,11,12,.32],[77,9,-28,11,11,1.16],[89,-6,-20,9,9,.72],[96,-27,-14,7,7,1.31],
       [98,-46,-6,5,5,.73],[94,-61,3,2.7,2.7,.46],[85,-67,14,.1,.1,.18]],n=14,h=64,rib=4)
 grow([[31,-14,22,6,7,.46],[34,-24,25,7,7,.99],[31,-45,33,5,5,.6],[22,-59,40,.12,.12,.16]],h=29,rib=2)

head['beak']=data()
Path('longjaw-head-low.json' if low else 'longjaw-head.json').write_text(json.dumps(head,separators=(',',':')))
