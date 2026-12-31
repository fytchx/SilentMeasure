import { Container, Graphics, Sprite } from 'pixi.js';
import { DUMMY, tex, whiteTex } from '../art/pixel';
import { Fx, HOLY, Theme } from '../fx/fx';

/** Anything spells can hit (dummies, enemies, bosses). */
export interface Hittable { x: number; y: number; readonly cy: number; readonly alive: boolean; judged: number; hit(fx: Fx, dmg: number, crit: boolean, fromX: number, fromY: number, knock?: number, th?: Theme): void; }

/** Judged enemies take this much more damage from everything (Templar Holy core mark). */
export const JUDGE = { amp: 1.1 };

/** Training dummies with HP, hit flash, knockback, an HP bar and respawn. */
export class Target {
  view = new Container();
  private body = new Sprite(tex(DUMMY, 'dummy'));
  private white = new Sprite(whiteTex(DUMMY, 'dummy'));
  private bar = new Graphics();
  hp: number; flash = 0; kx = 0; ky = 0; wob = 0; dead = 0; barT = 0; judged = 0;
  constructor(public x: number, public y: number, public max = 900) {
    this.hp = max;
    const sh = new Graphics().ellipse(0, 0, 7, 2).fill({ color: 0x000000, alpha: 0.35 });
    for (const s of [this.body, this.white]) { s.anchor.set(0.5, 1); }
    this.white.visible = false; this.white.blendMode = 'add';
    this.view.addChild(sh, this.body, this.white, this.bar);
  }
  get alive() { return this.dead <= 0; }
  /** Point to aim hits at (centre of the straw body). */
  get cy() { return this.y - 14; }

  hit(fx: Fx, dmg: number, crit: boolean, fromX: number, fromY: number, knock = 2, th: Theme = HOLY) {
    if (!this.alive) return;
    if (this.judged > 0) dmg = Math.round(dmg * JUDGE.amp);
    this.hp -= dmg; this.flash = 3; this.wob = 1; this.barT = 2.5;
    const dx = this.x - fromX, dy = this.y - fromY, m = Math.hypot(dx, dy) || 1;
    this.kx += (dx / m) * knock; this.ky += (dy / m) * knock * 0.5;
    fx.number(this.x, this.y - 30, dmg, crit ? th.pale : th.gold, crit);
    if (this.hp <= 0) {
      this.dead = 2.2; fx.burst(this.x, this.cy, 26, 70, { ramp: [0xe8d8a0, 0xb89a52, 0x5a3a22], add: false, grav: 120, life: 0.6, size: 2, size1: 1 });
    }
  }

  step(dt: number) {
    this.judged = Math.max(0, this.judged - dt);
    this.flash = Math.max(0, this.flash - 1); this.wob *= 0.88; this.kx *= 0.8; this.ky *= 0.8; this.barT -= dt;
    if (this.dead > 0) { this.dead -= dt; if (this.dead <= 0) this.hp = this.max; }
    const v = this.view; v.position.set(Math.round(this.x + this.kx), Math.round(this.y + this.ky)); v.zIndex = this.y;
    const showing = this.dead <= 0 ? 1 : this.dead < 0.4 ? 1 - this.dead / 0.4 : 0;
    v.alpha = showing; this.body.rotation = this.white.rotation = Math.sin(this.wob * 18) * this.wob * 0.3;
    this.white.visible = this.flash > 0;
    this.bar.clear();
    if (this.barT > 0 && this.alive) {
      const w = 16, f = Math.max(0, Math.round((this.hp / this.max) * (w - 2)));
      this.bar.rect(-w / 2, -32, w, 3).fill(0x180e14).rect(-w / 2 + 1, -31, w - 2, 1).fill(0x3a1a18).rect(-w / 2 + 1, -31, f, 1).fill(0xd8b040);
    }
  }
}
