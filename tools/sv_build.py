import sys; sys.path.insert(0,'.')
from grid import load, sample, fit
from PIL import Image
import numpy as np
OUT=np.array([24,14,20]); SP='../silentmeasure/public/sprites'
def figures(path,n,p=None):
    a,bg=load(path); e=a.shape[1]/(n*64); p=p or e; _,_,phx=fit(a,1,p-0.02,p+0.02); _,_,phy=fit(a,0,p-0.02,p+0.02)
    col=(~bg).sum(0)>2; runs=[];s=None
    for x,v in enumerate(list(col)+[False]):
        if v and s is None: s=x
        if not v and s is not None:
            if x-s>15: runs.append((s,x))
            s=None
    # merge runs to n figures by largest gaps
    while len(runs)>n:
        gaps=[runs[i+1][0]-runs[i][1] for i in range(len(runs)-1)]; i=int(np.argmin(gaps)); runs[i:i+2]=[(runs[i][0],runs[i+1][1])]
    figs=[]
    for x0,x1 in runs:
        f=sample(a,bg,p,phx,phy,(max(0,x0-int(p)),min(a.shape[1],x1+int(p)),0,a.shape[0]))
        m=f[...,3]>0; ys,xs=np.where(m); figs.append(f[ys.min():ys.max()+1,xs.min():xs.max()+1])
    print(path,'p',p,[f.shape[:2] for f in figs]); return figs
import numpy as _n
B=_n.array(Image.open(SP+'/body/human.png'))
hb=_n.where(B[:,11*64:12*64,3]>0)[0]; th=hb.max()-hb.min()+1
a_,bg_=load('sv_attack.jpg'); ys_=_n.where((~bg_).sum(1)>2)[0]; ATKP=(ys_.max()-ys_.min()+1)/th
print('attack target h',th,'p',ATKP)
F={'run':figures('sv_run.jpg',6),'atk':figures('sv_attack.jpg',3,ATKP),'death':figures('sv_death.jpg',4),'1hs':figures('sv_1hs.jpg',5),'2h':figures('sv_2h.jpg',5)}
np.save('sv_figs.npy',np.array(F,dtype=object),allow_pickle=True)
