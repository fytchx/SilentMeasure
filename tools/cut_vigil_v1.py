"""B12 objective props + B13 natural borders -> public/sprites/props/. Rerun: python3 tools/cut_vigil_v1.py"""
import sys, numpy as np
from PIL import Image
sys.path.insert(0, 'tools'); from cutout import parts
PS = 1.25; OUT = 'public/sprites/props'
def clean(a):
    a = a.astype(int); m = (a[..., 3] > 0) & (a[..., 0] > a[..., 1] + 40) & (a[..., 2] > a[..., 1] + 40); a[m, :3] = (34, 24, 30)
    ex = np.clip(np.minimum(a[..., 0], a[..., 2]) - a[..., 1], 0, None); a[..., 0] -= ex; a[..., 2] -= ex; return a.clip(0, 255).astype(np.uint8)
def rows(path, dil=6):
    ps = parts(path, 1500, dil); ps.sort(key=lambda p: (p[0][0].start + p[0][0].stop) / 2); out = []; cur = []; last = None
    for p in ps:
        cy = (p[0][0].start + p[0][0].stop) / 2
        if last is not None and cy - last > 70: out.append(sorted(cur, key=lambda q: q[0][1].start)); cur = []
        cur.append(p); last = cy
    out.append(sorted(cur, key=lambda q: q[0][1].start)); return out
def save(ims, names, h):
    """Scale a group with one factor (tallest = h final px) and bottom/centre-align them on one canvas size."""
    k = h / PS / max(im.height for im in ims); W = max(round(im.width * k) for im in ims); H = max(round(im.height * k) for im in ims)
    for im, n in zip(ims, names):
        w, hh = max(1, round(im.width * k)), max(1, round(im.height * k))
        x = np.array(im.convert('RGBa').resize((w, hh), Image.LANCZOS).convert('RGBA')); x[..., 3] = np.where(x[..., 3] > 110, 255, 0)
        c = np.zeros((H, W, 4), np.uint8); c[H - hh:, (W - w) // 2:(W - w) // 2 + w] = clean(x); Image.fromarray(c).save(f'{OUT}/{n}.png', optimize=True)
R = rows('art/official/v1/B12_ashen_vigil_objectives.jpg')
print('B12 rows', [len(r) for r in R])
im = lambda r: [p[1] for p in r]
save(im(R[0]), ['obj_brazier_unlit'] + [f'obj_brazier_lit_{i}' for i in range(4)], 44)
save(im(R[1]), ['obj_altar_dark', 'obj_altar_lit'], 40)
save(im(R[2]), [f'obj_root_{i}' for i in range(4)] + ['obj_root_dead'], 40)
save(im(R[3]), ['obj_bell'] + [f'obj_bell_ring_{i}' for i in range(4)], 66)
save(im(R[4]), ['obj_chest'] + [f'obj_chest_open_{i}' for i in range(4)] + ['obj_chest_opened'], 30)
save(im(R[5]), ['obj_shrine_dim', 'obj_shrine_lit'], 56)
save(im(R[6]), ['obj_waystone'] + [f'obj_waystone_{i}' for i in range(4)], 52)
R = rows('art/official/v1/B13_ashen_vigil_natural_borders.jpg', 10)
print('B13 rows', [len(r) for r in R])
r0, r1, r2 = im(R[0]), im(R[1]), im(R[2])
for p, n, h in zip(r0, ['cliff_straight', 'cliff_in', 'cliff_out', 'wall_run', 'wall_end'], [96, 96, 96, 84, 80]): save([p], [n], h)
for p, n, h in zip(r1, ['bridge_broken', 'deadwood_s', 'deadwood_m', 'deadwood_l'], [92, 110, 140, 170]): save([p], [n], h)
for p, n, h in zip(r2, ['fog_bank', 'ravine_straight', 'ravine_corner', 'rubble_s', 'rubble_l'], [40, 70, 80, 40, 60]): save([p], [n], h)
R = rows('art/official/v1/B19_warden_throne_props.jpg', 10)
save([R[0][0][1]], ['warden_throne'], 120); save([R[0][1][1]], ['warden_throne_broken'], 110)
