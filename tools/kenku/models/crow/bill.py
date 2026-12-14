"""Crow. Matched pairs of keratin sheaths with a raised tomium and inset nares."""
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
profile=[(-43,39,14,31),(-16,55,13,41),(7,56,12,44),(29,51,11,45),
         (52,44,9.5,44),(73,38,7.4,41),(95,30,4.4,36),(116,22,0,29),
         (133,14.6,-6,24),(145,7.7,-14,14),(151,3.8,-22,7),(153,.41,-29,.85)]
low='--low' in sys.argv
suffix='-low.json' if low else '.json'
head=json.loads(Path('cranium'+suffix).read_text())
V,F,C=[],[],[]
for lower in (False,True):
    N,H=(36,51) if low else (84,103)
    start=len(V)
    for j in range(H+1):
        t=j/H
        z,w,y,h=curve(profile,t*(.837 if lower else 1))
        if lower:
            w*=.94*(1-t**16)
            h=(30+3*bell((t-.27)/.18))*(1-t**1.52)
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
            x=side*max(.22,w)*(1+.028*lip-.085*max(0,b)**2)
            dy=max(0,b)**.91*h + min(2.3,h*.3)*flat+2.15*top
            y1=y+(-1 if lower else 1)*(dy+1.13)
            shade=(.54 if lower else .8)+.26*top+.87*lip+.39*max(0,b)
            shade*=.21+.79*min(1,max(0,(b+.035)*10))
            if not lower:
                # Long oval nostril slanted toward the corner of the mouth.
                r=hypot((z-43)/13,(b-.697+.0009*(z-43))/.091)
                hollow=bell((r/.82)**3)
                rim=bell((r-1.13)/.215)
                h0=-3.3*hollow+1.29*rim
                x+=h0*side
                y1+=h0*b
                shade*=(1-.98*bell((r/.88)**3))*(1+.86*rim)
            scratch=.16*bell((b-.187-.011*sin(z*.067))/.022)
            shade*=1+.079*sin(54*a+.055*z)+.033*cos(129*a-.09*z)-scratch
            shade*=.74+.26*min(1,max(0,(z+9)/37))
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
        C.append(.25)
        for i in range(N):
            tri=[k,ids[i-1],ids[i]]
            F.extend(tri if bool(j)!=lower else tri[::-1])
head['beak']=dict(pos=pack([round(20*x) for v in V for x in v],'h'),idx=pack(F,'H'),
                  tone=pack([max(1,min(255,round(a*96))) for a in C],'B'),q=20000)
Path('crow-head'+suffix).write_text(json.dumps(head,separators=(',',':')))
