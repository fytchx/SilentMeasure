"""Flow clip -> looping sprite strip for the engine (public/sprites/<key>.png, horizontal, equal cells, feet on bottom edge).
usage: python3 tools/flow_loop.py clip.mp4 out.png HEIGHT N [loop|once] [start_s end_s]
loop: finds the walk period and takes N evenly spaced frames from one cycle. once: N frames evenly over [start,end]."""
import sys, subprocess, tempfile, glob, os
import numpy as np
from PIL import Image
from scipy import ndimage
clip, out, H, N = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
mode = sys.argv[5] if len(sys.argv) > 5 else 'loop'
d = tempfile.mkdtemp(); subprocess.run(['ffmpeg', '-v', 'error', '-i', clip, f'{d}/f%04d.png'], check=True)
files = sorted(glob.glob(f'{d}/*.png'))
def key(a):
    a = a.astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    bg = (r - g > 90) & (b - g > 60)                       # any magenta shade
    fg = ndimage.binary_opening(~bg, iterations=1)
    lab, n = ndimage.label(ndimage.binary_dilation(fg, iterations=6))
    if n:
        sizes = ndimage.sum(fg, lab, range(1, n + 1)); keep = np.argmax(sizes) + 1
        big = [i + 1 for i, s in enumerate(sizes) if s > sizes.max() * 0.15] # main body + big detached bits; drops watermark
        fg &= np.isin(lab, big)
    # despill: pull magenta out of edge pixels
    a = a.copy(); m = np.minimum(a[..., 0], a[..., 2]); a[..., 0] = np.where(fg, np.minimum(a[..., 0], a[..., 1] + (m - a[..., 1]) // 3 + 40), a[..., 0])
    return a.astype(np.uint8), fg
frames = [np.array(Image.open(f).convert('RGB')) for f in files]
small = [np.array(Image.fromarray(f).resize((160, 90))).astype(float) for f in frames]
T = len(frames)
if mode == 'loop':
    lags = list(range(1, min(100, T // 2)))
    e = np.array([np.mean([np.abs(small[t] - small[t + L]).mean() for t in range(0, T - L, 3)]) for L in lags])
    sel = [i for i, L in enumerate(lags) if L >= 12]; k, c = np.polyfit([lags[i] for i in sel], e[sel], 1)
    det = e - (k * np.array(lags) + c)                      # remove slow drift, keep the cycle dip
    best = min(((det[i], lags[i]) for i in range(len(lags)) if 18 <= lags[i] <= 60))
    P = int(os.environ.get('PERIOD', best[1])); s = T // 4; idx = [s + round(k * P / N) for k in range(N)]
    print('period', P, 'frames', idx)
else:
    a, b = float(sys.argv[6]) * 24, float(sys.argv[7]) * 24; idx = [round(a + k * (b - a) / (N - 1)) for k in range(N)]
keyed = [key(frames[i]) for i in idx]
boxes = []
for a, m in keyed:
    y, x = np.where(m); top, bot = y.min(), y.max(); torso = m[top: top + (bot - top) // 2]
    cx = int(np.where(torso)[1].mean()); boxes.append((cx, bot, x.min(), x.max(), top))
L = max(b[0] - b[2] for b in boxes); R = max(b[3] - b[0] for b in boxes); U = max(b[1] - b[4] for b in boxes)
ry = np.where(keyed[0][1])[0]; sc = H / (ry.max() - ry.min() + 1)
cw, ch = max(1, round((L + R + 1) * sc)), max(1, round((U + 1) * sc))
strip = Image.new('RGBA', (cw * N, ch))
for k, ((a, m), (cx, bot, *_)) in enumerate(zip(keyed, boxes)):
    rgba = np.zeros((U + 1, L + R + 1, 4), np.uint8); src = np.dstack([a, m * 255]).astype(np.uint8)
    y0 = bot - U; sy0 = max(0, y0); x0 = cx - L; sx0 = max(0, x0); sx1 = min(a.shape[1], cx + R + 1)
    rgba[sy0 - y0:, sx0 - x0: sx1 - x0] = src[sy0: bot + 1, sx0: sx1]
    im = Image.fromarray(rgba).resize((cw, ch), Image.LANCZOS); x = np.array(im)
    x[..., 3] = np.where(x[..., 3] > 140, 255, 0); x[x[..., 3] == 0] = 0
    r, g, b = [x[..., i].astype(int) for i in range(3)]; spill = (r - g > 18) & (b - g > 18)   # magenta-tinted soot/edges -> neutral
    for i in (0, 2): x[..., i] = np.where(spill, np.minimum(x[..., i], g + 10), x[..., i])
    strip.paste(Image.fromarray(x), (k * cw, 0))
os.makedirs(os.path.dirname(out) or '.', exist_ok=True); strip.save(out); print('wrote', out, strip.size, 'cell', cw, ch)
