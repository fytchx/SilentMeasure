"""Ashen Vigil (Map 1) builder. Hand-laid regions + seeded detail -> baked ground chunks, minimap, map.json.
Ground art: art/official/m1_tiles_raw.jpg (Gemini 4x4 tile sheet). Props: public/sprites/props/*.png.
Edit LAYOUT below and rerun: python3 tools/build_vigil.py"""
import json, math, os
import numpy as np
from PIL import Image
W = H = 200; T = 16; PX = W * T; CH = 512; OUT = 'public/maps/vigil'
rng = np.random.default_rng(7)
def h(x, y, s=0):
    v = (x * 374761393 + y * 668265263 + s * 982451653) & 0xffffffff; v = ((v ^ (v >> 13)) * 1274126177) & 0xffffffff
    return ((v ^ (v >> 16)) & 0xffffffff) / 4294967295
# terrain ids
FLAG, MOSSFLAG, GRASS, MUD, MARSH, COBBLE, DEEP, VOID = range(8)
ter = np.full((H, W), GRASS, np.int8)
yy, xx = np.mgrid[0:H, 0:W]
def noise(scale, seed):
    g = rng.random((H // scale + 2, W // scale + 2)); im = Image.fromarray((g * 255).astype(np.uint8)).resize((W + 2 * scale, H + 2 * scale), Image.BICUBIC)
    return np.array(im)[scale:scale + H, scale:scale + W] / 255
n1, n2 = noise(10, 1), noise(5, 2)
def blob(cx, cy, rx, ry, t, rough=0.35, where=None):
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2; m = d < 1 - (n2 - 0.5) * rough * 2
    if where is not None: m &= where
    ter[m] = t; return m
# base: grass / mud mottling
ter[n1 < 0.38] = MUD
# REGIONS (tile coords)
R = {
  'sunken_nave':   dict(name='Sunken Nave', c=(100, 112)),
  'weeping_graves':dict(name='Weeping Graves', c=(158, 112)),
  'drowned_ford':  dict(name='Drowned Ford', c=(44, 118)),
  'hollow_bough':  dict(name='Hollow Bough', c=(52, 50)),
  'vigils_plinth': dict(name="Vigil's Plinth", c=(100, 34)),
}
# Drowned Ford: marsh with deep pools, a flagstone altar island
blob(44, 118, 30, 24, MARSH, 0.5); blob(40, 126, 14, 9, DEEP, 0.5); blob(56, 104, 8, 6, DEEP, 0.6); blob(30, 104, 7, 5, DEEP, 0.6)
blob(44, 113, 5.5, 4.5, FLAG, 0.15)
# Sunken Nave: ruined floor
blob(100, 112, 17, 13, FLAG, 0.3); blob(100, 112, 17, 13, MOSSFLAG, 0.3, where=n2 > 0.62)
# Vigil's Plinth: big monastery plaza
blob(100, 34, 24, 16, FLAG, 0.2); blob(100, 34, 24, 16, MOSSFLAG, 0.2, where=n2 > 0.66)
# Weeping Graves: grass with mud lanes
blob(158, 112, 26, 30, GRASS, 0.4)
# Hollow Bough: mud around the oak
blob(52, 50, 20, 16, MUD, 0.5)
# roads (cobble) from the nave to each region
def road(a, b, w=2.2):
    (x0, y0), (x1, y1) = a, b; L = max(abs(x1 - x0), abs(y1 - y0)) * 2
    for i in range(L + 1):
        t = i / L; x = x0 + (x1 - x0) * t + math.sin(t * 6 + x0) * 3; y = y0 + (y1 - y0) * t + math.cos(t * 5 + y0) * 2
        m = (xx - x) ** 2 + (yy - y) ** 2 < (w + n2 * 1.2) ** 2; ter[m & (ter != DEEP)] = np.where(ter[m & (ter != DEEP)] == MARSH, MARSH, COBBLE)
        m2 = ((xx - x) ** 2 + (yy - y) ** 2 < (w + 2.5) ** 2) & (ter == GRASS); ter[m2 & (n2 > 0.45)] = MUD
road((100, 100), (100, 50)); road((116, 112), (134, 112)); road((84, 114), (62, 116)); road((90, 101), (62, 60)); road((100, 125), (100, 185), 1.8)
# border: dark void ring (solid)
edge = np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]); ter[edge < 7 + (n2 * 3).astype(int)] = VOID
solid = np.zeros((H, W), bool); solid[(ter == DEEP) | (ter == VOID)] = True
# ---------- props ----------
DRESS = ['rubble','fallen_column','stone_pew','candles','glass_shards','banner','celtic_cross','angel_statue','open_grave','grave_cage','wreath','wood_marker','reeds','rowboat','boulder','root_arch','mushrooms','gibbet','weapon_rack','crates','tent','armour_stand','signpost','cart_wheel']
SZ = {k: Image.open(f'public/sprites/props/{k}.png').size for k in ['brazier','pillar_broken','pillar','grave_a','grave_b','sarcophagus','dead_tree','great_oak','bones','knight_statue','ruin_wall','cart','fence','waystone'] + DRESS}
COLL = dict(brazier=0.4, pillar_broken=0.6, pillar=0.45, grave_a=0.4, grave_b=0.4, sarcophagus=0.9, dead_tree=0.35, great_oak=1.4, knight_statue=0.8, ruin_wall=1.0, cart=0.9, fence=0.9, waystone=0.6,
            rubble=0.7, fallen_column=0.8, stone_pew=0.8, celtic_cross=0.4, angel_statue=0.5, grave_cage=0.8, rowboat=0.8, boulder=0.8, gibbet=0.2, weapon_rack=0.7, crates=0.8, tent=0.8, signpost=0.2)
