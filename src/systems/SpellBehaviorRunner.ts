// T-06b: Templar kit, data-driven by spells_registry.json behaviors (bolt, strike, zone, orbit),
// the Judged primer -> payoff loop, and the charge-based Flask. ProjectilePool = 150.
import { Container, Graphics } from 'pixi.js';
import type { Enemy, EnemySystem } from './EnemySystem';
import type { SpecDef, SpellDef } from '../types/schemas';

const PROJECTILE_POOL = 150;

interface Bolt { active: boolean; g: Graphics; x: number; y: number; target: Enemy | null; spell: SpellDef; bounces: number; hit: Set<Enemy> }
interface Strike { x: number; y: number; t: number; spell: SpellDef; g: Graphics }
interface Zone { x: number; y: number; t: number; tickT: number; spell: SpellDef; g: Graphics }
interface Orbit { t: number; spell: SpellDef; ang: number; gs: Graphics[]; hitCd: Map<Enemy, number> }

export class SpellBehaviorRunner {
  readonly cooldowns: number[];
  flaskCharges: number;
  flaskRecharge = 0;
  private readonly bolts: Bolt[] = [];
  private readonly strikes: Strike[] = [];
  private readonly zones: Zone[] = [];
  private orbit: Orbit | null = null;

  constructor(
    readonly spells: SpellDef[],
    private readonly spec: SpecDef,
    private readonly vfx: Container,
    private readonly decal: () => Container,
  ) {
    this.cooldowns = spells.map(() => 0);
    this.flaskCharges = spec.flask.charges;
    for (let i = 0; i < PROJECTILE_POOL; i++) {
      const g = new Graphics().circle(0, 0, 6).fill({ color: 0xece7dc }).stroke({ width: 2, color: 0xb89146 });
      g.visible = false;
      vfx.addChild(g);
      this.bolts.push({ active: false, g, x: 0, y: 0, target: null, spell: spells[0], bounces: 0, hit: new Set() });
    }
  }

  /** Try to cast spell i from the hero's feet. Returns false (no cooldown spent) when it has no target. */
  cast(i: number, hx: number, hy: number, enemies: EnemySystem | null): boolean {
    const s = this.spells[i];
    if (!s || this.cooldowns[i] > 0 || !enemies) return false; // peaceful map: nothing to cast at, keep the cooldown
    const cy = hy - 16; // cast from chest height
    switch (s.behavior) {
      case 'bolt': {
        const t = enemies?.nearest(hx, hy, s.range ?? 200) ?? null;
        const b = this.bolts.find((p) => !p.active);
        if (!t || !b) return false;
        b.active = true; b.x = hx; b.y = cy; b.target = t; b.spell = s; b.hit.clear();
        b.bounces = (s.ricochets ?? 0) + (t.judged > 0 ? (s.judgedBonusRicochets ?? 0) : 0);
        b.g.visible = true; b.g.position.set(b.x, b.y);
        break;
      }
      case 'strike': {
        const t = enemies?.nearest(hx, hy, s.range ?? 180) ?? null;
        if (!t) return false;
        const g = new Graphics();
        this.decal().addChild(g);
        this.strikes.push({ x: t.x, y: t.y, t: s.delay ?? 0.4, spell: s, g });
        break;
      }
      case 'zone': {
        const g = new Graphics().circle(0, 0, s.radius ?? 60).fill({ color: 0xf5c451, alpha: 0.14 }).stroke({ width: 1, color: 0xf5c451, alpha: 0.6 });
        g.position.set(hx, hy);
        this.decal().addChild(g);
        this.zones.push({ x: hx, y: hy, t: s.duration ?? 5, tickT: 0, spell: s, g });
        break;
      }
      case 'orbit': {
        this.clearOrbit();
        const gs: Graphics[] = [];
        for (let k = 0; k < (s.count ?? 3); k++) {
          const g = new Graphics().rect(-5, -5, 10, 10).fill({ color: 0xb89146 }).stroke({ width: 1, color: 0xf5c451 });
          this.vfx.addChild(g);
          gs.push(g);
        }
        this.orbit = { t: s.duration ?? 6, spell: s, ang: 0, gs, hitCd: new Map() };
        break;
      }
    }
    this.cooldowns[i] = s.cooldown;
    return true;
  }

  /** Drink the Flask. Returns HP healed (0 when no charge or already full). */
  drink(hp: number, maxHp: number): number {
    if (this.flaskCharges <= 0 || hp >= maxHp) return 0;
    this.flaskCharges--;
    return Math.min(maxHp - hp, maxHp * this.spec.flask.healPct);
  }

