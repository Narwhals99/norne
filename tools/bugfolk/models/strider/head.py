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
 grow([[25,103,-42,9,9,.29],[33,132,-39,6.5,6.5,1.4],[52,177,-39,5.7,5.7,.8],[91,211,-63,4.4,4.4,.59],[142,213,-105,4,4,.51],[193,187,-153,3.2,3.2,.65],[230,137,-195,2.6,2.6,.46],[249,67,-228,.29,.29,.16]],h=214,n=10,rib=27)
 grow([[48,10,-35,12,12,.31],[56,-5,-17,11,11,.95],[67,-18,-4,9,9,1.3],[75,-33,4,8,8,.79],[77,-49,11,7.8,7.9,1.4],[73,-69,15,6,7,.94],[61,-89,15,3,4,.65],[51,-102,12,.05,.05,.28]],rib=5,h=59)
 grow([[28,5,-1,11,10,.39],[31,-14,8,11,11,1.16],[35,-25,16,9,9,1.38],[37,-43,22,6,7,1.19],[34,-60,19,4,4,.68],[26,-71,17,.05,.05,.19]],rib=3,h=37)
 grow([[12,2,20,8,8,.5],[13,-16,29,7,6,1.79],[13,-34,35,4,4,1.35],[11,-52,31,.06,.06,.42]],rib=2,h=26)
 grow([[54,18,-50,7,6,.64],[68,2,-51,6,5,1.22],[76,-14,-46,4,4,1.04],[79,-28,-37,.05,.05,.13]],rib=2)
head['beak']=data()
Path('strider-head-low.json' if low else 'strider-head.json').write_text(json.dumps(head,separators=(',',':')))