decals = []   # (key, px, py) baked flat into the ground chunks
DECAL = {}
props = []
def free(x, y, r=2):
    x0, y0 = int(x / T), int(y / T)
    for p in props:
        if abs(p['x'] - x) < r * T and abs(p['y'] - y) < r * T: return False
    return 0 < x0 < W and 0 < y0 < H and not solid[y0, x0]
def put(k, tx, ty, flip=False, **kw):
    x, y = round(tx * T + T / 2), round(ty * T + T / 2); props.append(dict(k=k, x=x, y=y, f=1 if flip else 0, **kw))
    r = COLL.get(k)
    if r:
        w = SZ[k][0] / T * r / 2
        for cx in range(int(tx - w), int(tx + w) + 1): solid[int(ty), max(0, min(W - 1, cx))] = True
    return props[-1]
# Sunken Nave: pillar ring, broken walls, waystone, two lit braziers
for i in range(10):
    a = i / 10 * math.tau; px, py = 100 + math.cos(a) * 13, 112 + math.sin(a) * 9.5
    put('pillar' if h(i, 3) > 0.45 else 'pillar_broken', px, py)
put('obj_waystone', 100, 104, id='waystone'); put('brazier', 95, 106, lit=True); put('brazier', 105, 106, lit=True)
put('ruin_wall', 88, 120); put('ruin_wall', 112, 121, True); put('bones', 93, 117); put('sarcophagus', 106, 116)
# Vigil's Plinth: statue, colonnades, ruined monastery walls, lit braziers
put('knight_statue', 100, 30, id='plinth_statue'); props.append(dict(k='warden_throne', x=100 * T + 8, y=22 * T + 8, f=0, id='warden_throne'))
for i in range(6):
    put('pillar', 86 + i * 0, 24 + i * 4) if False else None
for j, x in enumerate([84, 116]):
    for i in range(5): put('pillar' if h(j, i) > 0.3 else 'pillar_broken', x, 22 + i * 6, x > 100)
for i in range(7): put('ruin_wall', 82 + i * 6, 17, i % 2 == 1)
put('brazier', 96, 34, lit=True); put('brazier', 104, 34, lit=True)
# Weeping Graves: rows of graves, sarcophagi, fences, 3 objective braziers (unlit)
for gy in range(92, 134, 5):
    for gx in range(140, 178, 4):
        if h(gx, gy) > 0.28 and free((gx + h(gx, gy, 1)) * T, gy * T, 1.5): put('grave_a' if h(gx, gy, 2) > 0.5 else 'grave_b', gx + h(gx, gy, 1) * 1.5, gy)
for i, (bx, by) in enumerate([(150, 98), (170, 112), (152, 128)]):
    props[:] = [p for p in props if abs(p['x'] - (bx * T + 8)) > 40 or abs(p['y'] - (by * T + 8)) > 40]
    put('obj_brazier_unlit', bx, by, id=f'vigil_brazier_{i}')
