import sys
from PIL import Image
import numpy as np
from collections import deque
p=10.6; phx=3.0; phy=3.9
s=np.array(Image.open('poses13.png'))
pal=np.unique(s[s[...,3]>0][:,:3],axis=0).astype(int); OUT=np.array([24,14,20])
def frame(i):
    a=np.array(Image.open(f'fr24/f{i+1:03d}.png').convert('RGB')).astype(float)
    r,g,b=a[...,0],a[...,1],a[...,2]; bg=(r>150)&(b>120)&(g<110)
    xs=np.arange(phx,a.shape[1]-p,p); ys=np.arange(phy,a.shape[0]-p,p)
    out=np.zeros((len(ys),len(xs),4),'uint8')
    for j,y in enumerate(ys):
        for k,x in enumerate(xs):
            ya,yb=int(y+p*.3),int(y+p*.7)+1; xa,xb=int(x+p*.3),int(x+p*.7)+1
            m=bg[ya:yb,xa:xb]
            if m.mean()>0.5: continue
            out[j,k,:3]=np.median(a[ya:yb,xa:xb][~m],axis=0); out[j,k,3]=255
    mm=out[...,3]>0; q=out[mm][:,:3].astype(int); out[mm,:3]=pal[((q[:,None]-pal[None])**2).sum(-1).argmin(1)]
    H,W=mm.shape; lab=np.zeros((H,W),int); best=(0,0); n=0
    for y0 in range(H):
        for x0 in range(W):
            if mm[y0,x0] and not lab[y0,x0]:
                n+=1; dq=deque([(y0,x0)]); lab[y0,x0]=n; c=0
                while dq:
                    y,x=dq.popleft(); c+=1
                    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
                        yy,xx=y+dy,x+dx
                        if 0<=yy<H and 0<=xx<W and mm[yy,xx] and not lab[yy,xx]: lab[yy,xx]=n; dq.append((yy,xx))
                if c>best[0]: best=(c,n)
    out[lab!=best[1]]=0; return out
def cells(idx):
    F=[frame(i) for i in idx]
    bot=max(np.where(f[...,3]>0)[0].max() for f in F)
    xc=np.mean([(lambda xs:(xs.min()+xs.max())/2)(np.where(f[...,3]>0)[1]) for f in F])
    out=[]
    for f in F:
        ys,xs=np.where(f[...,3]>0); c=np.zeros((64,64,4),'uint8'); oy=61-(bot+1); ox=int(round(32-xc))
        for y,x in zip(ys,xs):
            if 0<=y+oy<64 and 0<=x+ox<64: c[y+oy,x+ox]=f[y,x]
        m=c[...,3]>0; pp=np.pad(m,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; c[m&~nb4,:3]=OUT
        out.append(c)
    return out
