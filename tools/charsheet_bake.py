"""Bake a Gemini character sheet (4x charsheet layout: 8/7/5 cells of 256px) into
chest/<id>.png (28-frame strip, armor+helm baked) and stances/<stance>_<id>.png (5 frames).
usage: python3 tools/charsheet_bake.py raw.jpg <armor_id> <stance_strip_key> [dy]"""
import sys
from PIL import Image
import numpy as np
raw,aid,st=sys.argv[1:4]; dy=int(sys.argv[4]) if len(sys.argv)>4 else 1
UNIQ=[0,2,4,5,6,7,8,9,11,13,16,20,23,25,26]
MAP=[0,0,2,2,4,5,6,7,8,9,0,11,11,13,13,0,16,16,16,0,20,20,20,23,23,25,26,26]
a=np.roll(np.array(Image.open(raw).convert('RGB').resize((2048,768),Image.NEAREST)).astype(int),dy,0)
s=np.median(a.reshape(192,4,512,4,3)[:,1:3,:,1:3].transpose(0,2,1,3,4).reshape(192,512,4,3),axis=2).astype(np.uint8)
d=abs(s.astype(int)-[255,0,255]).sum(2)
si=s.astype(int); mag=np.minimum(si[...,0],si[...,2])-si[...,1]
fg=(d>150)&(mag<55)
q=Image.fromarray(s[fg].reshape(-1,1,3)).quantize(15,method=Image.Quantize.MEDIANCUT)
pal=np.array(q.getpalette()[:45]).reshape(15,3); cols=pal[np.array(q).reshape(-1)]
cols[cols.sum(1)<90]=[24,14,20]
out=np.zeros((192,512,4),np.uint8); out[fg,:3]=cols; out[fg,3]=255
al=out[...,3]>0; n=sum(np.roll(np.roll(al,y,0),x,1) for y in(-1,0,1) for x in(-1,0,1))-al
out[al&(n<2)]=0
cell=lambda r,c:out[r*64:(r+1)*64,c*64:(c+1)*64]
uniq=dict(zip(UNIQ,[cell(0,c) for c in range(8)]+[cell(1,c) for c in range(7)]))
Image.fromarray(np.concatenate([uniq[i] for i in MAP],1)).save(f'public/sprites/chest/{aid}.png')
Image.fromarray(np.concatenate([cell(2,c) for c in range(5)],1)).save(f'public/sprites/stances/{st}_{aid}.png')
print('baked',aid,st)
