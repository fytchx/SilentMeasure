"""Emberhold (town hub instance) builder. Hand-laid layout -> baked ground chunks, minimap, map.json (same format as the Vigil).
Ground art: art/official/town/tiles.jpg (Gemini 4x4 sheet, 256 px cells). Props: public/sprites/props/*.png (tools/cut_town.py).
Edit the LAYOUT section and rerun: python3 tools/build_town.py"""
import json, math, os
import numpy as np
from PIL import Image
W = H = 120; T = 16; PX = W * T; CH = 512; OUT = 'public/maps/town'; PS = 1.25
rng = np.random.default_rng(11)
def h(x, y, s=0):
    v = (x * 374761393 + y * 668265263 + s * 982451653) & 0xffffffff; v = ((v ^ (v >> 13)) * 1274126177) & 0xffffffff
    return ((v ^ (v >> 16)) & 0xffffffff) / 4294967295
COB, COBF, FAN, DIRT, GRAVEL, TRACK, ROCKY, GRASS, GPATCH, WATER, PLANK, FOREST = range(12)
ter = np.full((H, W), GRASS, np.int8); yy, xx = np.mgrid[0:H, 0:W]
def noise(scale, seed):
    g = np.random.default_rng(seed).random((H // scale + 2, W // scale + 2)); im = Image.fromarray((g * 255).astype(np.uint8)).resize((W + 2 * scale, H + 2 * scale), Image.BICUBIC)
    return np.array(im)[scale:scale + H, scale:scale + W] / 255
n1, n2 = noise(9, 1), noise(4, 2)
def blob(cx, cy, rx, ry, t, rough=0.3, where=None):
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2; m = d < 1 - (n2 - 0.5) * rough * 2
    if where is not None: m &= where
    ter[m] = t; return m
def rect(x0, y0, x1, y1, t): ter[y0:y1, x0:x1] = t
def road(a, b, w=2.2, t=COB):
    (x0, y0), (x1, y1) = a, b; L = max(abs(x1 - x0), abs(y1 - y0)) * 2
    for i in range(L + 1):
        s = i / L; x = x0 + (x1 - x0) * s + math.sin(s * 5 + x0) * 1.2; y = y0 + (y1 - y0) * s + math.cos(s * 4 + y0) * 1.0
        d2 = (xx - x) ** 2 + (yy - y) ** 2; m = d2 < (w + n2 * 0.8) ** 2; keep = (ter != WATER) & (ter != FAN) & (ter != COBF) & (ter != PLANK)
        ter[m & keep] = t; m2 = (d2 < (w + 2.2) ** 2) & (ter == GRASS); ter[m2 & (n2 > 0.5)] = DIRT
# ================= LAYOUT =================
ter[n1 < 0.33] = GPATCH; ter[(n1 > 0.72)] = DIRT
R = {
  'square': dict(name='Chronolith Square', c=(60, 54)), 'market': dict(name='Market Row', c=(38, 80)), 'anvil': dict(name='The Anvil', c=(92, 60)),
  'yard': dict(name='Training Yard', c=(26, 58)), 'chapel': dict(name='Chapel of Embers', c=(34, 30)), 'pond': dict(name='Mirror Pond', c=(88, 26)),
  'inn': dict(name='Hearthstone Inn', c=(82, 84)), 'gate': dict(name='South Gate', c=(60, 100)),
}
blob(60, 60, 16, 13, FAN, 0.12)                 # the square
rect(52, 38, 69, 50, COBF)                       # Chronolith dais
blob(88, 26, 11, 6.5, WATER, 0.35); blob(100, 30, 5, 3, WATER, 0.4)
road((60, 72), (60, 106), 2.4); road((74, 60), (96, 60)); road((46, 60), (24, 58)); road((54, 46), (34, 36), 2.0)
road((66, 46), (80, 32), 2.0); road((70, 70), (82, 84), 2.0); road((50, 70), (38, 80), 2.0); road((60, 86), (92, 92), 1.6, DIRT); road((60, 88), (24, 92), 1.6, DIRT)
blob(26, 58, 9, 6, DIRT, 0.3); blob(92, 62, 8, 4, ROCKY, 0.4); blob(90, 92, 9, 6, TRACK, 0.3); blob(32, 38, 7, 4, GPATCH, 0.4)
rect(78, 28, 83, 31, PLANK)                      # dock
edge = np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]); forest = edge < 9 + (n2 * 4).astype(int); forest |= yy > 108
ter[forest] = FOREST
solid = np.zeros((H, W), bool); solid[(ter == WATER) | (ter == FOREST)] = True
# ---------- props ----------
props = []; anims = {}
SZ = {}
def sz(k):
    if k not in SZ:
        f = f'public/sprites/props/{k}.png' if os.path.exists(f'public/sprites/props/{k}.png') else f'public/sprites/props/{k}_0.png'
        SZ[k] = Image.open(f).size
    return SZ[k]
