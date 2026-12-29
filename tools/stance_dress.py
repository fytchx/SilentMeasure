"""Gemini-dressed stance sheet -> stances/<stance>_melee_<armor>.png (+ _nohead), aligned to the base stance frames.
Also refreshes head anchors for the stance. Usage: stance_dress.py raw.jpg <stance> <armor> [nframes]"""
import sys, json
sys.path.insert(0,'.')
from grid import load, sample, fit
from helms2 import headmask, skinset
from PIL import Image
import numpy as np
RAW,ST,AR=sys.argv[1:4]; N=int(sys.argv[4]) if len(sys.argv)>4 else 5
OUT=np.array([24,14,20]); SP='../silentmeasure/public/sprites'
a,bg=load(RAW); e=a.shape[1]/(N*64); _,p,phx=fit(a,1,e-0.02,e+0.02); _,_,phy=fit(a,0,e-0.02,e+0.02)
A=np.array(Image.open(f'{SP}/chest/{AR}.png')); pal=np.unique(A[A[...,3]>0][:,:3],axis=0).astype(int)
B=np.array(Image.open(f'{SP}/stances/{ST}.png'))
# figures by column runs
col=(~bg).sum(0)>2; runs=[];s=None
for x,v in enumerate(list(col)+[False]):
    if v and s is None: s=x
    if not v and s is not None:
        if x-s>20: runs.append((s,x))
        s=None
assert len(runs)==N, runs
cells=[]
for k,(x0,x1) in enumerate(runs):
    f=sample(a,bg,p,phx,phy,(max(0,x0-8),min(a.shape[1],x1+8),0,a.shape[0]))
    m=f[...,3]>0; q=f[m][:,:3].astype(int); f[m,:3]=pal[((q[:,None]-pal[None])**2).sum(-1).argmin(1)]
    ys,xs=np.where(m); f=f[ys.min():ys.max()+1,xs.min():xs.max()+1]
    base=B[:,k*64:(k+1)*64,3]>0; h,w=f.shape[:2]; best=None
    for oy in range(max(0,61-h-8),min(64-h,61-h+3)+1):
        for ox in range(0,64-w+1):
            c=np.zeros((64,64),bool); c[oy:oy+h,ox:ox+w]=f[...,3]>0; d=(c!=base).sum()
            if best is None or d<best[0]: best=(d,oy,ox)
    d,oy,ox=best; c=np.zeros((64,64,4),'uint8'); c[oy:oy+h,ox:ox+w]=f
    mm=c[...,3]>0; pp=np.pad(mm,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; c[mm&~nb4,:3]=OUT
    cells.append(c); print(k,'diff',d)
st=np.concatenate(cells,1); Image.fromarray(st).save(f'{SP}/stances/{ST}_{AR}.png')
skinA=skinset(A[:,0:64]); nh=st.copy()
for k in range(N): sub=nh[:,k*64:(k+1)*64]; sub[headmask(sub.copy(),skinA)]=0
Image.fromarray(nh).save(f'{SP}/stances/{ST}_{AR}_nohead.png')
H=np.array(Image.open('../silentmeasure/public/sprites/body/human.png')); skinB=skinset(H[:,0:64]); head=[]
for k in range(N):
    hm=headmask(B[:,k*64:(k+1)*64],skinB); ys,xs=np.where(hm)
    head.append([round(float((xs.min()+xs.max())/2),1),round(float((ys.min()+ys.max())/2),1),int(ys.min()),0])
json.dump(head,open(f'{ST}_head.json','w'))
pv=Image.new('RGBA',(64*N,64),(21,26,34,255)); s_=Image.fromarray(st); pv.paste(s_,(0,0),s_); pv.convert('RGB').resize((256*N,256),Image.NEAREST).save(f'{ST}_{AR}_check.png')
