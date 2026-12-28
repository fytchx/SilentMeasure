import sys, json, math
import numpy as np
from PIL import Image
from collections import deque
NAME=sys.argv[1]
G=np.load(f'{NAME}_greens.npy'); B=np.array(Image.open(f'{NAME}.png'))
def comps(m):
    H,W=m.shape; lab=np.zeros((H,W),int); n=0; out=[]
    for y0 in range(H):
        for x0 in range(W):
            if m[y0,x0] and not lab[y0,x0]:
                n+=1; dq=deque([(y0,x0)]); lab[y0,x0]=n; pts=[]
                while dq:
                    y,x=dq.popleft(); pts.append((y,x))
                    for dy in (-1,0,1):
                        for dx in (-1,0,1):
                            yy,xx=y+dy,x+dx
                            if 0<=yy<H and 0<=xx<W and m[yy,xx] and not lab[yy,xx]: lab[yy,xx]=n; dq.append((yy,xx))
                if len(pts)>=6: out.append(np.array(pts))
    return out
res=[]
for i,g in enumerate(G):
    body=B[:,i*64:(i+1)*64,3]>0
    cs=comps(g); info={}
    def fill(pts):
        h=np.ptp(pts[:,0])+1; w=np.ptp(pts[:,1])+1; return len(pts)/(h*w)
    cs.sort(key=fill)
    sword=cs[0] if cs else None; shield=cs[-1] if len(cs)>1 else None
    if sword is not None:
        bp=np.argwhere(body)
        d=np.array([np.min(np.abs(bp-pt).sum(1)) for pt in sword]); gi=int(d.argmin()); grip=sword[gi]
        far=sword[np.argmax(((sword-grip)**2).sum(1))]
        ang=math.degrees(math.atan2(far[1]-grip[1], -(far[0]-grip[0])))  # 0 = blade up, 90 = pointing right
        info['main']={'x':int(grip[1]),'y':int(grip[0]),'angle':round(ang)}
    if shield is not None:
        c=shield.mean(0); info['off']={'x':round(float(c[1]),1),'y':round(float(c[0]),1),'r':round(float(np.sqrt(len(shield)/math.pi)),1)}
    res.append(info)
json.dump(res,open(f'{NAME}_anchors.json','w')); print(json.dumps(res))