# footprint: (width fraction, depth in tiles) -> solid rect at the base
FOOT = dict(chronolith=(0.78, 5), forge=(0.85, 5), trainer_yard=(0.35, 3), vault=(0.9, 5), market=(0.85, 3), inn=(0.88, 6), chapel=(0.88, 6), gate=(1.0, 3), wall_roof=(1.0, 3),
            wall_a=(1.0, 3), wall_b=(1.0, 3), tower=(0.9, 4), well=(0.8, 2), stall=(0.85, 2), barrels=(0.8, 1), hay_cart=(0.8, 1), fountain_anim=(0.85, 3), bench=(0.8, 1), planter=(0.8, 1),
            notice_board=(0.6, 1), cypress=(0.3, 1), oak=(0.25, 1), hedge=(1.0, 1), fence_wood=(1.0, 1), coop=(0.8, 2), trough=(0.8, 1), logs=(0.8, 1), crates=(0.8, 1), grave_a=(0.6, 1),
            grave_b=(0.6, 1), celtic_cross=(0.5, 1), lamp_anim=(0.3, 1), banner_anim=(0.2, 1), crow_post=(0.3, 1), anvil=(0.7, 1), campfire_anim=(0.8, 1), dock_post=(0.5, 1), boulder=(0.8, 1))
ANIM = dict(fountain_anim=6, lamp_anim=5, banner_anim=6, campfire_anim=9, anvil=6, fireflies=5, portal_pad=6, crow=4, chimney_smoke=5, sand_wisp=7)
def free(tx, ty, r=2):
    for p in props:
        if abs(p['x'] / T - tx) < r and abs(p['y'] / T - ty) < r: return False
    return 0 < tx < W and 0 < ty < H and not solid[int(ty), int(tx)]
def put(k, tx, ty, flip=False, foot=True, **kw):
    x, y = round(tx * T + T / 2), round(ty * T + T / 2); p = dict(k=k, x=x, y=y, f=1 if flip else 0, **kw); props.append(p)
    if k in ANIM: anims[k] = dict(n=4, fps=ANIM[k])
    if foot and k in FOOT:
        wf, dp = FOOT[k]; w = sz(k)[0] * PS / T * wf / 2
        for cy in range(int(ty) - dp + 1, int(ty) + 1):
            for cx in range(int(round(tx - w)), int(round(tx + w)) + 1): solid[max(0, min(H - 1, cy)), max(0, min(W - 1, cx))] = True
    return p
# Chronolith on its dais, portal pad (return point) before the steps, Vesper beside it
put('chronolith', 60, 46, id='chronolith')
for dy in range(-1, 1):
    for dx in range(-2, 3): solid[46 + dy, 60 + dx] = False   # the steps are walkable
put('portal_pad', 60, 51, g=1); put('sand_wisp', 56, 50, foot=False); put('sand_wisp', 65, 49, True, foot=False)
put('lamp_anim', 52, 47); put('lamp_anim', 68, 47); put('banner_anim', 50, 42); put('banner_anim', 70, 42, True)
# the square
put('fountain_anim', 60, 64)
for a in range(6):
    ang = a / 6 * math.tau + 0.5; put('bench', 60 + math.cos(ang) * 8.5, 63 + math.sin(ang) * 6.5, a % 2 == 0)