for i in range(6): put('fence', 138 + i * 3, 86, i % 2 == 1)
put('sarcophagus', 162, 104); put('sarcophagus', 145, 120)
# Hollow Bough: the great oak, dead trees, bones, 3 blighted root spots (objective)
put('great_oak', 52, 48, id='great_oak')
for i, (rx, ry) in enumerate([(45, 52), (60, 51), (53, 42)]): props.append(dict(k='obj_root', x=rx * T + 8, y=ry * T + 8, id=f'blighted_root_{i}'))
for i in range(14):
    a = h(i, 9) * math.tau; d = 10 + h(i, 8) * 9; tx, ty = 52 + math.cos(a) * d * 1.3, 50 + math.sin(a) * d
    if free(tx * T, ty * T, 3): put('dead_tree' if h(i, 7) > 0.4 else 'bones', tx, ty, h(i, 6) > 0.5)
put('cart', 76, 72, True)
# Drowned Ford: altar island objective, fences and bones on the shore
props.append(dict(k='obj_altar_dark', x=44 * T + 8, y=113 * T + 8, id='ford_altar'))
props.append(dict(k='obj_shrine_dim', x=34 * T + 8, y=130 * T + 8, id='sunken_crown'))
props.append(dict(k='obj_bell', x=60 * T + 8, y=40 * T + 8, id='bell_arch'))
for i in range(8):
    tx, ty = 20 + h(i, 21) * 50, 96 + h(i, 22) * 44
    if free(tx * T, ty * T, 3) and ter[int(ty), int(tx)] in (GRASS, MUD): put('dead_tree' if i % 2 else 'bones', tx, ty, i % 3 == 0)
# wilderness scatter
for i in range(260):
    tx, ty = 6 + h(i, 31) * (W - 12), 6 + h(i, 32) * (H - 12)
    if any(abs(tx - c[0]) < 22 and abs(ty - c[1]) < 18 for c in [r['c'] for r in R.values()]): continue
    if ter[int(ty), int(tx)] in (GRASS, MUD) and free(tx * T, ty * T, 4):
        k = ['dead_tree', 'bones', 'grave_a', 'pillar_broken', 'dead_tree', 'grave_b'][int(h(i, 33) * 6)]
        put(k, tx, ty, h(i, 34) > 0.5)
# natural borders (B13): cliffs north, ravine east, dead forest everywhere, ruined wall runs and rubble; the edge is never a void
def edge_put(k, tx, ty, fl=False): props.append(dict(k=k, x=int(tx * T + 8), y=int(ty * T + 8), f=1 if fl else 0))
for i in range(0, W, 7):
    edge_put('cliff_straight' if i % 14 else 'cliff_out', i + 3, 6 + h(i, 91) * 2, h(i, 92) > 0.5)
    edge_put(['deadwood_l', 'deadwood_m', 'deadwood_s'][i % 3], i + 1 + h(i, 93) * 4, H - 2 - h(i, 94) * 3, h(i, 95) > 0.5)
    if i % 21 == 0: edge_put('rubble_l', i + 4, H - 7)
for j in range(8, H - 4, 8):
    edge_put(['deadwood_m', 'deadwood_l', 'deadwood_s'][j % 3], 2 + h(j, 96) * 3, j, h(j, 97) > 0.5)
    edge_put('ravine_straight' if j % 24 else 'ravine_corner', W - 4, j)
    if j % 32 == 0: edge_put('wall_run', 7, j + 3)
for (x, y) in [(3, 3), (W - 4, 3), (3, H - 3), (W - 4, H - 3)]: edge_put('deadwood_l', x, y)
edge_put('bridge_broken', 70, 180); edge_put('wall_end', 12, 96); edge_put('rubble_s', 14, 60)
# ---------- dressing pass (Gemini dressing + decal sheets, 2026-12-31) ----------
def scatter(keys, cx, cy, rx, ry, n, seed, r=2.0, terr=(GRASS, MUD, FLAG, MOSSFLAG, COBBLE), avoid=None):
    placed = 0
    for i in range(n * 6):
        if placed >= n: break
        a = h(i, seed) * math.tau; d = math.sqrt(h(i, seed + 1)); tx, ty = cx + math.cos(a) * rx * d, cy + math.sin(a) * ry * d
        if not (5 < tx < W - 6 and 5 < ty < H - 6) or ter[int(ty), int(tx)] not in terr: continue
        if abs(tx - 100) < 5 and abs(ty - 113) < 4: continue
        if free(tx * T, ty * T, r): put(keys[int(h(i, seed + 2) * len(keys))], tx, ty, h(i, seed + 3) > 0.5); placed += 1
