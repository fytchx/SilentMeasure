"""Gemini sheet (rows: A movement 8, B combat/death 7, stance 5) of a helm dressed on the BASE body ->
per-frame helm layers: headCover/<id>.png (28 frames) and headCover/<id>_<stancekey>.png (5 frames).
Usage: helm_layers.py raw.jpg <id> <stancekey e.g. 1h_shield_melee>"""
import sys, json
sys.path.insert(0,'.')
from grid import fit
from helms2 import headmask, skinset
from PIL import Image
import numpy as np
from collections import deque, Counter
RAW,ID,STK=sys.argv[1:4]
SP='../silentmeasure/public/sprites'; OUT=np.array([24,14,20])
a=np.array(Image.open(RAW).convert('RGB')).astype(int)
bg=((a-np.array([255,0,255]))**2).sum(-1)<120**2
B=np.array(Image.open(f'{SP}/body/human.png')); skinB=skinset(B[:,0:64])
ST=np.array(Image.open(f'{SP}/stances/{STK}.png'))
cell=lambda s,i:s[:,i*64:(i+1)*64]
ROWS=[[cell(B,i) for i in (0,2,4,5,6,7,8,9)],[cell(B,i) for i in (11,13,16,20,23,25,26)],[cell(ST,k) for k in range(5)]]
LY={(1,6)}  # lying frame (row, col)
# rows of figures
rowmask=(~bg).sum(1)>3; bands=[];s=None
for y,v in enumerate(list(rowmask)+[False]):
    if v and s is None: s=y
    if not v and s is not None:
        if y-s>20: bands.append((s,y))
        s=None
assert len(bands)==3, bands
# expected pixel: base figure ~57 px tall vs tallest figure in row A
def sample(x0,x1,y0,y1):
    xs=np.arange(phx,a.shape[1],p); ys=np.arange(phy,a.shape[0],p)
    xs=xs[(xs>=x0-p)&(xs<x1)]; ys=ys[(ys>=y0-p)&(ys<y1)]
    out=np.zeros((len(ys)-1,len(xs)-1,4),'uint8')
    for j in range(len(ys)-1):
        for i in range(len(xs)-1):
            ya,yb=int(ys[j]+p*.3),int(ys[j]+p*.7)+1; xa,xb=int(xs[i]+p*.3),int(xs[i]+p*.7)+1
            m=bg[ya:yb,xa:xb]
            if m.size==0 or m.mean()>0.5: continue
            out[j,i,:3]=np.median(a[ya:yb,xa:xb][~m],axis=0); out[j,i,3]=255
    ys_,xs_=np.where(out[...,3]>0); return out[ys_.min():ys_.max()+1,xs_.min():xs_.max()+1]
def figures(y0,y1,n):
    col=(~bg[y0:y1]).sum(0)>1; runs=[];s=None
    for x,v in enumerate(list(col)+[False]):
        if v and s is None: s=x
        if not v and s is not None:
            if x-s>8: runs.append([s,x])
            s=None
    while len(runs)>n:
        g=[runs[i+1][0]-runs[i][1] for i in range(len(runs)-1)]; i=int(np.argmin(g)); runs[i:i+2]=[[runs[i][0],runs[i+1][1]]]
    assert len(runs)==n,(len(runs),n)
    return [sample(x0,x1,y0,y1) for x0,x1 in runs]
def align(f,base,headm):
    h,w=f.shape[:2]; bm=base[...,3]>0; body=bm&~headm; best=None
    feet=np.where(bm)[0].max()
    for oy in range(max(-h+1,feet-h-4),min(64-h,feet-h+4)+1):
        for ox in range(-w+1,64):
            c=np.zeros((64,64),bool)
            ya,yb=max(0,oy),min(64,oy+h); xa,xb=max(0,ox),min(64,ox+w)
            if ya>=yb or xa>=xb: continue
            c[ya:yb,xa:xb]=f[ya-oy:yb-oy,xa-ox:xb-ox,3]>0
            d=(c[body]==False).sum()+((c&~bm)&~dil(headm,6)).sum()
            if best is None or d<best[0]: best=(d,oy,ox)
    d,oy,ox=best; c=np.zeros((64,64,4),'uint8')
    ya,yb=max(0,oy),min(64,oy+h); xa,xb=max(0,ox),min(64,ox+w)
    c[ya:yb,xa:xb]=f[ya-oy:yb-oy,xa-ox:xb-ox]; return c,d
def dil(m,r):
    o=m.copy()
    for _ in range(r):
        pp=np.pad(o,1); o=o|pp[:-2,1:-1]|pp[2:,1:-1]|pp[1:-1,:-2]|pp[1:-1,2:]
    return o
