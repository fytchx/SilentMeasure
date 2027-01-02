// 2D spatial hash (64px cells). Queries touch only the 3x3 cells around a point.
export interface HashItem { x: number; y: number }

export class SpatialHash<T extends HashItem> {
  private readonly cells = new Map<number, T[]>();
  private readonly spare: T[][] = [];

  constructor(readonly cell = 64) {}

  private key(cx: number, cy: number): number {
    return (cx + 1024) * 4096 + (cy + 1024);
  }

  clear(): void {
    for (const arr of this.cells.values()) { arr.length = 0; this.spare.push(arr); }
    this.cells.clear();
  }

  insert(item: T): void {
    const k = this.key(Math.floor(item.x / this.cell), Math.floor(item.y / this.cell));
    let arr = this.cells.get(k);
    if (!arr) { arr = this.spare.pop() ?? []; this.cells.set(k, arr); }
    arr.push(item);
  }

  /** Calls fn for every item in the 3x3 cells around (x, y). Return true to stop early. */
  forNear(x: number, y: number, fn: (item: T) => boolean | void): void {
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const arr = this.cells.get(this.key(cx + dx, cy + dy));
        if (!arr) continue;
        for (const it of arr) if (fn(it)) return;
      }
    }
  }

  /** Calls fn for every item in cells overlapping a circle of radius r (for spell ranges > 1 cell). */
  forRange(x: number, y: number, r: number, fn: (item: T) => boolean | void): void {
    const c0x = Math.floor((x - r) / this.cell), c1x = Math.floor((x + r) / this.cell);
    const c0y = Math.floor((y - r) / this.cell), c1y = Math.floor((y + r) / this.cell);
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const arr = this.cells.get(this.key(cx, cy));
        if (!arr) continue;
        for (const it of arr) if (fn(it)) return;
      }
    }
  }
}
