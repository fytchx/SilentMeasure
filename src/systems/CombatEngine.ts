// T-06a: hero HP, contact damage, death/respawn, and the Templar auto-attack (hammer swing).
import { Container, Graphics } from 'pixi.js';
import type { EnemySystem } from './EnemySystem';
import { nearestEnemy } from './SmartTargeter';
import type { WorldObjects } from './WorldObjects';
import type { ClassDef, SpecDef } from '../types/schemas';

export class CombatEngine {
  hp: number;
  readonly maxHp: number;
  private swingCd = 0;
  private readonly swing = new Graphics();
  private swingT = 0;

  constructor(private readonly cls: ClassDef, private readonly spec: SpecDef, vfx: Container) {
    this.maxHp = cls.baseStats.hp;
    this.hp = this.maxHp;
    this.swing.visible = false;
    vfx.addChild(this.swing);
  }

  /** Returns true when the hero died this frame. */
  update(dt: number, hx: number, hy: number, enemies: EnemySystem | null, objects: WorldObjects | null): boolean {
    const aa = this.spec.autoAttack;
    const heroR = this.cls.baseStats.footRadius;
    this.swingCd -= dt;

    if (this.swingT > 0) { this.swingT -= dt; this.swing.alpha = Math.max(0, this.swingT / 0.12); if (this.swingT <= 0) this.swing.visible = false; }

    if (this.swingCd <= 0) {
      const target = enemies ? nearestEnemy(enemies, hx, hy, aa.reach + 16) : null;
      if (target && enemies) {
        const ang = Math.atan2(target.y - hy, target.x - hx);
        const half = (aa.arcDeg * Math.PI) / 360;
        enemies.hash.forNear(hx, hy, (e) => {
          if (!e.active) return;
          const d = Math.hypot(e.x - hx, e.y - hy);
          if (d > aa.reach + e.def.radius) return;
          let da = Math.atan2(e.y - hy, e.x - hx) - ang;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) <= half || d < heroR + e.def.radius) enemies.hit(e, aa.damage);
        });
        this.drawSwing(hx, hy, ang, half, aa.reach);
        this.swingCd = aa.interval;
      } else {
        const prop = objects?.destructibleNear(hx, hy, aa.reach + 12);
        if (prop && objects) {
          objects.damageProp(prop, aa.damage);
          this.drawSwing(hx, hy, Math.atan2(prop.y - hy, prop.x - hx), (aa.arcDeg * Math.PI) / 360, aa.reach);
          this.swingCd = aa.interval;
        }
      }
    }

    if (enemies) {
      this.hp -= enemies.update(dt, hx, hy, heroR);
      if (this.hp <= 0) { this.hp = this.maxHp; return true; }
    }
    return false;
  }

  private drawSwing(x: number, y: number, ang: number, half: number, r: number): void {
    const g = this.swing;
    g.clear();
    g.moveTo(0, 0).arc(0, 0, r, ang - half, ang + half).lineTo(0, 0).fill({ color: 0xf5c451, alpha: 0.35 });
    g.position.set(x, y - 8);
    g.visible = true;
    g.alpha = 1;
    this.swingT = 0.12;
  }
}
