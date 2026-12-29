import sys, json
from PIL import Image
import numpy as np
from collections import deque
sys.path.insert(0,'.')
from grid import fit
VID, IDX, NAME = sys.argv[1], [int(x) for x in sys.argv[2].split(',')], sys.argv[3]
OUT=np.array([24,14,20])
S=np.array(Image.open('../silentmeasure/public/sprites/body/human.png'))
pal=np.unique(S[S[...,3]>0][:,:3],axis=0).astype(int)
def load(i):
    a=np.array(Image.open(f'{VID}/f{i+1:03d}.png').convert('RGB')).astype(float)
    r,g,b=a[...,0],a[...,1],a[...,2]
    bg=(r>150)&(b>120)&(g<110); gr=(g>140)&(r<150)&(b<150)&(g>r+40)
    return a,bg,gr
a0,bg0,gr0=load(IDX[0])
p=10.6
best=(0,0,0)
for axis in (1,0):
    d=np.abs(np.diff(a0,axis=axis)).sum(-1).sum(1-axis); bb=(0,0)
    for k in range(106):
        idx=np.arange(k/10,len(d),p).astype(int); idx=idx[idx<len(d)]; bb=max(bb,(d[idx].mean(),k/10))
    if axis==1: phx=bb[1]
    else: phy=bb[1]
def frame(i):
    a,bg,gr=load(i)
    xs=np.arange(phx,a.shape[1]-p,p); ys=np.arange(phy,a.shape[0]-p,p)
    out=np.zeros((len(ys),len(xs),4),'uint8'); green=np.zeros((len(ys),len(xs)),bool)
    for j,y in enumerate(ys):
        for k,x in enumerate(xs):
            ya,yb=int(y+p*.3),int(y+p*.7)+1; xa,xb=int(x+p*.3),int(x+p*.7)+1
            m=bg[ya:yb,xa:xb]; g=gr[ya:yb,xa:xb]
            if g.mean()>0.4: green[j,k]=True; continue
            keep=~(m|g)
            if keep.mean()<0.5: continue
            out[j,k,:3]=np.median(a[ya:yb,xa:xb][keep],axis=0); out[j,k,3]=255
    mm=out[...,3]>0; q=out[mm][:,:3].astype(int); out[mm,:3]=pal[((q[:,None]-pal[None])**2).sum(-1).argmin(1)]
    # Components through body AND green cells: a prop crossing a limb must not cut the limb off.
    conn=mm|green; H,W=mm.shape; lab=np.zeros((H,W),int); sizes={}; n=0
    for y0 in range(H):
        for x0 in range(W):
            if conn[y0,x0] and not lab[y0,x0]:
                n+=1; dq=deque([(y0,x0)]); lab[y0,x0]=n; c=0
                while dq:
                    y,x=dq.popleft(); c+=mm[y,x]
                    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
                        yy,xx=y+dy,x+dx
                        if 0<=yy<H and 0<=xx<W and conn[yy,xx] and not lab[yy,xx]: lab[yy,xx]=n; dq.append((yy,xx))
                sizes[n]=c
    keep=max(sizes,key=sizes.get); out[lab!=keep]=0; green&=(lab==keep)
    # Fill prop cells that lie inside the body (body on both sides) with the neighbouring body colour.
    for _ in range(3):
        a_=out[...,3]>0; fill=[]
        for y,x in zip(*np.where(green&~a_)):
            for (dy,dx) in ((0,1),(1,0),(1,1),(1,-1)):
                l=[(y-k*dy,x-k*dx) for k in (1,2)]; r=[(y+k*dy,x+k*dx) for k in (1,2)]
                ok=lambda pts:[p for p in pts if 0<=p[0]<H and 0<=p[1]<W and a_[p]]
                L,R=ok(l),ok(r)
                if L and R: fill.append((y,x,out[L[0]])); break
        for y,x,c in fill: out[y,x]=c
    return out,green
F=[frame(i) for i in IDX]
bot=max(np.where(f[...,3]>0)[0].max() for f,_ in F)
xs0=np.where(F[0][0][...,3]>0)[1]; xc=(xs0.min()+xs0.max())/2
oy=61-(bot+1); ox=int(round(32-xc))
cells=[]; greens=[]
for f,g in F:
    c=np.zeros((64,64,4),'uint8'); gm=np.zeros((64,64),bool)
    for y,x in zip(*np.where(f[...,3]>0)):
        if 0<=y+oy<64 and 0<=x+ox<64: c[y+oy,x+ox]=f[y,x]
    for y,x in zip(*np.where(g)):
        if 0<=y+oy<64 and 0<=x+ox<64: gm[y+oy,x+ox]=True
    m=c[...,3]>0; pp=np.pad(m,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; c[m&~nb4,:3]=OUT
    cells.append(c); greens.append(gm)
np.save(f'{NAME}_greens.npy',np.array(greens))
strip=np.concatenate(cells,1); Image.fromarray(strip).save(f'{NAME}.png')
# preview with props in green
prev=[]
for c,g in zip(cells,greens):
    im=np.zeros((64,64,4),'uint8'); im[...,:3]=(21,26,34); im[...,3]=255
    m=c[...,3]>0; im[m]=c[m]; im[g&~m]=(60,200,60,255)
    prev.append(im)
pv=Image.fromarray(np.concatenate(prev,1)); pv.resize((pv.width*4,256),Image.NEAREST).save(f'{NAME}_preview.png')
mg=Image.new('RGBA',(strip.shape[1],64),(255,0,255,255)); st=Image.fromarray(strip); mg.paste(st,(0,0),st)
mg.convert('RGB').resize((strip.shape[1]*8,512),Image.NEAREST).save(f'{NAME}_sheet8x.png')
print('phase',phx,phy,'frames',len(cells))