def dec(keys, cx, cy, rx, ry, n, seed, terr=None):
    for i in range(n):
        a = h(i, seed) * math.tau; d = math.sqrt(h(i, seed + 1)); tx, ty = cx + math.cos(a) * rx * d, cy + math.sin(a) * ry * d
        if not (4 < tx < W - 4 and 4 < ty < H - 4) or ter[int(ty), int(tx)] in (DEEP, VOID): continue
        if terr and ter[int(ty), int(tx)] not in terr: continue
        decals.append((keys[int(h(i, seed + 2) * len(keys))], int(tx * T + h(i, seed + 4) * T), int(ty * T + h(i, seed + 5) * T), h(i, seed + 3) > 0.5))
# Sunken Nave: pews in rows, rubble, fallen columns, candles, shattered glass, banners
for row in range(2):
    for k in range(3):
        if free((94 + k * 4) * T, (115 + row * 3) * T, 1.2): put('stone_pew', 94 + k * 4 + (2 if k > 0 else 0), 115 + row * 3)
for x, y in [(94, 104), (106, 104), (99, 109), (102, 109)]:
    if free(x * T, y * T, 1): put('candles', x, y)
put('banner', 90, 103); put('banner', 110, 103, True)
scatter(['rubble', 'fallen_column', 'rubble', 'glass_shards', 'candles'], 100, 112, 20, 15, 20, 101, 1.8)
dec(['flagstones', 'wax', 'pottery', 'blood', 'bones_flat', 'scorch', 'flagstones'], 100, 112, 18, 13, 26, 111)
# Weeping Graves: crosses, angels, open graves, cages, wreaths, wooden markers
scatter(['celtic_cross', 'wood_marker', 'celtic_cross', 'wood_marker', 'open_grave', 'wreath'], 158, 112, 27, 30, 50, 201, 1.1)
scatter(['angel_statue', 'grave_cage'], 158, 112, 22, 26, 6, 211, 3)
dec(['leaves', 'moss', 'footprints', 'bones_flat', 'leaves', 'wax'], 158, 112, 28, 32, 40, 221)
# Drowned Ford: reeds in the marsh shallows, boats, boulders, mushrooms
scatter(['reeds'], 44, 118, 32, 26, 70, 301, 0.9, terr=(MARSH,))
scatter(['rowboat', 'boulder', 'boulder', 'mushrooms'], 44, 118, 34, 28, 20, 311, 2.2, terr=(MARSH, MUD, GRASS))
dec(['puddle', 'moss', 'roots', 'puddle'], 44, 118, 32, 26, 30, 321)
# Hollow Bough: root arches, gibbets, mushrooms, boulders
for x, y, f in [(43, 58, False), (63, 44, True)]:
    if free(x * T, y * T, 3): put('root_arch', x, y, f)
scatter(['gibbet', 'mushrooms', 'mushrooms', 'boulder', 'mushrooms', 'boulder'], 52, 50, 22, 18, 28, 401, 1.8)
dec(['roots', 'leaves', 'leaves_feather', 'roots', 'moss'], 52, 50, 22, 18, 34, 411)
# Vigil's Plinth: a war camp before the statue
for x, y, f in [(90, 40, False), (110, 40, True)]:
    if free(x * T, y * T, 3): put('tent', x, y, f)
for x, y in [(88, 30), (112, 30), (90, 25), (110, 25)]:
    if free(x * T, y * T, 1.5): put('banner', x, y, x > 100)
for x, y in [(97, 32), (103, 32)]:
    if free(x * T, y * T, 1): put('candles', x, y)
scatter(['weapon_rack', 'crates', 'armour_stand', 'crates', 'weapon_rack'], 100, 36, 22, 14, 18, 501, 2.0)
decals.append(('chalk_circle', 100 * T, 33 * T, False))
dec(['flagstones', 'coins_shield', 'scorch', 'footprints', 'flagstones'], 100, 34, 22, 14, 22, 511)
# Roads: signposts at the junctions, spilled wheels and crates, weeds between cobbles
for x, y in [(103, 99), (117, 109), (83, 111), (91, 98)]:
    if free(x * T, y * T, 1.5): put('signpost', x, y)
