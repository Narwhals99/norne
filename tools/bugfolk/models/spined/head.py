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
 grow([[23,79,-12,10,10,.5],[30,109,-11,6,6,1.4],[50,168,-5,3.5,3.5,1.1],[88,233,7,2.1,2.1,1.24],[135,279,23,1.15,1.15,.89],[161,295,30,.15,.15,.31]],h=184,n=11,rib=19)
 grow([[47,2,-34,14,13,.35],[57,-8,-12,12,11,1.1],[70,-22,6,9,9,1.16],[78,-53,26,6,6,.98],[77,-82,32,3,3,.57],[70,-100,35,.15,.15,.09]],rib=4,h=57)
 grow([[27,3,1,11,10,.38],[39,-13,17,10,9,1.6],[48,-37,36,7,7,1.3],[46,-71,50,4,4,.79],[33,-105,54,.15,.15,.14]],rib=4,h=46)
 grow([[16,-4,8,10,9,.45],[20,-26,17,8,7,1.35],[21,-43,31,6,6,.84],[12,-65,41,3,3,.42],[4,-79,45,.12,.12,.14]],rib=3,h=30)
 grow([[9,11,17,6,6,1.4],[6,-8,28,4.6,4,1.26],[4,-27,34,.12,.12,.11]],rib=2)
 grow([[36,-17,-34,9,9,.41],[24,-46,-7,7,7,.85],[24,-73,14,4,4,.51],[9,-102,33,.12,.12,.09]],rib=3,h=24)
head['beak']=data()
Path('spined-head-low.json' if low else 'spined-head.json').write_text(json.dumps(head,separators=(',',':')))
