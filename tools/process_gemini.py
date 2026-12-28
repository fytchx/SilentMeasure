import sys
from PIL import Image
import numpy as np
def proc(f,H=56):
    im=Image.open(f).convert('RGB'); a=np.array(im).astype(int)
    r,g,b=a[...,0],a[...,1],a[...,2]
    bg=((r>170)&(b>170)&(g<130))|((b-g>45)&(r-g>45))
    a2=a.copy(); a2[bg]=[15,15,20]
    q=np.array(Image.fromarray(a2.astype('uint8')).quantize(16,method=Image.Quantize.MEDIANCUT).convert('RGB'))
    ys,xs=np.where(~bg); y0s,y1=ys.min(),ys.max()+1; x0s,x1=xs.min(),xs.max()+1
    bh=(y1-y0s)/H; W=round((x1-x0s)/bh); out=np.zeros((H,W,4),'uint8')
    for j in range(H):
      for i in range(W):
        ya,yb=int(y0s+j*bh),int(y0s+(j+1)*bh); xa,xb=int(x0s+i*bh),int(x0s+(i+1)*bh)
        bgb=bg[ya:yb,xa:xb].reshape(-1)
        if bgb.mean()>0.5: continue
        blk=q[ya:yb,xa:xb].reshape(-1,3)[~bgb]
        cols,cnt=np.unique(blk,axis=0,return_counts=True); out[j,i,:3]=cols[cnt.argmax()]; out[j,i,3]=255
    c=np.zeros((64,64,4),'uint8'); x0=(64-W)//2; c[61-H:61,x0:x0+W]=out; return c
def chest(f,out,base='body_idle.png'):
    c=proc(f); bd=np.array(Image.open(base))
    top=c[:17].astype(int); R,G,B=top[...,0],top[...,1],top[...,2]
    skin=(R>140)&(R-B>40)&(R-B<120)&(G>110)
    keep=(top[...,3]>0)&~skin&((R+G+B)>=120); keep[:12]=False
    keep&=~((bd[:17,:,3]>0)&(np.arange(17)[:,None]<15))
    c[:17][~keep]=0
    m=c[...,3]>0;p=np.pad(m,1);nb=p[:-2,1:-1]|p[2:,1:-1]|p[1:-1,:-2]|p[1:-1,2:]
    c[nb&~m]=[11,11,16,255]; c[:15][(bd[:15,:,3]>0)&(c[:15,:,:3].sum(-1)==38)]=0
    Image.fromarray(c).save(out)
    hd=Image.fromarray(bd).crop((0,0,64,17)); ch=Image.fromarray(c)
    o=Image.new('RGBA',(64,64),(21,26,34,255)); o.paste(hd,(0,0),hd); o.paste(ch,(0,0),ch)
    o.resize((384,384),Image.NEAREST).save(out.split('/')[-1].replace('.png','_preview.png'))
if __name__=='__main__': chest(sys.argv[1],sys.argv[2])
