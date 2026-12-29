"""Open helm sheet (upright row, tilted row) -> headCover/<id>.png, <id>_tilt.png + face-opening centres.
Usage: helm_open.py raw.jpg <id> <chest_for_palette> <target_height>"""
import sys
from grid import load
from PIL import Image
import numpy as np
from collections import Counter, deque
RAW,ID,CH,TARGET=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4])
a,_=load(RAW); a=a.astype(int); bg=((a-np.array([255,0,255]))**2).sum(-1)<110**2; SP='../silentmeasure/public/sprites'
S=np.array(Image.open(f'{SP}/chest/{CH}.png')); pal=np.unique(S[S[...,3]>0][:,:3],axis=0).astype(int)
row=(~bg).sum(1)>2; runs=[];s=None
for y,v in enumerate(list(row)+[False]):
    if v and s is None: s=y
    if not v and s is not None:
        if y-s>40: runs.append((s,y))
        s=None
P=None; faces=[]
for name,(y0,y1) in zip((ID,ID+'_tilt'),runs):
    m=~bg[y0:y1]; ys,xs=np.where(m); x0,x1=xs.min(),xs.max()+1; yy0,yy1=y0+ys.min(),y0+ys.max()+1
    P=P or (yy1-yy0)/TARGET; p=P
    w=int(round((x1-x0)/p)); h=int(round((yy1-yy0)/p)); f=np.zeros((h,w,4),'uint8')
    for j in range(h):
        for i in range(w):
            ya,yb=int(yy0+(j+.25)*p),int(yy0+(j+.75)*p)+1; xa,xb=int(x0+(i+.25)*p),int(x0+(i+.75)*p)+1
            mb=bg[ya:yb,xa:xb]
            if mb.mean()>0.5: continue
            px=a[ya:yb,xa:xb][~mb].astype(int); q=pal[((px[:,None]-pal[None])**2).sum(-1).argmin(1)]
            f[j,i,:3]=Counter(map(tuple,q)).most_common(1)[0][0]; f[j,i,3]=255
    t=f[...,3]==0; out=np.zeros_like(t); dq=deque([(y,x) for y in range(h) for x in range(w) if (y in (0,h-1) or x in (0,w-1)) and t[y,x]])
    for q_ in dq: out[q_]=True
    while dq:
        y,x=dq.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            yy,xx=y+dy,x+dx
            if 0<=yy<h and 0<=xx<w and t[yy,xx] and not out[yy,xx]: out[yy,xx]=True; dq.append((yy,xx))
    hole=t&~out; hy,hx=np.where(hole)
    faces.append([round(float(hx.mean()),1),round(float(hy.mean()),1)])
    Image.fromarray(f).save(f'{SP}/headCover/{name}.png'); print(name,f.shape,'hole',faces[-1],int(hole.sum()))
print('HELM_FACE', ID, faces)