  update(dt: number, hx: number, hy: number, enemies: EnemySystem | null): void {
    for (let i = 0; i < this.cooldowns.length; i++) if (this.cooldowns[i] > 0) this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
    if (this.flaskCharges < this.spec.flask.charges) {
      this.flaskRecharge += dt;
      if (this.flaskRecharge >= this.spec.flask.rechargeSec) { this.flaskRecharge = 0; this.flaskCharges++; }
    } else this.flaskRecharge = 0;

    // Bolts: home on target, ricochet to the nearest unhit enemy
    for (const b of this.bolts) {
      if (!b.active) continue;
      const t = b.target;
      if (!t || !t.active || !enemies) { this.endBolt(b); continue; }
      const tx = t.x, ty = t.y - t.def.graybox.h / 2;
      const dx = tx - b.x, dy = ty - b.y;
      const d = Math.hypot(dx, dy);
      const step = (b.spell.speed ?? 280) * dt;
      if (d <= step + (b.spell.hitRadius ?? 8)) {
        b.hit.add(t);
        enemies.hit(t, b.spell.damage);
        b.x = tx; b.y = ty;
        const next = b.bounces > 0 ? enemies.nearest(t.x, t.y, b.spell.ricochetRange ?? 120, b.hit) : null;
        if (next) { b.bounces--; b.target = next; } else { this.endBolt(b); continue; }
      } else { b.x += (dx / d) * step; b.y += (dy / d) * step; }
      b.g.position.set(b.x, b.y);
      b.g.rotation += dt * 20;
    }

    // Strikes: telegraph, then slam + apply Judged
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t -= dt;
      const r = s.spell.radius ?? 40;
      const total = s.spell.delay ?? 0.4;
      s.g.clear();
      if (s.t > 0) {
        s.g.circle(s.x, s.y, r).stroke({ width: 1, color: 0xf5c451, alpha: 0.8 })
          .circle(s.x, s.y, r * (1 - s.t / total)).fill({ color: 0xf5c451, alpha: 0.18 });
        continue;
      }
      enemies?.inCircle(s.x, s.y, r, (e) => {
        e.judged = Math.max(e.judged, s.spell.appliesJudgedSec ?? 0); // prime first so the hit flashes gold after
        enemies.hit(e, s.spell.damage);
      });
      s.g.destroy();
      this.strikes.splice(i, 1);
    }

    // Zones: tick damage, spread Judged when a Judged enemy stands inside
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt; z.tickT -= dt;
      if (z.tickT <= 0 && enemies) {
        z.tickT = z.spell.tick ?? 0.5;
        const r = z.spell.radius ?? 60;
        let anyJudged = false;
        enemies.inCircle(z.x, z.y, r, (e) => { if (e.judged > 0) anyJudged = true; });
        enemies.inCircle(z.x, z.y, r, (e) => {
          if (anyJudged) e.judged = Math.max(e.judged, z.spell.spreadsJudgedSec ?? 0);
          enemies.hit(e, z.spell.damage);
        });
      }
      z.g.alpha = Math.min(1, z.t * 2);
      if (z.t <= 0) { z.g.destroy(); this.zones.splice(i, 1); }
    }

    // Orbit: hammers circle the hero, widening while a Judged enemy is near
    const o = this.orbit;
    if (o) {
      o.t -= dt;
      o.ang += (o.spell.spin ?? 4) * dt;
      const judgedNear = !!enemies && this.anyJudgedNear(enemies, hx, hy, o.spell.judgedCheckRange ?? 100);
      const R = judgedNear ? (o.spell.judgedOrbitRadius ?? 66) : (o.spell.orbitRadius ?? 44);
      for (const [e, cd] of o.hitCd) { const n = cd - dt; if (n <= 0 || !e.active) o.hitCd.delete(e); else o.hitCd.set(e, n); }
      o.gs.forEach((g, k) => {
        const a = o.ang + (k / o.gs.length) * Math.PI * 2;
        const x = hx + Math.cos(a) * R, y = hy - 12 + Math.sin(a) * R * 0.6;
        g.position.set(x, y);
        g.rotation = a * 2;
        enemies?.inCircle(x, y + 12, o.spell.hitRadius ?? 10, (e) => {
          if (o.hitCd.has(e)) return;
          o.hitCd.set(e, o.spell.perEnemyHitCd ?? 0.4);
          enemies.hit(e, o.spell.damage);
        });
      });
      if (o.t <= 0) this.clearOrbit();
    }
  }

  /** Clear every live effect (map switch / death). Pools are kept. */
  reset(): void {
    for (const b of this.bolts) this.endBolt(b);
    for (const s of this.strikes) s.g.destroy();
    for (const z of this.zones) z.g.destroy();
    this.strikes.length = 0;
    this.zones.length = 0;
    this.clearOrbit();
    this.cooldowns.fill(0);
    this.flaskCharges = this.spec.flask.charges;
    this.flaskRecharge = 0;
  }

  private anyJudgedNear(enemies: EnemySystem, x: number, y: number, r: number): boolean {
    let found = false;
    enemies.inCircle(x, y, r, (e) => { if (e.judged > 0) found = true; });
    return found;
  }

  private endBolt(b: Bolt): void {
    b.active = false; b.target = null; b.g.visible = false; b.hit.clear();
  }

  private clearOrbit(): void {
    if (!this.orbit) return;
    for (const g of this.orbit.gs) g.destroy();
    this.orbit = null;
  }
}
