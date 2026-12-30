"""Recolor a baked armor strip: bronze plate -> steel, tan trim -> gold, keep saturated reds and the outline.
usage: python3 tools/recolor_steel.py public/sprites/chest/judgment.png [...more pngs]  (in place)"""
import sys, colorsys
import numpy as np
from PIL import Image
def steel(h, l, s):
    if (h < 0.03 or h > 0.9) and s > 0.55: return colorsys.hls_to_rgb(h, l ** 0.8, s)      # tabard reds
    if 0.03 <= h < 0.15 and l > 0.55: return colorsys.hls_to_rgb(0.12, min(1, l ** 0.75), 0.75)  # trim -> gold
    return colorsys.hls_to_rgb(0.6, l ** 0.62, s * 0.18)                                  # plate -> steel
for p in sys.argv[1:]:
    a = np.array(Image.open(p).convert('RGBA'))
    cols = {}
    m = (a[..., 3] > 0) & ~((a[..., 0] == 24) & (a[..., 1] == 14) & (a[..., 2] == 20))
    for y, x in zip(*np.where(m)):
        k = tuple(a[y, x, :3])
        if k not in cols:
            h, l, s = colorsys.rgb_to_hls(*(v / 255 for v in k)); cols[k] = [round(v * 255) for v in steel(h, l, s)]
        a[y, x, :3] = cols[k]
    Image.fromarray(a).save(p); print('recolored', p, len(cols), 'colours')
