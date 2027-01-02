// T-06a: object-pooled graybox enemies (EnemyPool 300), spawner ramp, chase, separation via spatial hash.
import { Container, Sprite, Texture } from 'pixi.js';
import type { CollisionWorld } from '../engine/Collision';
import { SpatialHash } from '../engine/SpatialHash';
import type { EnemyDef, SpawnerDef } from '../types/schemas';

export const ENEMY_POOL_SIZE = 300;
const JUDGED_TINT = 0xf5c451; // graybox read for Judged until the status icon art (T-16)

export interface Enemy {
  active: boolean;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  flash: number;
  hitCd: number;
  /** Seconds of Judged left (Templar primer). */
  judged: number;
  baseTint: number;
  sprite: Sprite;
}

export class EnemySystem {
  readonly pool: Enemy[] = [];
  readonly hash = new SpatialHash<Enemy>(64);
  alive = 0;
  kills = 0;
  private elapsed = 0;
  private readonly weightTotal: number;
  private readonly defs: EnemyDef[];
  private readonly walkable: { x: number; y: number }[] = [];

  constructor(
    defs: EnemyDef[],
    private readonly spawner: SpawnerDef,
    private readonly world: CollisionWorld,
    mapW: number, mapH: number,
    layer: Container,
  ) {
    this.defs = defs.filter((d) => d.spawnWeight > 0); // weight 0 = placed only (bosses)
    this.weightTotal = this.defs.reduce((s, d) => s + d.spawnWeight, 0);
    const T = world.tileSize;
    for (let ty = 0; ty < mapH / T; ty++) {
      for (let tx = 0; tx < mapW / T; tx++) {
        if (!world.isSolidTile(tx, ty)) this.walkable.push({ x: tx * T + T / 2, y: ty * T + T / 2 });
      }
    }
    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const s = new Sprite(Texture.WHITE);
      s.anchor.set(0.5, 1);
      s.visible = false;
      layer.addChild(s);
      this.pool.push({ active: false, def: this.defs[0], x: 0, y: 0, hp: 0, flash: 0, hitCd: 0, judged: 0, baseTint: 0, sprite: s });
    }
  }

  /** Target alive count ramps linearly to maxAlive over rampSec. */
  private target(): number {
    return Math.floor(this.spawner.maxAlive * Math.min(1, this.elapsed / this.spawner.rampSec));
  }

  private pickDef(): EnemyDef {
    let r = Math.random() * this.weightTotal;
    for (const d of this.defs) { r -= d.spawnWeight; if (r <= 0) return d; }
    return this.defs[0];
  }

  private spawn(hx: number, hy: number): void {
    const e = this.pool.find((p) => !p.active);
    if (!e) return;
    for (let tries = 0; tries < 12; tries++) {
      const p = this.walkable[(Math.random() * this.walkable.length) | 0];
      if (Math.hypot(p.x - hx, p.y - hy) < this.spawner.minDistFromHero) continue;
      const d = this.pickDef();
      e.active = true; e.def = d; e.x = p.x; e.y = p.y; e.hp = d.hp; e.flash = 0; e.hitCd = 0; e.judged = 0;
      const s = e.sprite;
      s.width = d.graybox.w; s.height = d.graybox.h;
      e.baseTint = parseInt(d.graybox.color.slice(1), 16);
      s.tint = e.baseTint;
      s.visible = true;
      this.alive++;
      return;
    }
  }

  /** Called for every kill (not for reset). */
  onKill: ((e: Enemy) => void) | null = null;

  /** Place a specific enemy (boss) from the pool. */
  spawnAt(d: EnemyDef, x: number, y: number): Enemy | null {
    const e = this.pool.find((p) => !p.active);
    if (!e) return null;
    const p = this.world.resolveCircle(x, y, d.radius);
    e.active = true; e.def = d; e.x = p.x; e.y = p.y; e.hp = d.hp; e.flash = 0; e.hitCd = 0; e.judged = 0;
    e.baseTint = parseInt(d.graybox.color.slice(1), 16);
    const s = e.sprite;
    s.width = d.graybox.w; s.height = d.graybox.h; s.tint = e.baseTint; s.visible = true;
    s.position.set(e.x, e.y);
    this.alive++;
    return e;
  }

  kill(e: Enemy): void {
    if (!e.active) return;
    e.active = false;
    e.sprite.visible = false;
    this.alive--;
    this.kills++;
    this.onKill?.(e);
  }

  reset(): void {
    for (const e of this.pool) if (e.active) { e.active = false; e.sprite.visible = false; }
    this.alive = 0;
    this.elapsed = 0;
  }

  hit(e: Enemy, dmg: number): void {
    if (!e.active) return;
    e.hp -= dmg;
    e.flash = 0.06; // 60 ms hit-flash
    if (e.hp <= 0) this.kill(e);
  }

  /** Nearest live enemy within range (any distance, multi-cell query). */
  nearest(x: number, y: number, range: number, skip?: Set<Enemy>): Enemy | null {
    let best: Enemy | null = null;
    let bestD = range * range;
    this.hash.forRange(x, y, range, (o) => {
      if (!o.active || skip?.has(o)) return;
      const d2 = (o.x - x) ** 2 + (o.y - y) ** 2;
      if (d2 <= bestD) { bestD = d2; best = o; }
    });
    return best;
  }

  /** Every live enemy whose body overlaps a circle. */
  inCircle(x: number, y: number, r: number, fn: (e: Enemy) => void): void {
    this.hash.forRange(x, y, r + 16, (o) => {
      if (o.active && (o.x - x) ** 2 + (o.y - y) ** 2 <= (r + o.def.radius) ** 2) fn(o);
    });
  }

  /** Returns contact damage dealt to the hero this frame. */
  update(dt: number, hx: number, hy: number, heroR: number): number {
    this.elapsed += dt;
    // Spawn up to 10 per frame toward the ramp target
    let budget = 10;
    while (this.alive < this.target() && budget-- > 0) this.spawn(hx, hy);

    this.hash.clear();
    for (const e of this.pool) if (e.active) this.hash.insert(e);

    let dmg = 0;
    for (const e of this.pool) {
      if (!e.active) continue;
      const d = e.def;
      let dx = hx - e.x, dy = hy - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      let mx = (dx / dist) * d.speed * dt;
      let my = (dy / dist) * d.speed * dt;
      // Separation from neighbours (3x3 cells only)
      e.hitCd -= dt;
      this.hash.forNear(e.x, e.y, (o) => {
        if (o === e) return;
        const ox = e.x - o.x, oy = e.y - o.y;
        const min = d.radius + o.def.radius;
        const d2 = ox * ox + oy * oy;
        if (d2 > 0 && d2 < min * min) {
          const dd = Math.sqrt(d2);
          const push = (min - dd) * 0.5;
          mx += (ox / dd) * push; my += (oy / dd) * push;
        }
      });
      // Contact with hero
      if (dist < d.radius + heroR) {
        mx = my = 0;
        if (e.hitCd <= 0) { dmg += d.contactDamage; e.hitCd = 0.5; }
      }
      const p = this.world.resolveCircle(e.x + mx, e.y + my, d.radius);
      e.x = p.x; e.y = p.y;
      const s = e.sprite;
      s.position.set(e.x, e.y);
      if (e.judged > 0) e.judged -= dt;
      if (e.flash > 0) e.flash -= dt;
      const tint = e.flash > 0 ? 0xffffff : e.judged > 0 ? JUDGED_TINT : e.baseTint;
      if (s.tint !== tint) s.tint = tint;
    }
    return dmg;
  }
}
