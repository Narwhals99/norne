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
  f=1+flute*cos(a*3)+.089*ridge-.137*joint
  return [q+f*(max(.08,r)*cos(a)*i+max(.08,w)*sin(a)*j) for q,i,j in zip([x,y,z],u,v)],max(.05,b*((.87+.16*cos(a*4+t*3)+.084*cos(15*a+t*7))*(1+.54*ridge-.87*joint)))
 grid(7 if low else n,max(10,round(h*.42)) if low else h,point)
def encode(seq,fmt='H'):
 return base64.b64encode(array(fmt,seq)).decode()
def data():
 return dict(pos=encode([round(x*20) for p in V for x in p],'h'),idx=encode(F),q=20000,tone=encode([max(3,min(255,round(c*96))) for c in C],'B'))

head=json.loads(Path('cranium-low.json' if low else 'cranium.json').read_text())
# Paired flagella spring from the sockets on the crown. Ribbing follows each
# curved section, with a darker distal tip on the heavy lower mandibles.
for s in [-1,1]:
 def grow(points,**kw):
  horn([[s*x,*p] for x,*p in points],**kw)
 # Long feelers, drawn into a high elbow before they curve back down.
 grow([[24,82,-34,10,10,.41],[33,109,-34,7.7,7.7,1.31],[57,164,-29,5.0,5.0,.85],
       [94,218,-27,4.2,4.2,.6],[124,245,-30,3.9,3.9,1.48],[154,245,-38,3.5,3.5,.75],
       [213,212,-60,3,3,.62],[258,145,-84,2.6,2.6,.91],[273,78,-95,1.7,1.7,.49],[272,48,-93,.25,.25,.18]],n=12,h=239,rib=24)
 # The upper and lower jaws emerge underneath the central mask.
 grow([[30,-4,1,12,11,.23],[35,-18,14,11,10,.92],[38,-37,23,8,8,.65],[38,-53,29,7,6,1.42],
       [33,-74,34,5,4.5,.74],[24,-94,33,2,2,.32],[18,-103,28,.1,.1,.09]],h=58,rib=4)
 grow([[10,2,24,7,7,.51],[13,-13,29,6,6,1.34],[12,-30,33,4.5,4.5,.88],[6,-47,29,.1,.1,.14]],h=34,rib=2)
 grow([[52,18,-39,11,11,.24],[65,2,-26,8.5,9,1.14],[73,-11,-18,7,7,.74],[75,-24,-13,4,4,.58],[77,-38,-11,.2,.2,.15]],h=40,rib=3)
 grow([[41,11,-18,8,7,.7],[47,-2,-10,6,6,.83],[54,-20,-9,.1,.1,.16]],h=28,rib=2)

head['beak']=data()
Path('shade-head-low.json' if low else 'shade-head.json').write_text(json.dumps(head,separators=(',',':')))