layers=[]
for r,(y0,y1) in enumerate(bands):
    bh=max(np.where(b[...,3]>0)[0].max()-np.where(b[...,3]>0)[0].min()+1 for b in ROWS[r] if np.ptp(np.where(b[...,3]>0)[0])>30)
    p0=(y1-y0)/bh; sub=a[y0:y1].astype(float)
    best=None
    for pc in np.arange(round(p0*0.8,1),round(p0*1.2,1)+0.01,0.2):
        _,p,phx=fit(sub,1,pc-0.1,pc+0.1); _,_,phy=fit(sub,0,p-0.03,p+0.03); phy+=y0
        try: figs=figures(y0,y1,len(ROWS[r]))
        except AssertionError: continue
        tot=0
        for k,(f,base) in enumerate(zip(figs,ROWS[r])):
            tot+=align(f,base,headmask(base,skinB,(r,k) in LY))[1]
        if best is None or tot<best[0]: best=(tot,p,phx,phy,figs)
    tot,p,phx,phy,figs=best
    print('row',r,'pixel',p,'total diff',tot); row=[]
    for k,(f,base) in enumerate(zip(figs,ROWS[r])):
        hm=headmask(base,skinB,(r,k) in LY)
        c,d=align(f,base,hm)
        fm=c[...,3]>0
        # helm = figure pixels near the head, plus pixels outside the base silhouette connected to them
        seed=fm&dil(hm,2)
        extra=fm&~(base[...,3]>0)
        reg=seed.copy(); dq=deque(zip(*np.where(seed)))
        while dq:
            y,x=dq.popleft()
            for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
                yy,xx=y+dy,x+dx
                if 0<=yy<64 and 0<=xx<64 and extra[yy,xx] and not reg[yy,xx] and dil(hm,8)[yy,xx]: reg[yy,xx]=True; dq.append((yy,xx))
        # never take body below the neck: drop pixels that overlap base body (non-head) unless inside dilated head by 1
        reg&=~((base[...,3]>0)&~dil(hm,1))
        L=np.zeros((64,64,4),'uint8'); L[reg]=c[reg]
        row.append(L); print(r,k,'diff',d,'helm px',int(reg.sum()),'head px',int(hm.sum()),'uncovered head',int((hm&~reg).sum()))
    layers.append(row)
# palette: snap helm colours to 15 + outline
px=np.concatenate([L[L[...,3]>0][:,:3] for row in layers for L in row]).astype('uint8')
# palette = the matching armor's palette (keeps helm and armor colours identical) + a few helm-only colours
A=np.array(Image.open(f'{SP}/chest/{ID}.png')); apal=np.unique(A[A[...,3]>0][:,:3],axis=0).astype(int)
d=((px.astype(int)[:,None]-apal[None])**2).sum(-1).min(1); far=px[d>45**2]
extra=np.zeros((0,3),int)
if len(far)>40:
    q=Image.fromarray(far.reshape(-1,1,3)).quantize(4,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE); extra=np.array(q.getpalette()[:12]).reshape(-1,3)
pal=np.vstack([apal,extra,OUT]).astype(int); print('palette',len(apal),'+',len(extra))
for row in layers:
    for L in row:
        m=L[...,3]>0; c_=L[m][:,:3].astype(int); L[m,:3]=pal[((c_[:,None]-pal[None])**2).sum(-1).argmin(1)]
        pp=np.pad(m,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]
        # outline only where the helm meets empty space (not where it sits on the body)
        L[m&~nb4,:3]=OUT
uniq=[0,2,4,5,6,7,8,9,11,13,16,20,23,25,26]; flat=layers[0]+layers[1]
cells=[B[:,i*64:(i+1)*64] for i in range(28)]
strip=np.zeros((64,64*28,4),'uint8')
for i in range(28):
    u=next(j for j,ui in enumerate(uniq) if (cells[ui]==cells[i]).all())
    strip[:,i*64:(i+1)*64]=flat[u]
Image.fromarray(strip).save(f'{SP}/headCover/{ID}.png')
Image.fromarray(np.concatenate(layers[2],1)).save(f'{SP}/headCover/{ID}_{STK}.png')
# preview over bare body headless
comp=[]
for row,bases in zip(layers,ROWS):
    for L,base in zip(row,bases):
        im=Image.new('RGBA',(64,64),(21,26,34,255)); b=Image.fromarray(base); im.paste(b,(0,0),b); l=Image.fromarray(L); im.paste(l,(0,0),l); comp.append(im.convert('RGB'))
pv=Image.new('RGB',(64*len(comp),64)); [pv.paste(c,(i*64,0)) for i,c in enumerate(comp)]
pv.resize((pv.width*2,128),Image.NEAREST).save(f'helmlayer_{ID}_check.png')
