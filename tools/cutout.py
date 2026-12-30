"""Key a flat-magenta Gemini sheet and cut each object out. parts(path) -> [(slice, RGBA image)]; down(im, h) -> game-size sprite."""
from PIL import Image
import numpy as np
from scipy import ndimage
def key(path):
    a = np.array(Image.open(path).convert('RGB')).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    bg = (r > 150) & (b > 150) & (g < 120) & (abs(r - b) < 90)
    return a, ndimage.binary_opening(~bg, iterations=2)
def parts(path, minpx=3000, dil=12):
    a, fg = key(path); lab, n = ndimage.label(ndimage.binary_dilation(fg, iterations=dil)); out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        m = (lab[sl] == i + 1) & fg[sl]
        if m.sum() >= minpx: out.append((sl, Image.fromarray(np.dstack([a[sl], m * 255]).astype(np.uint8))))
    return out
def down(im, h):
    w = max(1, round(im.width * h / im.height)); x = np.array(im.resize((w, h), Image.LANCZOS))
    x[..., 3] = np.where(x[..., 3] > 128, 255, 0); return Image.fromarray(x)
