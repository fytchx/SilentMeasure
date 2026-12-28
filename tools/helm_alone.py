from grid import load
from PIL import Image
import numpy as np
from collections import Counter, deque
OUT=np.array([24,14,20])
a,bg=load('helms_alone.jpg')
def cut(x0,x1,y0,y1):
    m=~bg[y0:y1,x0:x1]; ys,xs=np.where(m); return x0+xs.min(),x0+xs.max()+1,y0+ys.min(),y0+ys.max()+1
boxes={'judgment':cut(34,462,98,447),'wrathbound':cut(593,942,98,447),'judgment_tilt':cut(34,462,593,927),'wrathbound_tilt':cut(593,942,593,927)}
res={}
for k,(x0,x1,y0,y1) in boxes.items():
    base=k.split('_')[0]; ref=np.array(Image.open(f'helm_{base}_idle.png')); ry=np.where(ref[...,3]>0)
    target=ry[0].max()-ry[0].min()+1  # in-game helm height (16)
    p=(y1-y0)/target if 'tilt' not in k else res[base][1]
    W=int(round((x1-x0)/p)); H=int(round((y1-y0)/p))
    S=ref[ref[...,3]>0][:,:3].astype(int); pal=np.unique(S,axis=0)
    f=np.zeros((H,W,4),'uint8')
    for j in range(H):
        for i in range(W):
            ya,yb=int(y0+(j+.25)*p),int(y0+(j+.75)*p)+1; xa,xb=int(x0+(i+.25)*p),int(x0+(i+.75)*p)+1
            mb=bg[ya:yb,xa:xb]
            if mb.mean()>0.5: continue
            px=a[ya:yb,xa:xb][~mb].astype(int)
            q=pal[((px[:,None]-pal[None])**2).sum(-1).argmin(1)]
            c=Counter(map(tuple,q)).most_common(1)[0][0]; f[j,i,:3]=c; f[j,i,3]=255
    m=f[...,3]>0; pp=np.pad(m,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; f[m&~nb4,:3]=OUT
    res[k]=(f,p); Image.fromarray(f).save(f'../silentmeasure/public/sprites/headCover/{k}.png'); print(k,f.shape)
row=Image.new('RGBA',(120,24),(255,0,255,255)); x=2
for k in boxes: im=Image.fromarray(res[k][0]); row.paste(im,(x,2),im); x+=30
row.convert('RGB').resize((960,192),Image.NEAREST).save('helms_alone_check.png')
