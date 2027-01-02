// Static world collision (DEC-018): tile grid + prop AABB/circle colliders.

export interface AABB { kind: 'aabb'; x: number; y: number; w: number; h: number; enabled?: boolean }
export interface Circle { kind: 'circle'; x: number; y: number; r: number; enabled?: boolean }
export type StaticCollider = AABB | Circle;

export class CollisionWorld {
  readonly colliders: StaticCollider[] = [];

  constructor(
    private readonly solidGrid: boolean[][],
    readonly tileSize: number,
  ) {}

  add(c: StaticCollider): void {
    this.colliders.push(c);
  }

  isSolidTile(tx: number, ty: number): boolean {
    const row = this.solidGrid[ty];
    if (!row || tx < 0 || tx >= row.length) return true; // outside map = solid
    return row[tx];
  }

  /** Push a circle out of every overlapping solid. Returns the resolved position. */
  resolveCircle(
    x: number, y: number, r: number, onHit?: (c: StaticCollider) => void,
  ): { x: number; y: number } {
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      const T = this.tileSize;
      const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
      const y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (!this.isSolidTile(tx, ty)) continue;
          const p = pushOutAABB(x, y, r, tx * T, ty * T, T, T);
          if (p) { x = p.x; y = p.y; moved = true; }
        }
      }
      for (const c of this.colliders) {
        if (c.enabled === false) continue;
        const p = c.kind === 'aabb'
          ? pushOutAABB(x, y, r, c.x, c.y, c.w, c.h)
          : pushOutCircle(x, y, r, c.x, c.y, c.r);
        if (p) { x = p.x; y = p.y; moved = true; onHit?.(c); }
      }
      if (!moved) break;
    }
    return { x, y };
  }
}

function pushOutAABB(x: number, y: number, r: number, bx: number, by: number, bw: number, bh: number) {
  const nx = Math.max(bx, Math.min(x, bx + bw));
  const ny = Math.max(by, Math.min(y, by + bh));
  let dx = x - nx, dy = y - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    return { x: nx + (dx / d) * r, y: ny + (dy / d) * r };
  }
  // Center inside box: exit via the nearest edge
  const l = x - bx, rt = bx + bw - x, t = y - by, b = by + bh - y;
  const m = Math.min(l, rt, t, b);
  if (m === l) dx = -(l + r), dy = 0;
  else if (m === rt) dx = rt + r, dy = 0;
  else if (m === t) dx = 0, dy = -(t + r);
  else dx = 0, dy = b + r;
  return { x: x + dx, y: y + dy };
}

function pushOutCircle(x: number, y: number, r: number, cx: number, cy: number, cr: number) {
  const dx = x - cx, dy = y - cy;
  const rr = r + cr;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return null;
  const d = Math.sqrt(d2) || 1e-3;
  return { x: cx + (dx / d) * rr, y: cy + (dy / d) * rr };
}
