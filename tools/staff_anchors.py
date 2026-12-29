"""Staff-like props: PCA angle over all green cells, grip = staff cell touching the body nearest the staff middle."""
import sys, json, math
import numpy as np
from PIL import Image
NAME=sys.argv[1]
G=np.load(f'{NAME}_greens.npy'); B=np.array(Image.open(f'{NAME}.png')); res=[]
for i,g in enumerate(G):
    pts=np.argwhere(g).astype(float); c=pts.mean(0); _,_,vt=np.linalg.svd(pts-c); d=vt[0]
    if d[0]>0: d=-d
    ang=math.degrees(math.atan2(d[1],-d[0]))
    bp=np.argwhere(B[:,i*64:(i+1)*64,3]>0)
    near=[pt for pt in pts.astype(int) if np.min(np.abs(bp-pt).sum(1))<=1]
    grip=min(near,key=lambda pt:((pt-c)**2).sum()) if near else c.astype(int)
    res.append({'main':{'x':int(grip[1]),'y':int(grip[0]),'angle':round(ang)}})
json.dump(res,open(f'{NAME}_anchors.json','w')); print(res)