dec(['cobble_weeds', 'gravel', 'footprints', 'cobble_weeds'], 100, 100, 95, 95, 700, 601, terr=(COBBLE,))
# Wilderness: boulders, mushrooms, old markers, wheels between regions
for i in range(260):
    tx, ty = 8 + h(i, 701) * (W - 16), 8 + h(i, 702) * (H - 16)
    if any(abs(tx - c[0]) < 20 and abs(ty - c[1]) < 16 for c in [r['c'] for r in R.values()]): continue
    if ter[int(ty), int(tx)] in (GRASS, MUD) and free(tx * T, ty * T, 3):
        put(['boulder', 'mushrooms', 'wood_marker', 'cart_wheel', 'boulder', 'rubble'][int(h(i, 703) * 6)], tx, ty, h(i, 704) > 0.5)
dec(['leaves', 'moss', 'gravel', 'bones_flat', 'leaves_feather', 'roots'], 100, 100, 96, 96, 1400, 801, terr=(GRASS, MUD))
for k in set(d[0] for d in decals): DECAL[k] = np.array(Image.open(f'art/official/decals/{k}.png').convert('RGBA')).astype(np.int16)
spawn = dict(x=100 * T + 8, y=113 * T + 8)
for dy in range(-2, 3):
    for dx in range(-3, 4): solid[113 + dy, 100 + dx] = False
