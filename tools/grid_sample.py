from PIL import Image
import numpy as np
def load(f):
    a=np.array(Image.open(f).convert('RGB')).astype(float); r,g,b=a[...,0],a[...,1],a[...,2]
    bg=((r>170)&(b>170)&(g<130))|((b-g>45)&(r-g>45)); return a,bg
def fit(a,axis,lo,hi):
    d=np.abs(np.diff(a,axis=axis)).sum(-1).sum(axis=1-axis)  # edge energy per boundary
    best=None
    for p10 in range(int(lo*10),int(hi*10)+1):
        p=p10/10
        for ph10 in range(0,int(p*10)):
            ph=ph10/10; pos=np.arange(ph,len(d),p).astype(int); pos=pos[pos<len(d)]
            sc=d[pos].mean()/d.mean()
            if best is None or sc>best[0]: best=(sc,p,ph)
    return best
def sample(a,bg,p,phx,phy,region):
    x0,x1,y0,y1=region
    xs=np.arange(phx,a.shape[1],p); ys=np.arange(phy,a.shape[0],p)
    xs=xs[(xs>=x0-p)&(xs<x1)]; ys=ys[(ys>=y0-p)&(ys<y1)]
    out=np.zeros((len(ys)-1,len(xs)-1,4),'uint8')
    for j in range(len(ys)-1):
        for i in range(len(xs)-1):
            ya,yb=int(ys[j]+p*.3),int(ys[j]+p*.7)+1; xa,xb=int(xs[i]+p*.3),int(xs[i]+p*.7)+1
            m=bg[ya:yb,xa:xb]
            if m.mean()>0.5: continue
            out[j,i,:3]=np.median(a[ya:yb,xa:xb][~m],axis=0); out[j,i,3]=255
    return out
