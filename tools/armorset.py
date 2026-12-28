"""Turn a Gemini movement sheet (6 poses) + combat sheet (7 poses) into a 28-frame chest strip.
Usage: python3 armorset.py move.jpg combat.jpg out_strip.png out_poses13.png"""
import sys
from PIL import Image
import numpy as np
from grid import load, sample
OUT=np.array([24,14,20])
def segs(bg):
    col=(~bg).sum(0)>2; s=None; out=[]
    for x,v in enumerate(col):
        if v and s is None: s=x
        if not v and s is not None:
            if x-s>20: out.append((s,x))
            s=None
    if s is not None: out.append((s,len(col)))
    return out
def phase(a,p,axis):
    d=np.abs(np.diff(a,axis=axis)).sum(-1).sum(1-axis)
    best=(0,0)
    for k in range(int(p*100)):
        idx=np.arange(k/100,len(d),p).astype(int); idx=idx[idx<len(d)]
        best=max(best,(d[idx].mean(),k/100))
    return best[1]
def clean(f):
    m=f[...,3]>0; pp=np.pad(m,1); n=sum(np.roll(np.roll(pp,dy,0),dx,1) for dy in(-1,0,1) for dx in(-1,0,1) if dy or dx)[1:-1,1:-1]
    f=f.copy(); f[m&(n<=1)]=0; return f
def place(f,mode):
    ys,xs=np.where(f[...,3]>0); f=f[ys.min():ys.max()+1,xs.min():xs.max()+1]; h,w=f.shape[:2]
    if mode=='head':
        band=f[1:7,:,3]>0; hx=np.where(band.any(0))[0]; x0=int(round(31.5-(hx[0]+hx[-1])/2))
    elif mode=='windup': x0=(64-w)//2+3
    else: x0=(64-w)//2
    c=np.zeros((64,64,4),'uint8'); xa=max(0,x0); xb=min(64,x0+w); c[max(0,61-h):61,xa:xb]=f[max(0,h-61):,xa-x0:xb-x0]
    m=c[...,3]>0; pp=np.pad(m,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; c[m&~nb4,:3]=OUT
    return c
def sheet(path,ref_index,ref_rows,modes):
    a,bg=load(path); ss=segs(bg); assert len(ss)==len(modes),(path,ss)
    x0,x1=ss[ref_index]; ys,_=np.where(~bg[:,x0:x1]); p=(ys.max()-ys.min()+1)/ref_rows
    phx,phy=phase(a,p,1),phase(a,p,0)
    raw=[sample(a,bg,p,phx,phy,(x0,x1,0,a.shape[0])) for x0,x1 in ss]
    print(path,'grid',round(p,2),phx,phy)
    return raw
if __name__=='__main__':
    mv,cb,out,out13=sys.argv[1:5]
    M=sheet(mv,0,57.5,['head']*6)            # idle = 57.5 rows tall
    C=sheet(cb,0,58,['windup','head','head','head','head','center','center'])  # windup = 58 rows
    allf=M+C
    px=np.concatenate([f[f[...,3]>0][:,:3] for f in allf])
    pal=np.array(Image.fromarray(px.reshape(-1,1,3)).quantize(16,method=Image.Quantize.MEDIANCUT).getpalette()[:48]).reshape(-1,3)
    def snap(f):
        m=f[...,3]>0; q=f[m][:,:3].astype(int); c=pal[((q[:,None]-pal[None])**2).sum(-1).argmin(1)]; f=f.copy(); f[m,:3]=c; return f
    modes=['head']*6+['windup','head','head','head','head','center','center']
    F=[place(clean(snap(f)),md) for f,md in zip(allf,modes)]
    M,C=F[:6],F[6:]
    seq=[M[0],M[0],M[1],M[1], M[2],M[2],M[3],M[4],M[4],M[5], M[0],C[0],C[0],C[1],C[1], M[0],C[2],C[2],C[2],M[0], C[3],C[3], C[3],C[4],C[4],C[5],C[6],C[6]]
    Image.fromarray(np.concatenate(seq,1)).save(out); Image.fromarray(np.concatenate(F,1)).save(out13)
    np.save(out13+'.npy',np.stack(F))
