"""Rook. Matched pairs of keratin sheaths with a raised tomium and inset nares."""
import base64, json, sys
from array import array
from math import cos,sin,tau,exp,hypot
from pathlib import Path

def pack(values,kind):
    return base64.b64encode(array(kind,values)).decode()

def curve(points,t):
    u=t*(len(points)-1)
    j=min(len(points)-2,int(u))
    u-=j
    a,b,c,d=[points[min(len(points)-1,max(0,q))] for q in range(j-1,j+3)]
    return [y+.5*u*((z-x)+u*((2*x-5*y+4*z-w)+u*(3*y-3*z+w-x))) for x,y,z,w in zip(a,b,c,d)]

def bell(x):
    return exp(-x*x)

# Long axis, half width, mouth height, depth above or below the mouth
profile=[(-33,30,3,31),(-10,53,4,44),(13,57,4,50),(34,52,3,53),
         (54,45,1,55),(81,36,-1,53),(113,27,-5,47),(142,19,-11,38),
         (163,12,-21,27),(176,7,-33,17),(182,3.9,-45,8),(184,.29,-53,.68)]
def smooth(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)
low='--low' in sys.argv
suffix='-low.json' if low else '.json'
head=json.loads(Path('cranium'+suffix).read_text())
V,F,C,T=[],[],[],[]
for lower in (False,True):
    N,H=(42,56) if low else (100,121)
    start=len(V)
    for j in range(H+1):
        t=j/H
        z,w,y,h=curve(profile,t*(.85 if lower else 1))
        if lower:
            w*=.94*(1-t**16)
            h=(32+5*bell((t-.27)/.18))*(1-t**1.52)
        for i in range(N):
            a=tau*i/N
            b=sin(a)
            side=cos(a)
            # Pinched dorsal keel and rounded lateral lip. A slight recess
            # between the two edges holds its shadow even under flat light.
            feather=abs(side)
            lip=bell((b-.092)/.058)
            top=bell(feather/.132)*max(0,b)
            flat=min(0,b)
            z1=z
            x=side*max(.22,w)*(1+.028*lip-.11*max(0,b)**2)
            dy=max(0,b)**.98*h + min(2.3,h*.3)*flat+2.95*top
            y1=y+(-1 if lower else 1)*(dy+1.13)
            shade=(.54 if lower else .8)+.26*top+.57*lip+.39*max(0,b)
            shade*=.21+.79*min(1,max(0,(b+.035)*10))
            if not lower:
                # Long oval nostril slanted toward the corner of the mouth.
                r=hypot((z-68)/16,(b-.662+.0024*(z-68))/.12)
                hollow=bell((r/.82)**3)
                rim=bell((r-1.13)/.215)
                h0=-5.3*hollow+1.17*rim
                x+=h0*side
                y1+=h0*b
                shade*=(1-.98*bell((r/.88)**3))*(1+.38*rim)
            scratch=.16*bell((b-.187-.011*sin(z*.067))/.022)
            shade*=1+.079*sin(54*a+.055*z)+.033*cos(129*a-.09*z)-scratch
            shade*=.74+.26*min(1,max(0,(z+9)/37))
            # A shallow arc at the end of the bare cere and fine flakes
            # parallel to the length of the sheath. Wear gathers on the lip.
            border=z-78+10*b+4*cos(6*a)
            shade*=1-.22*bell((border-16)/1.85)+.14*bell((border-19)/2)
            shade*=1-.13*bell((border+12)/2)+.06*sin(z*.33+1.7*sin(21*a))
            shade*=.86+.15*bell((z-83)/37)
            base=smooth(-4,43,z)*(1-smooth(-9,82,border))*(.84+.08*cos(a*7)+.027*sin(35*a+.045*z))
            furrow=sin(47*a+.041*z+sin(13*a+.1*z))
            grain=.46*cos(17*a-.08*z)+.54*sin(.6*z+5*a)
            shade*=1+base*(.12*furrow+.14*grain)
            if lower:base*=.58
            T.append(min(1,max(0,base+.30*lip)))
            V.append((x,y1,z1))
            C.append(shade)
            if j>0:
                m=start+j*N+i
                n=start+j*N+(i+1)%N
                for tri in [(m-N,n-N,m),(n-N,n,m)]:
                    F.extend(tri[::-1] if lower else tri)
    for j in (0,H):
        ids=[start+j*N+i for i in range(N)]
        k=len(V)
        V.append(tuple(sum(V[i][l] for i in ids)/N for l in range(3)))
        C.append(.25);T.append(0)
        for i in range(N):
            tri=[k,ids[i-1],ids[i]]
            F.extend(tri if bool(j)!=lower else tri[::-1])
head['beak']=dict(pos=pack([round(20*x) for v in V for x in v],'h'),idx=pack(F,'H'),
                  base=pack([round(t*255) for t in T],'B'),
                  tone=pack([max(1,min(255,round(a*96))) for a in C],'B'),q=20000)
Path('rook-head'+suffix).write_text(json.dumps(head,separators=(',',':')))
