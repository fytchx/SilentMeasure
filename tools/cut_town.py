"""Emberhold (town hub) art: cut Gemini sheets in art/official/town/ into game sprites.
Statics -> public/sprites/props/<k>.png (drawn at PROP_SCALE 1.25, so sizes below are final px / 1.25).
Animated loops -> public/sprites/props/<k>_0..3.png (bottom-aligned on one shared box per strip, no jitter).
NPCs -> public/sprites/npc/<id>_0..3.png + public/ui/portrait_<id>.png (dialogue portraits from the still sheet).
Overhead markers -> public/ui/ov_<k>.png. Rerun after replacing a sheet: python3 tools/cut_town.py"""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, 'tools'); from cutout import key, parts, down
SRC = 'art/official/town'; PS = 1.25
import cutout
_down = cutout.down
def down(im, h):   # despill: JPEG magenta fringe -> dark outline colour
    x = np.array(_down(im, h)).astype(int); r, g, b = x[..., 0], x[..., 1], x[..., 2]
    m = (x[..., 3] > 0) & (r > g + 40) & (b > g + 40); x[m, :3] = (34, 24, 30); return Image.fromarray(x.astype(np.uint8))
os.makedirs('public/sprites/props', exist_ok=True); os.makedirs('public/sprites/npc', exist_ok=True)
def save(im, path, h):
    down(im, max(4, round(h))).save(path, optimize=True)
def ordered(path, minpx=3000, dil=12):
    ps = parts(path, minpx, dil); ps.sort(key=lambda p: (round(((p[0][0].start + p[0][0].stop) / 2) / 160), p[0][1].start)); return ps
# ---- statics ----
B = ['chronolith_dormant', 'chronolith', 'forge', 'trainer_yard', 'vault', 'market', 'inn', 'chapel', 'gate', 'wall_roof', 'wall_a', 'wall_b', 'tower']
BH = dict(chronolith_dormant=230, chronolith=230, forge=165, trainer_yard=140, vault=150, market=140, inn=180, chapel=190, gate=150, wall_roof=115, wall_a=115, wall_b=115, tower=150)
D = ['lamp', 'wall_lantern', 'well', 'stall', 'barrels', 'hay_cart', 'fountain', 'bench', 'planter', 'notice_board', 'campfire', 'cypress', 'oak', 'hedge', 'fence_wood', 'cat', 'crow_post', 'coop', 'trough', 'banner_pole', 'logs', 'herbs', 'bridge', 'dock_post']
DH = dict(lamp=72, wall_lantern=44, well=78, stall=86, barrels=46, hay_cart=56, fountain=96, bench=30, planter=30, notice_board=62, campfire=34, cypress=130, oak=125, hedge=30, fence_wood=28, cat=18, crow_post=66, coop=60, trough=22, banner_pole=82, logs=32, herbs=32, bridge=56, dock_post=34)
for names, hs, f, dl in [(B, BH, 'buildings.jpg', 3), (D, DH, 'dressing.jpg', 10)]:
    ps = ordered(f'{SRC}/{f}', 1500, dl)
    print(f, len(ps), 'pieces for', len(names))
    if len(ps) != len(names): print([ (p[0][1].start, p[0][0].start, p[1].size) for p in ps]); continue
    for n, (sl, im) in zip(names, ps): save(im, f'public/sprites/props/{n}.png', hs[n] / PS)
# ---- strips: rows of 4 frames ----
def strips(path, nrows_expected, gap=6, cuts=None):
    a, fg = key(path); rows = np.where(fg.any(1))[0]; bands = []; s = rows[0]
    for i in range(1, len(rows)):
        if rows[i] - rows[i - 1] > gap: bands.append((s, rows[i - 1] + 1)); s = rows[i]
    bands.append((s, rows[-1] + 1)); bands = [b for b in bands if b[1] - b[0] > 12]
    if cuts:   # explicit row boundaries where rows touch
        bands = []
        for y0, y1 in cuts:
            r = np.where(fg[y0:y1].any(1))[0]; bands.append((y0 + r[0], y0 + r[-1] + 1))
    out = []
    for y0, y1 in bands:
        cols = np.where(fg[y0:y1].any(0))[0]; segs = []; s = cols[0]
        for i in range(1, len(cols)):
            if cols[i] - cols[i - 1] > 4: segs.append([s, cols[i - 1] + 1]); s = cols[i]
        segs.append([s, cols[-1] + 1])
        while len(segs) > 4:   # merge the closest gap until 4 frames remain (fireflies, smoke puffs)
            g = [segs[i + 1][0] - segs[i][1] for i in range(len(segs) - 1)]; i = int(np.argmin(g)); segs[i][1] = segs[i + 1][1]; del segs[i + 1]
        frames = []
        for x0, x1 in segs:
            m = fg[y0:y1, x0:x1]; frames.append((x0, x1, m))
        # shared box: widest frame, bottom aligned, frames centred on their own column centre-of-mass of the lowest 30% (feet)
        W = max(x1 - x0 for x0, x1, _ in frames) + 8; Hh = y1 - y0 + 4; imgs = []
        for x0, x1, m in frames:
            ys, xs = np.nonzero(m); low = ys > ys.max() - (ys.max() - ys.min()) * 0.3; cx = x0 + int(xs[low].mean())
            X0 = cx - W // 2; crop = np.zeros((Hh, W, 4), np.uint8)
            for xx in range(W):
                sx = X0 + xx
                if 0 <= sx < a.shape[1]:
                    col = fg[y0:y1, sx]; crop[2:2 + (y1 - y0), xx, :3] = a[y0:y1, sx]; crop[2:2 + (y1 - y0), xx, 3] = col * 255
            # keep only pixels within this frame's own column span (neighbour frames excluded)
            lo, hi = x0 - X0, x1 - X0; crop[:, :max(0, lo), 3] = 0; crop[:, max(0, hi):, 3] = 0
            imgs.append(Image.fromarray(crop))
        out.append(imgs)
    print(path, 'bands', len(out), [len(r) for r in out], 'expected', nrows_expected); return out
