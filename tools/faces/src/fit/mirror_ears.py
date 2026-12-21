"""The fit sinks the -x ear up to 8 mm into the head; the rest of the two sides match. Lays the +x side, mirrored, over the -x
side in data/template-<body>.npz: run once after template.py.  python fit/mirror_ears.py"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import numpy as np
from scipy.spatial import cKDTree
import mh
from base import DATA
FLIP=np.array([-1.,1,1])
def pairs():
    """Each point's twin on the other side (the MakeHuman head is symmetric), or itself where it has none."""
    d,i=cKDTree(mh.V).query(mh.V*FLIP);return i,d<1e-3
if __name__=='__main__':
    twin,ok=pairs()
    for tag in('male','female'):
        p=DATA/f'template-{tag}.npz';z=np.load(p);t={k:z[k] for k in z.files}
        f=t['full'].astype(float);good=f[twin]*FLIP;w=((good[:,0]<0)&ok).astype(float)
        g=f+(good-f)*w[:,None];X=t['X'].astype(float);vm=t['vm'];h=vm>=0
        X[h]+=(g-f)[vm[h]]
        print(tag,'moved',int((w[vm[h]]>0).sum()),'by up to',round(float(np.linalg.norm((g-f)[vm[h]],axis=1).max()),1),'mm')
        t['full']=g.astype(t['full'].dtype);t['X']=X.astype(t['X'].dtype);np.savez_compressed(p,**t)