for (x, y) in [(46, 54), (74, 54), (46, 68), (74, 68)]: put('lamp_anim', x, y)
for (x, y) in [(49, 58), (71, 58), (52, 71), (68, 71)]: put('planter', x, y)
put('notice_board', 68, 74); put('well', 49, 74); put('cat', 63, 70, foot=False)
# the anvil (blacksmith)
put('forge', 94, 57); put('anvil', 89, 62); put('logs', 101, 60); put('barrels', 86, 56); put('crates', 99, 62); put('lamp_anim', 84, 62); put('weapon_rack', 97, 63)
# training yard
put('trainer_yard', 25, 56); put('banner_anim', 33, 52); put('lamp_anim', 34, 60); put('armour_stand', 17, 59); put('weapon_rack', 20, 61)
# chapel and its churchyard
put('chapel', 36, 30); put('crow_post', 27, 34); put('crow', 45, 32, foot=False)
for i, (x, y) in enumerate([(24, 38), (27, 39), (30, 38), (24, 41), (28, 42), (31, 41)]): put(['grave_a', 'grave_b', 'celtic_cross'][i % 3], x, y, i % 2 == 0)
put('angel_statue', 21, 36); put('candles', 33, 37, foot=False); put('lamp_anim', 44, 37); put('hedge', 22, 44); put('hedge', 26, 44); put('hedge', 30, 44)
# mirror pond
put('dock_post', 78, 31); put('dock_post', 83, 31); put('rowboat', 80, 25, foot=False); put('reeds', 95, 31, foot=False); put('reeds', 79, 22, foot=False); put('reeds', 98, 25, foot=False)
put('bridge', 103, 30, foot=False)
for dy in range(-1, 2):
    for dx in range(-2, 3): solid[30 + dy, 103 + dx] = False
put('fireflies', 92, 33, foot=False); put('fireflies', 84, 20, foot=False); put('fireflies', 74, 30, foot=False); put('oak', 72, 24); put('cypress', 98, 22); put('bench', 86, 34)
# inn quarter
put('inn', 82, 82); put('barrels', 73, 84); put('wall_lantern', 74, 78, foot=False); put('campfire_anim', 74, 90); put('bench', 71, 92); put('bench', 77, 92, True); put('logs', 70, 88)
put('chimney_smoke', 85, 64, foot=False) if False else None
# market row + vault
put('market', 41, 78); put('stall', 32, 84); put('stall', 50, 84, True); put('barrels', 47, 80); put('hay_cart', 28, 88); put('crates', 36, 86); put('vault', 26, 75); put('lamp_anim', 45, 85); put('lamp_anim', 33, 76)
# farm lane
put('coop', 92, 92); put('trough', 86, 94); put('hay_cart', 98, 96, True); put('herbs', 84, 89, foot=False)
for x in range(84, 101, 2): put('fence_wood', x, 98)
for x in range(82, 99, 2): put('fence_wood', x, 88) if x not in (88, 90) else None
# houses along the south lanes (inn model as homes until more house art lands)
put('inn', 22, 98, True); put('inn', 100, 76, True); put('planter', 28, 100); put('barrels', 16, 100)
# south gate and wall
put('gate', 60, 107, id='south_gate')
for x in (51, 45): put('wall_a', x, 107)
for x in (69, 75): put('wall_b', x, 107)
put('tower', 39, 107); put('tower', 81, 107); put('wall_roof', 33, 107); put('wall_roof', 87, 107); put('wall_a', 27, 107); put('wall_b', 93, 107); put('tower', 21, 107); put('tower', 99, 107)
put('wall_lantern', 55, 104, foot=False); put('wall_lantern', 65, 104, True, foot=False)
for y in range(80, 104, 8): put('lamp_anim', 57, y)
# trees inside town on open grass
for i in range(160):
    tx, ty = 11 + h(i, 51) * (W - 22), 11 + h(i, 52) * (H - 26)
    if ter[int(ty), int(tx)] in (GRASS, GPATCH) and free(tx, ty, 4.5) and not any(abs(tx - r['c'][0]) < 7 and abs(ty - r['c'][1]) < 6 for r in R.values()):
        put(['oak', 'cypress', 'oak', 'boulder', 'herbs', 'cypress'][int(h(i, 53) * 6)], tx, ty, h(i, 54) > 0.5)
# forest wall: dense trees fill the border so the edge is woods, never void
for i in range(900):
    tx, ty = h(i, 61) * W, h(i, 62) * H
    if forest[int(ty), int(tx)] and all(abs(p['x'] / T - tx) > 2.6 or abs(p['y'] / T - ty) > 2.2 for p in props[-60:]):
        put(['oak', 'cypress', 'oak'][int(h(i, 63) * 3)], tx, ty, h(i, 64) > 0.5, foot=False)
