"""V1 enemy + boss sheets (art/official/v1/B17..B20) -> one packed atlas for every run enemy.
Each sheet is a grid; cells with content become frames, in reading order, per animation row.
Output: public/sprites/enemies/atlas_<n>.png + atlas.json {frames: {id: {anim: [[x,y,w,h,page,ax,ay],...]}}}
ax/ay = anchor (feet centre) inside the frame. Rerun: python3 tools/cut_v1.py"""
import json, os, numpy as np
from PIL import Image
import sys; sys.path.insert(0, 'tools'); from cutout import key
SRC = 'art/official/v1'; OUT = 'public/sprites/enemies'
STD = [('idle', 6), ('walk', 6), ('attack', 6), ('hit', 6), ('death', 6)]   # (anim, grid columns)
# id -> (sheet(s), target height px of the idle pose, row layout)
ROSTER = {
  'ghoul': ('B17_ghoul', 33), 'bonewalker': ('B17_bonewalker', 36), 'gravebrute': ('B17_gravebrute', 58), 'ash_wisp': ('B17_ash_wisp', 26),
  'ashen_archer': ('B17_ashen_archer', 36), 'corpse_hound': ('B17_corpse_hound', 24), 'bell_acolyte': ('B17_bell_acolyte', 36), 'mire_lurker': ('B17_mire_lurker', 44),
}
for k, (f, hh) in list(ROSTER.items()): ROSTER['elite_' + k] = ('B18_elite_' + k, round(hh * 1.15))
def cells(img, fg, y0, y1, ncol, x0=0, x1=None):
    x1 = x1 or img.shape[1]; cw = (x1 - x0) / ncol; out = []
    for c in range(ncol):
        a, b = int(x0 + c * cw), int(x0 + (c + 1) * cw); m = fg[y0:y1, a:b]
        if m.sum() > 400: out.append((a, b, m))
    return out
def row_frames(img, fg, y0, y1, ncol):
    cs = cells(img, fg, y0, y1, ncol)
    ys = [np.nonzero(m.any(1))[0] for _, _, m in cs]; top = min(y.min() for y in ys); bot = max(y.max() for y in ys) + 1
    fr = []
    for a, b, m in cs:
        xs = np.nonzero(m.any(0))[0]; l, r = xs.min(), xs.max() + 1
        rgba = np.dstack([img[y0 + top:y0 + bot, a + l:a + r], m[top:bot, l:r] * 255]).astype(np.uint8)
        fr.append((rgba, (b - a) / 2 - l))   # anchor x = cell centre
    return fr
def bands(fg, n):
    """n row bands: split at the emptiest scanlines near the even split points."""
    H = fg.shape[0]; dens = fg.sum(1); cuts = [0]
    for i in range(1, n):
        c = int(H * i / n); w = int(H / n * 0.3); seg = dens[c - w:c + w]; cuts.append(c - w + int(np.argmin(seg)))
    cuts.append(H); return list(zip(cuts[:-1], cuts[1:]))
def despill(x):
    x = x.astype(int); m = (x[..., 3] > 0) & (x[..., 0] > x[..., 1] + 40) & (x[..., 2] > x[..., 1] + 40); x[m, :3] = (34, 24, 30)
    ex = np.clip(np.minimum(x[..., 0], x[..., 2]) - x[..., 1], 0, None)   # magenta cast: pull red and blue back to green
    c = ex > 6; x[..., 0] -= ex; x[..., 2] -= ex
    x[..., 2] = np.where(c, x[..., 1] - (x[..., 0] - x[..., 1]) // 2, x[..., 2]); return x.clip(0, 255).astype(np.uint8)
def scale(frames, k):
    out = []
    for rgba, ax in frames:
        im = Image.fromarray(rgba); w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
        x = np.array(im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')); x[..., 3] = np.where(x[..., 3] > 110, 255, 0); out.append((despill(x), ax * k))
    return out
anims = {}
def enemy(id_, sheet, hh, layout):
    img, fg = key(f'{SRC}/{sheet}.jpg') if isinstance(sheet, str) else sheet
    raw = {}
    for (name, ncol), (y0, y1) in zip(layout, bands(fg, len(layout))): raw[name] = row_frames(img, fg, y0, y1, ncol)
    first = list(raw.values())[0][0][0]; k = hh / first.shape[0]
    anims[id_] = {n: scale(f, k) for n, f in raw.items()}
for id_, (sheet, hh) in ROSTER.items(): enemy(id_, sheet, hh, STD)
# Warden Vael (boss) across three sheets, 80 px; Hollow Bellringer 62 px
def multi(id_, parts, hh):
    raw = {}
    for sheet, layout in parts:
        img, fg = key(f'{SRC}/{sheet}.jpg')
        for (name, ncol), (y0, y1) in zip(layout, bands(fg, len(layout))): raw[name] = row_frames(img, fg, y0, y1, ncol)
    first = raw['idle'][0][0]; k = hh / first.shape[0]; anims[id_] = {n: scale(f, k) for n, f in raw.items()}
multi('warden_vael', [('B19_warden_vael_locomotion', [('idle', 6), ('walk', 6)]), ('B19_warden_vael_attacks', [('sweep', 8), ('slam', 8), ('beam', 8)]),
                      ('B19_warden_vael_phase2_death', [('phase2', 8), ('death', 10)])], 80)
multi('hollow_bellringer', [('B20_hollow_bellringer', [('idle', 6), ('walk', 6), ('attack', 8), ('summon', 6), ('death', 8)])], 62)
# ---- shelf-pack every frame into 2048 pages ----
items = [(id_, n, i, fr) for id_, a in anims.items() for n, fs in a.items() for i, fr in enumerate(fs)]
items.sort(key=lambda t: -t[3][0].shape[0])
P = 2048; pages = [np.zeros((P, P, 4), np.uint8)]; x = y = rowh = 0; meta = {}
for id_, n, i, (rgba, ax) in items:
    h, w = rgba.shape[:2]
    if x + w + 1 > P: x = 0; y += rowh + 1; rowh = 0
    if y + h > P: pages.append(np.zeros((P, P, 4), np.uint8)); x = y = rowh = 0
    pages[-1][y:y + h, x:x + w] = rgba
    meta.setdefault(id_, {}).setdefault(n, [None] * len(anims[id_][n]))[i] = [x, y, w, h, len(pages) - 1, round(ax, 1), h]
    x += w + 1; rowh = max(rowh, h)
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    if f.startswith('atlas'): os.remove(f'{OUT}/{f}')
used = []
for j, p in enumerate(pages):
    ys = np.nonzero(p[..., 3].any(1))[0]; hgt = int(ys.max()) + 1; hgt = 1 << (hgt - 1).bit_length()
    Image.fromarray(p[:hgt]).save(f'{OUT}/atlas_{j}.png', optimize=True); used.append(hgt)
json.dump(dict(pages=len(pages), frames=meta), open(f'{OUT}/atlas.json', 'w'), separators=(',', ':'))
print('frames', len(items), 'pages', used, {k: {n: len(v) for n, v in a.items()} for k, a in list(anims.items())[:3]}, {k: {n: len(v) for n, v in anims[k].items()} for k in ['warden_vael', 'hollow_bellringer']})
bad = {k: {n: len(v) for n, v in a.items()} for k, a in anims.items() if k not in ('warden_vael', 'hollow_bellringer') and [len(a[n]) for n in a] != [4, 6, 6, 2, 6]}
print('non-standard', bad)
