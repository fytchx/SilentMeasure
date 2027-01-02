// Smart Auto-Targeting: nearest live enemy within range, via the spatial hash (3x3 cells).
import type { Enemy, EnemySystem } from './EnemySystem';

export function nearestEnemy(enemies: EnemySystem, x: number, y: number, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = range * range;
  enemies.hash.forNear(x, y, (e) => {
    if (!e.active) return;
    const d2 = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d2 <= bestD) { bestD = d2; best = e; }
  });
  return best;
}
