"""The MakeHuman head and its sliders (CC0), packed in data/makehuman-head.npz: shapes are offsets per point, in decimetres."""
import functools
from pathlib import Path
import numpy as np
DATA=Path(__file__).resolve().parent/'data'
_z=np.load(DATA/'makehuman-head.npz')
V=_z['V'].astype(float);VT=_z['VT'].astype(float);G=_z['groups'][_z['G']];F=np.stack([_z['F'],_z['FT']],-1).astype(int)
_I,_Q,_off,_unit=_z['I'],_z['Q'],_z['off'],float(_z['unit']);INDEX={n:i for i,n in enumerate(_z['names'].tolist())}
@functools.lru_cache(None)
def target(name):
    i=INDEX[name];d=np.zeros_like(V);s=slice(_off[i],_off[i+1]);d[_I[s]]=_Q[s]*_unit;d.flags.writeable=False
    return d
def macro(gender='male',age=0.,eth=None,muscle=.5,weight=.5):
    """age 0 young .. 1 old"""
    eth=eth or {'caucasian':1};s=sum(eth.values());d=np.zeros_like(V)
    tri=lambda t,lo,hi:{lo:max(0,1-2*t),'average'+lo[3:]:1-abs(2*t-1),hi:max(0,2*t-1)}
    for a,wa in(('young',1-age),('old',age)):
        if wa<=0: continue
        for e,w in eth.items(): d+=wa*w/s*target(f'macrodetails/{e}-{gender}-{a}')
        for m,wm in tri(muscle,'minmuscle','maxmuscle').items():
            for k,wk in tri(weight,'minweight','maxweight').items():
                if wm*wk>0: d+=wa*wm*wk*target(f'macrodetails/universal-{gender}-{a}-{m}-{k}')
    return d
def faces(group): return [f for f,g in zip(F.tolist(),G) if g==group]