# ---------- bake ground ----------
src = Image.open('art/official/m1_tiles_raw.jpg').convert('RGB')
tile = [np.array(src.crop((c * 512, r * 512, c * 512 + 512, r * 512 + 512)).resize((128, 128), Image.LANCZOS)).astype(np.int16) for r in range(4) for c in range(4)]
VAR = {FLAG: [0, 1, 3], MOSSFLAG: [2], GRASS: [4, 5, 6, 7], MUD: [9, 10, 11], MARSH: [12], DEEP: [13], COBBLE: [14, 15], VOID: [10]}
def pixel_terrain(x0, y0, w, hh):
    py, px = np.mgrid[y0:y0 + hh, x0:x0 + w]
    # wobble borders in 2 px steps so edges read as hand-drawn
    jx = (np.sin(py * 0.21 + px * 0.05) * 3 + np.sin(py * 0.07) * 4).astype(int) // 2 * 2
    jy = (np.cos(px * 0.19 + py * 0.04) * 3 + np.cos(px * 0.06) * 4).astype(int) // 2 * 2
    tx = np.clip((px + jx) // T, 0, W - 1); ty = np.clip((py + jy) // T, 0, H - 1)
    return ter[ty, tx], px, py
def bake_chunk(cx, cy):
    x0, y0 = cx * CH, cy * CH; w = min(CH, PX - x0); hh = min(CH, PX - y0)
    tm, px, py = pixel_terrain(x0, y0, w, hh); img = np.zeros((hh, w, 3), np.int16)
    bx, by = px // 128, py // 128
    for t, vs in VAR.items():
        m = tm == t
        if not m.any(): continue
        vi = ((bx * 7 + by * 13 + (bx * by) % 5) % len(vs))
        for k, v in enumerate(vs):
            mm = m & (vi == k); ly, lx = py[mm] % 128, px[mm] % 128
            if t in (GRASS, MUD, MARSH, DEEP, VOID):   # organic textures: mirror per block to hide repeats
                fx = ((bx[mm] * 5 + by[mm] * 3) % 2) == 1; fy = ((bx[mm] + by[mm] * 7) % 3) == 1
                lx = np.where(fx, 127 - lx, lx); ly = np.where(fy, 127 - ly, ly)
            img[mm] = tile[v][ly, lx]
    # shading: deep water darker, void darkest, shorelines get a dark rim, dithered
    img[(tm == FLAG) | (tm == MOSSFLAG) | (tm == COBBLE)] = img[(tm == FLAG) | (tm == MOSSFLAG) | (tm == COBBLE)] * 0.8
    img[tm == DEEP] = img[tm == DEEP] * 0.6; img[tm == VOID] = img[tm == VOID] * 0.55
    wet = (tm == MARSH) | (tm == DEEP)
    rim = np.zeros_like(wet)
    for d in (2, 4):
        for sh in [(0, d), (d, 0), (0, -d), (-d, 0)]: rim |= np.roll(wet, sh, (0, 1)) & ~wet
    img[rim] = img[rim] * 0.72
    # flat decals, alpha-pasted (cropped to this chunk)
    for k, dx, dy, fl in decals:
        d = DECAL[k][:, ::-1] if fl else DECAL[k]; dh, dw = d.shape[:2]; X, Y = dx - dw // 2 - x0, dy - dh // 2 - y0
        if X >= w or Y >= hh or X + dw <= 0 or Y + dh <= 0: continue
        sx0, sy0 = max(0, -X), max(0, -Y); sx1, sy1 = min(dw, w - X), min(dh, hh - Y)
        sub = d[sy0:sy1, sx0:sx1]; m = sub[..., 3] > 0; reg = img[Y + sy0:Y + sy1, X + sx0:X + sx1]
        reg[m] = (reg[m] * 0.2 + sub[..., :3][m] * 0.8).astype(np.int16)
    # cold, low-contrast grade so actors pop
    img = (img * 0.92 + np.array([0, 2, 6])).clip(0, 255)
    return Image.fromarray(img.astype(np.uint8)).quantize(96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
os.makedirs(OUT, exist_ok=True); n = math.ceil(PX / CH)
for cy in range(n):
    for cx in range(n): bake_chunk(cx, cy).save(f'{OUT}/g_{cx}_{cy}.png', optimize=True)
# ---------- minimap (1 px per tile, stylised) ----------
COL = {FLAG: (118, 116, 110), MOSSFLAG: (98, 104, 84), GRASS: (86, 78, 52), MUD: (72, 60, 48), MARSH: (40, 66, 70), DEEP: (22, 38, 46), COBBLE: (128, 124, 116), VOID: (10, 10, 14)}
mm = np.zeros((H, W, 3), np.uint8)
for t, c in COL.items(): mm[ter == t] = c
mm = (mm * (0.9 + (n2[..., None] - 0.5) * 0.2)).clip(0, 255).astype(np.uint8)
for p in props:
    if p['k'] in ('marker',): continue
    x, y = p['x'] // T, p['y'] // T; mm[max(0, y - 1):y + 1, x] = (34, 30, 30)
Image.fromarray(mm).save(f'{OUT}/minimap.png')
OBJ = [
  dict(id='rekindle', name='Rekindle the Vigil', region='weeping_graves', at=['vigil_brazier_0', 'vigil_brazier_1', 'vigil_brazier_2'], icon='brazier', pct=10),
  dict(id='hold_ford', name='Hold the Ford', region='drowned_ford', at=['ford_altar'], icon='flag', pct=10),
  dict(id='purge_bough', name='Purge the Bough', region='hollow_bough', at=['blighted_root_0', 'blighted_root_1', 'blighted_root_2'], icon='root', pct=10),
  dict(id='oath_plinth', name='Oath of the Plinth', region='vigils_plinth', at=['plinth_statue'], icon='discovery', pct=5),
  dict(id='warden_vael', name='Warden Vael', region='vigils_plinth', at=['plinth_statue'], icon='boss', pct=20),
  dict(id='bellringer', name='Hollow Bellringer', region='hollow_bough', at=['bell_arch'], icon='elite', pct=10),
  dict(id='oath_mire', name='Oath of the Mire', region='drowned_ford', at=['sunken_crown'], icon='oath', pct=12),
  dict(id='waystone', name='Waystone', region='sunken_nave', at=['waystone'], icon='waystone', pct=0),
]
json.dump(dict(name='Ashen Vigil', w=W, h=H, tile=T, chunk=CH, spawn=spawn, regions=R, objectives=OBJ, props=props, anims={'obj_root': dict(n=4, fps=5)},
               solid=[''.join('#' if s else ('~' if ter[y, x] == MARSH else ('=' if ter[y, x] == COBBLE else '.')) for x, s in enumerate(row)) for y, row in enumerate(solid)]),
          open(f'{OUT}/map.json', 'w'), separators=(',', ':'))
print('props', len(props), 'chunks', n * n, 'MB', round(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6, 2))
