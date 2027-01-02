import type { Container } from 'pixi.js';

/** Y-sort (DEC-018): depth = foot line (y + ySortOffset). Pixi re-sorts only when a zIndex changes. */
export function ySort(layer: Container): void {
  for (const c of layer.children) {
    const off = (c as Container & { ySortOffset?: number }).ySortOffset ?? 0;
    c.zIndex = Math.round(c.y + off);
  }
}
