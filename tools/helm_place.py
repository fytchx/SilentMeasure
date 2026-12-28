from PIL import Image
import numpy as np
from collections import deque
OUT=(24,14,20)
def comps(mask):
    H,W=mask.shape; lab=np.zeros((H,W),int); n=0; sizes={}
    for y0 in range(H):
        for x0 in range(W):
            if mask[y0,x0] and not lab[y0,x0]:
                n+=1; dq=deque([(y0,x0)]); lab[y0,x0]=n; c=0
                while dq:
                    y,x=dq.popleft(); c+=1
                    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
                        yy,xx=y+dy,x+dx
                        if 0<=yy<H and 0<=xx<W and mask[yy,xx] and not lab[yy,xx]: lab[yy,xx]=n; dq.append((yy,xx))
                sizes[n]=c
    return lab,sizes
def skinset(idle):
    top=idle[:13]; cols=top[top[...,3]>0][:,:3]
    cols=[tuple(c) for c in cols if not (c[0]<60 and c[1]<60)]
    return set(cols)
def headmask(fr,skin,lying=False):
    m=np.zeros(fr.shape[:2],bool)
    for y,x in zip(*np.where(fr[...,3]>0)):
        if tuple(fr[y,x,:3]) in skin: m[y,x]=True
    lab,s=comps(m)
    if not s: return m
    # head = largest skin component (hands are small)
    # head = skin component containing the topmost skin pixels (left-most when lying), clipped to head size
    if lying:
        cand=[(np.where(lab==k)[1].min(),k) for k in s if s[k]>=8]
    else:
        cand=[(np.where(lab==k)[0].min(),k) for k in s if s[k]>=8]
    k=min(cand)[1]; hm=lab==k
    ys,xs=np.where(hm)
    if lying: hm&=(np.arange(64)[None,:]<xs.min()+13)
    else: hm&=(np.arange(64)[:,None]<ys.min()+13)
    # grow 1px into outline pixels
    pp=np.pad(hm,1); nb=pp[:-2,1:-1]|pp[2:,1:-1]|pp[1:-1,:-2]|pp[1:-1,2:]
    outl=(fr[...,0]<60)&(fr[...,1]<60)&(fr[...,3]>0)
    return hm|(nb&outl)
def run(name):
    S=np.array(Image.open(f'../silentmeasure/public/sprites/chest/{name}.png'))
    helm=np.array(Image.open(f'helm_{name}_idle.png'))
    idle=S[:,0:64]; skin=skinset(idle)
    h0=headmask(idle,skin); y0s,x0s=np.where(h0); ref=(y0s.min(),(x0s.min()+x0s.max())/2, y0s.max())
    strip=np.zeros_like(S); nohead=S.copy()
    for i in range(28):
        fr=S[:,i*64:(i+1)*64]; hm=headmask(fr,skin,lying=i in (26,27))
        nh=fr.copy(); nh[hm]=0; nohead[:,i*64:(i+1)*64]=nh
        ys,xs=np.where(hm)
        rot={25:45,26:90,27:90}.get(i,0)
        H=Image.fromarray(helm)
        if rot: H=H.rotate(rot,resample=Image.NEAREST,expand=False,center=(ref[1],(ref[0]+ref[2])/2))
        Ha=np.array(H); hy,hx=np.where(Ha[...,3]>0)
        # align helm's center to head center
        cy=(ys.min()+ys.max())/2; cx=(xs.min()+xs.max())/2
        hcy=(hy.min()+hy.max())/2; hcx=(hx.min()+hx.max())/2
        if rot==0:  # align top-left-ish: top of head to top of helm's head part, center x
            dy=ys.min()-ref[0]; dx=int(round(cx-ref[1]))
        else:
            dy=int(round(cy-hcy)); dx=int(round(cx-hcx))
        out=np.zeros((64,64,4),'uint8')
        for y,x in zip(hy,hx):
            yy,xx=y+dy,x+dx
            if 0<=yy<64 and 0<=xx<64: out[yy,xx]=Ha[y,x]
        strip[:,i*64:(i+1)*64]=out
    Image.fromarray(strip).save(f'../silentmeasure/public/sprites/headCover/{name}_helm.png')
    Image.fromarray(nohead).save(f'../silentmeasure/public/sprites/chest/{name}_nohead.png')
    comp=Image.new('RGBA',(64*28,64),(21,26,34,255)); b=Image.fromarray(nohead); hl=Image.fromarray(strip); comp.paste(b,(0,0),b); comp.paste(hl,(0,0),hl)
    comp.save(f'helmcomp_{name}.png')
if __name__=="__main__":
  for n in ("judgment","wrathbound"): run(n)
  a=Image.open('helmcomp_judgment.png'); b=Image.open('helmcomp_wrathbound.png')
  sel=[0,4,6,7,9,11,13,16,20,23,25,26]
  c=Image.new('RGB',(64*len(sel),128))
  for k,i in enumerate(sel):
      c.paste(a.crop((i*64,0,i*64+64,64)),(k*64,0)); c.paste(b.crop((i*64,0,i*64+64,64)),(k*64,64))
  c.resize((c.width*2,256),Image.NEAREST).save('helm_check.png')
  