def save_strip(imgs, base, h):
    # scale all frames by the same factor (based on tallest content)
    hs = [np.nonzero(np.array(im)[..., 3])[0] for im in imgs]; top = min(x.min() for x in hs if len(x)); bot = max(x.max() for x in hs if len(x))
    k = h / max(1, bot - top + 1)
    for i, im in enumerate(imgs):
        im = im.crop((0, top, im.width, bot + 1)); w = max(1, round(im.width * k)); x = np.array(im.resize((w, max(1, round(im.height * k))), Image.LANCZOS))
        x[..., 3] = np.where(x[..., 3] > 128, 255, 0); xi = x.astype(int); m = (x[..., 3] > 0) & (xi[..., 0] > xi[..., 1] + 40) & (xi[..., 2] > xi[..., 1] + 40); x[m, :3] = (34, 24, 30)
        Image.fromarray(x).save(f'{base}_{i}.png', optimize=True)
NPC1 = [('vesper', 44), ('smith', 50), ('trainer', 50), ('guard', 50), ('bard', 48)]
NPC2 = [('quartermaster', 48), ('keeper', 48), ('villager_woman', 46), ('elder', 45), ('child', 32)]
for spec, f in [(NPC1, 'npcanim1.jpg'), (NPC2, 'npcanim2.jpg')]:
    rows = strips(f'{SRC}/{f}', 5)
    for (n, hh), fr in zip(spec, rows): save_strip(fr, f'public/sprites/npc/{n}', hh)
CRIT = [('portal_pad', 44, 'p'), ('campfire_anim', 36, 'p'), ('chimney_smoke', 40, 'p'), ('banner_anim', 82, 'p'), ('chicken', 16, 'p'), ('crow', 14, 'p')]
WAT = [('fountain_anim', 96, 'p'), ('lamp_anim', 72, 'p'), ('anvil', 34, 'p'), ('cat_walk', 14, 'p'), ('cat_sit', 16, 'p'), ('fireflies', 26, 'p')]
for spec, f, cuts in [(CRIT, 'critters.jpg', None), (WAT, 'water.jpg', [(0, 210), (210, 412), (412, 548), (548, 632), (632, 738), (738, 832)])]:
    rows = strips(f'{SRC}/{f}', 6, cuts=cuts)
    for (n, hh, _), fr in zip(spec, rows): save_strip(fr, f'public/sprites/props/{n}', hh / PS)
# overhead markers + sand wisp
rows = strips(f'{SRC}/emotes.jpg', 4, cuts=[(0, 220), (220, 430), (430, 610), (610, 832)])
OV = ['quest', 'turnin', 'smith', 'trainer', 'vendor', 'stash', 'portal', 'bard']
for i, im in enumerate(rows[0] + rows[1]):
    ys = np.nonzero(np.array(im)[..., 3])[0]; im = im.crop((0, ys.min(), im.width, ys.max() + 1)); a = np.array(im); xs = np.nonzero(a[..., 3].any(0))[0]
    down(Image.fromarray(a[:, xs.min():xs.max() + 1]), 20).save(f'public/ui/ov_{OV[i]}.png', optimize=True)
save_strip(rows[2], 'public/ui/ov_arrow', 14); save_strip(rows[3], 'public/sprites/props/sand_wisp', 40 / PS)
# dialogue portraits from the still sheet (head and shoulders)
ps = ordered(f'{SRC}/npcs.jpg', 3000, 10); NP = ['vesper', 'smith', 'trainer', 'quartermaster', 'keeper', 'guard', 'villager_woman', 'elder', 'child', 'bard']
print('npc stills', len(ps))
for n, (sl, im) in zip(NP, ps):
    a = np.array(im); hgt = a.shape[0]; crop = Image.fromarray(a[: int(hgt * 0.5)]); down(crop, 96).save(f'public/ui/portrait_{n}.png', optimize=True)