props.sort(key=lambda p: p['y'])
# ---------- NPCs ----------
NPCS = [
  dict(id='vesper', name='Vesper', title='the Hourwarden', k='vesper', x=66, y=50, fps=4, ov='portal', action='timeline',
       lines=['You found the Chronolith. Good. It has been waiting for someone with an oath still burning.',
              'Every era the Ash touched still bleeds into this one. Walk into the past, end what festers there, and the present heals a little.',
              'The Ashen Vigil calls first. Its last brazier went dark the night the Warden broke.']),
  dict(id='smith', name='Brannoc', title='Blacksmith', k='smith', x=87, y=62, fps=6, ov='smith', action='forge',
       lines=['Bring me iron the Ash has tasted and I will make it sing.', 'Salvage what you find out there. Everything breaks down into something I can use.']),
  dict(id='trainer', name='Ser Aldric', title='Weapons Master', k='trainer', x=30, y=61, fps=5, ov='trainer', action='train',
       lines=['Footwork first. A Templar who stands still in a horde is a Templar they bury.', 'Come back with experience and I will sharpen what you learned.']),
  dict(id='quartermaster', name='Osric Fenn', title='Quartermaster', k='quartermaster', x=44, y=81, fps=4, ov='vendor', action='shop',
       lines=['Flasks, oils, charms. Coin talks, and today it talks cheap.']),
  dict(id='keeper', name='Mother Sable', title='Stash Keeper', k='keeper', x=30, y=79, fps=4, ov='stash', action='stash',
       lines=['What you leave with me stays with me. Across every era.']),
  dict(id='guard', name='Corporal Hale', title='Gate Guard', k='guard', x=64, y=103, fps=3, ov='turnin',
       lines=['Gate stays shut. Nothing out there but the Ash and whatever it raised.', 'The only road worth walking is through the Chronolith.']),
  dict(id='elder', name='Elder Maren', title='Town Elder', k='elder', x=70, y=76, fps=3, ov='quest', mode='wander', r=3,
       lines=['Emberhold is the last lit town for a hundred leagues. The Hourwarden says the past can be mended.',
              'Speak with Vesper at the Chronolith. If the Vigil can be rekindled, the rest of us may yet sleep.']),
  dict(id='bard', name='Wren', title='Wandering Bard', k='bard', x=78, y=90, fps=5, ov='bard',
       lines=['A song for the Templar? I am still writing the ending. Try not to die before I finish it.']),
  dict(id='villager_woman', name='Ilse', title='Villager', k='villager_woman', x=40, y=74, fps=6, mode='wander', r=6,
       lines=['Bread is short and the nights are long. Thank the Light for the lamps.']),
  dict(id='child', name='Pip', title='', k='child', x=58, y=66, fps=9, mode='wander', r=9, speed=34,
       lines=['Are you going through the big ring? Bring me back something from the past!']),
  dict(id='chicken1', k='props/chicken', x=90, y=94, fps=5, mode='wander', r=4, speed=10, talk=False),
  dict(id='chicken2', k='props/chicken', x=94, y=95, fps=5, mode='wander', r=4, speed=10, talk=False),
  dict(id='chicken3', k='props/chicken', x=88, y=96, fps=5, mode='wander', r=4, speed=10, talk=False),
  dict(id='cat', k='props/cat_walk', idle='props/cat_sit', x=56, y=70, fps=6, mode='wander', r=8, speed=16, talk=False),
]
for n in NPCS:
    n['x'] = n['x'] * T + 8; n['y'] = n['y'] * T + 8
    tx, ty = n['x'] // T, n['y'] // T; solid[ty, tx] = False
