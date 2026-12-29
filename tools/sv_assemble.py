import numpy as np
from PIL import Image
OUT=np.array([24,14,20]); SP='../silentmeasure/public/sprites'
F=np.load('sv_figs.npy',allow_pickle=True).item()
px=np.concatenate([f[f[...,3]>0][:,:3] for f in F['run']+F['atk']]).astype('uint8')
q=Image.fromarray(px.reshape(-1,1,3)).quantize(13,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
pal=np.array(q.getpalette()[:39]).reshape(-1,3)
p=px.astype(int); blue=p[(p[:,2]>170)&(p[:,2]>p[:,0]+70)]
lum=blue.sum(1); hi=blue[lum>=np.median(lum)].mean(0); lo=blue[lum<np.median(lum)].mean(0)
print('blues',hi.round(),lo.round(),len(blue))
pal=np.vstack([pal,hi.round(),lo.round(),OUT]).astype(int)
def snap(f):
    f=f.copy(); m=f[...,3]>0; c=f[m][:,:3].astype(int); f[m,:3]=pal[((c[:,None]-pal[None])**2).sum(-1).argmin(1)]; return f
def place(f,target):
    f=snap(f); h,w=f.shape[:2]; base=target[...,3]>0; best=None
    by=np.where(base)[0]; feet=by.max()
    for oy in range(max(0,feet-h-2),min(64-h,feet-h+3)+1):
        for ox in range(max(0,-w+1),64-w+1):
            c=np.zeros((64,64),bool); c[oy:oy+h,ox:ox+w]=f[...,3]>0; d=(c!=base).sum()
            if best is None or d<best[0]: best=(d,oy,ox)
    d,oy,ox=best; c=np.zeros((64,64,4),'uint8'); c[oy:oy+h,ox:ox+w]=f
    m=c[...,3]>0; pp=np.pad(m,1); nb4=pp[:-2,1:-1]&pp[2:,1:-1]&pp[1:-1,:-2]&pp[1:-1,2:]; c[m&~nb4,:3]=OUT
    return c
B=np.array(Image.open(f'{SP}/body/human.png')); cell=lambda s,i:s[:,i*64:(i+1)*64]
src={}
for i in range(6): src[4+i]=F['run'][i]
idle=F['2h'][0]
for i in (0,1,2,3,10,15,19): src[i]=idle
src[11]=src[12]=F['atk'][0]; src[13]=src[14]=F['atk'][1]
for i in (16,17,18): src[i]=F['atk'][2]
for i in (20,21,22): src[i]=F['death'][0]
src[23]=src[24]=F['death'][1]; src[25]=F['death'][2]; src[26]=src[27]=F['death'][3]
strip=np.zeros((64,64*28,4),'uint8')
for i in range(28): strip[:,i*64:(i+1)*64]=place(src[i],cell(B,i))
Image.fromarray(strip).save(f'{SP}/chest/stormveil.png')
# stance strips aligned to base stance strips
for st,key in (('1hs','1h_shield_melee'),('2h','2h_melee')):
    S=np.array(Image.open(f'{SP}/stances/{key}.png'))
    out=np.concatenate([place(F[st][k],cell(S,k)) for k in range(5)],1)
    Image.fromarray(out).save(f'{SP}/stances/{key}_stormveil.png')
pv=Image.new('RGBA',strip.shape[1::-1],(21,26,34,255)); s=Image.fromarray(strip); pv.paste(s,(0,0),s)
pv.convert('RGB').resize((64*28*2,128),Image.NEAREST).save('sv_strip_check.png')
print('colors',len(pal))
