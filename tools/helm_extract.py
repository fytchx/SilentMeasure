from grid import load, sample
from PIL import Image
import numpy as np
OUT=[24,14,20]
a,bg=load('helms_raw.jpg'); p=11.15
def head_ref(fr):
    # head top row and head center x (rows top..top+8), using skin-ish + any pixels
    ys,xs=np.where(fr[...,3]>0); top=ys.min()
    band=fr[top:top+9,:,3]>0; hx=np.where(band.any(0))[0]
    return top,(hx.min()+hx.max())/2
res={}
for name,(x0,x1) in (('judgment',(327,580)),('wrathbound',(765,1017))):
    f=sample(a,bg,p,10.7,0.8,(x0,x1,0,a.shape[0]))
    m=f[...,3]>0; px=f[m][:,:3]
    own=np.array(Image.fromarray(px.reshape(-1,1,3).astype('uint8')).quantize(16,method=Image.Quantize.MEDIANCUT).getpalette()[:48]).reshape(-1,3)
    q=px.astype(int); f[m,:3]=own[((q[:,None]-own[None])**2).sum(-1).argmin(1)]
    ys,xs=np.where(f[...,3]>0); f=f[ys.min():ys.max()+1,xs.min():xs.max()+1]
    S=np.array(Image.open(f'../silentmeasure/public/sprites/chest/{name}.png')); idle=S[:,0:64]
    h,w=f.shape[:2]; best=None
    for ox in range(0,64-w+1):
        c=np.zeros((64,64,4),'uint8'); c[61-h:61,ox:ox+w]=f
        d=((c[30:61,:,3]>0)!=(idle[30:61,:,3]>0)).sum()
        if best is None or d<best[0]: best=(d,ox,c)
    c=best[2]; print(name,'ox',best[1],'diff',best[0])
    helm=c.copy(); helm[17:]=0
    # outline ring
    mm=helm[...,3]>0; pp=np.pad(mm,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; helm[mm&~nb4,:3]=OUT
    res[name]=(helm,head_ref(idle))
    Image.fromarray(helm).save(f'helm_{name}_idle.png')
def place(helm,ref,frame,rot=0):
    top0,cx0=ref; out=np.zeros((64,64,4),'uint8')
    hm=helm
    if rot: hm=np.rot90(helm,rot).copy()
    top,cx=head_ref(frame)
    ys,xs=np.where(hm[...,3]>0)
    if rot:
        # dead/fall: put helm where the frame's leftmost head pixels are
        fy,fx=np.where(frame[...,3]>0); y0=fy.min()
        hy,hx=ys.min(),xs.min(); dy=y0-hy-1; dx=fx.min()-hx-1
    else:
        dy=top-top0; dx=int(round(cx-cx0))
    for y,x in zip(ys,xs):
        yy,xx=y+dy,x+dx
        if 0<=yy<64 and 0<=xx<64: out[yy,xx]=hm[y,x]
    return out
for name,(helm,ref) in res.items():
    S=np.array(Image.open(f'../silentmeasure/public/sprites/chest/{name}.png'))
    strip=np.zeros((64,64*28,4),'uint8')
    for i in range(28):
        fr=S[:,i*64:(i+1)*64]
        rot=1 if i in (26,27) else 0
        if i==25: rot=0
        strip[:,i*64:(i+1)*64]=place(helm,ref,fr,rot)
    import os; os.makedirs('../silentmeasure/public/sprites/headCover',exist_ok=True)
    Image.fromarray(strip).save(f'../silentmeasure/public/sprites/headCover/{name}_helm.png')
    comp=Image.new('RGBA',(64*28,64),(21,26,34,255)); b=Image.fromarray(S); hl=Image.fromarray(strip); comp.paste(b,(0,0),b); comp.paste(hl,(0,0),hl)
    comp.save(f'helmcomp_{name}.png')