# ---------- bake ground ----------
src = Image.open('art/official/town/tiles.jpg').convert('RGB')
cell = lambda c, r: np.array(src.crop((c * 256, r * 256, c * 256 + 256, r * 256 + 256)).resize((128, 128), Image.LANCZOS)).astype(np.int16)
tiles = [cell(c, r) for r in range(4) for c in range(4)]
tiles.append(np.array(src.crop((8, 880, 152, 1024)).resize((128, 128), Image.LANCZOS)).astype(np.int16))  # 16: water
VAR = {COB: [0], COBF: [1], FAN: [2], DIRT: [4], GRAVEL: [5], TRACK: [6], ROCKY: [7], GRASS: [8, 9, 11], GPATCH: [10], WATER: [16], PLANK: [14, 15], FOREST: [8, 11]}
ORGANIC = (DIRT, GRAVEL, TRACK, ROCKY, GRASS, GPATCH, WATER, FOREST)
def pixel_terrain(x0, y0, w, hh):
    py, px = np.mgrid[y0:y0 + hh, x0:x0 + w]
    jx = (np.sin(py * 0.21 + px * 0.05) * 3 + np.sin(py * 0.07) * 4).astype(int) // 2 * 2
    jy = (np.cos(px * 0.19 + py * 0.04) * 3 + np.cos(px * 0.06) * 4).astype(int) // 2 * 2
    tx = np.clip((px + jx) // T, 0, W - 1); ty = np.clip((py + jy) // T, 0, H - 1)
    return ter[ty, tx], px, py
def bake_chunk(cx, cy):
    x0, y0 = cx * CH, cy * CH; w = min(CH, PX - x0); hh = min(CH, PX - y0)
    tm, px, py = pixel_terrain(x0, y0, w, hh); img = np.zeros((hh, w, 3), np.int16); bx, by = px // 128, py // 128
    for t, vs in VAR.items():
        m = tm == t
        if not m.any(): continue
        vi = ((bx * 7 + by * 13 + (bx * by) % 5) % len(vs))
        for k, v in enumerate(vs):
            mm = m & (vi == k); ly, lx = py[mm] % 128, px[mm] % 128
            if t in ORGANIC:
                fx = ((bx[mm] * 5 + by[mm] * 3) % 2) == 1; fy = ((bx[mm] + by[mm] * 7) % 3) == 1
                lx = np.where(fx, 127 - lx, lx); ly = np.where(fy, 127 - ly, ly)
            img[mm] = tiles[v][ly, lx]
    img[tm == FOREST] = img[tm == FOREST] * 0.55
    img[tm == WATER] = (img[tm == WATER] * 1.6 + np.array([6, 22, 26])).clip(0, 255).astype(np.int16)   # readable teal water
    wet = tm == WATER; rim = np.zeros_like(wet)
    for d in (2, 4, 6):
        for sh in [(0, d), (d, 0), (0, -d), (-d, 0)]: rim |= np.roll(wet, sh, (0, 1)) & ~wet
    img[rim] = (tiles[0][py[rim] % 128, px[rim] % 128] * 0.75).astype(np.int16)   # stone rim around water
    img = (img * 0.94 + np.array([2, 0, 0])).clip(0, 255)
    return Image.fromarray(img.astype(np.uint8)).quantize(128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
os.makedirs(OUT, exist_ok=True); n = math.ceil(PX / CH)
for f in os.listdir(OUT): os.remove(f'{OUT}/{f}')
for cy in range(n):
    for cx in range(n): bake_chunk(cx, cy).save(f'{OUT}/g_{cx}_{cy}.png', optimize=True)
COL = {COB: (120, 112, 100), COBF: (130, 122, 108), FAN: (128, 120, 106), DIRT: (104, 80, 56), GRAVEL: (92, 82, 70), TRACK: (90, 70, 50), ROCKY: (100, 84, 64), GRASS: (92, 96, 50), GPATCH: (98, 92, 54),
       WATER: (30, 60, 66), PLANK: (110, 76, 46), FOREST: (34, 44, 26)}
mm = np.zeros((H, W, 3), np.uint8)
for t, c in COL.items(): mm[ter == t] = c
for p in props:
    if p['k'] in ('fireflies', 'sand_wisp', 'crow', 'cat'): continue
    x, y = min(W - 1, p['x'] // T), min(H - 1, p['y'] // T); big = p['k'] in FOOT and FOOT[p['k']][1] >= 3
    if big: wd = int(sz(p['k'])[0] * PS / T * 0.4); mm[max(0, y - 4):y + 1, max(0, x - wd):x + wd + 1] = (52, 44, 40)
    elif p['k'] in ('oak', 'cypress'): mm[max(0, y - 1):y + 1, x] = (40, 52, 30)
Image.fromarray(mm).save(f'{OUT}/minimap.png')
spawn = dict(x=60 * T + 8, y=52 * T + 8)
OBJ = [dict(id='chronolith', name='The Chronolith', region='square', at=['chronolith'], icon='waystone', pct=0)]
json.dump(dict(name='Emberhold', w=W, h=H, tile=T, chunk=CH, spawn=spawn, ambient='0x9496bc', regions=R, objectives=OBJ, props=props, anims=anims, npcs=NPCS,
               solid=[''.join('#' if s else ('=' if ter[y, x] in (COB, COBF, FAN) else '.') for x, s in enumerate(row)) for y, row in enumerate(solid)]),
          open(f'{OUT}/map.json', 'w'), separators=(',', ':'))
print('props', len(props), 'chunks', n * n, 'MB', round(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6, 2))
