// T-07: one Ashen Vigil run. Braziers -> Gate Boss (Warden Vael) -> waystone wakes -> extract.
// Also the 15-minute cap (forced extraction) and the boss slam telegraph.
import { Container, Graphics } from 'pixi.js';
import type { Enemy, EnemySystem } from './EnemySystem';
import type { WorldObjects } from './WorldObjects';
import { emptyLedger, type OwnedItem, type RunLedger } from './Progression';
import type { EnemyDef, ItemDef, RunDef } from '../types/schemas';

export type RunOutcome = 'extracted' | 'timeout' | 'fallen';

export class RunDirector {
  readonly ledger: RunLedger = emptyLedger();
  elapsed = 0;
  brazierTotal: number;
  braziersLit = 0;
  boss: Enemy | null = null;
  bossDefeated = false;
  private slamT = 0;
  private slam: { x: number; y: number; t: number } | null = null;
  private readonly slamG = new Graphics();
  private ended = false;

  constructor(
    private readonly def: RunDef,
    private readonly bossDef: EnemyDef,
    private readonly items: ItemDef[],
    private readonly enemies: EnemySystem,
    private readonly objects: WorldObjects,
    telegraphLayer: Container,
    private readonly log: (msg: string) => void,
    private readonly onEnd: (o: RunOutcome, ledger: RunLedger) => void,
  ) {
    this.brazierTotal = objects.countObjectives('objective:rekindle_brazier');
    telegraphLayer.addChild(this.slamG);
    enemies.onKill = (e) => {
      this.ledger.gold += def.rewards.goldPerKill;
      if (e === this.boss) this.defeatBoss();
    };
    objects.onAction = (action) => {
      if (action === 'objective:rekindle_brazier') this.brazierLit();
      else if (action === 'objective:extract') this.end('extracted');
    };
  }

  get remaining(): number { return Math.max(0, this.def.timeLimitSec - this.elapsed); }

  private brazierLit(): void {
    this.braziersLit++;
    this.ledger.classXp += this.def.rewards.brazier.classXp;
    this.ledger.shards += this.def.rewards.brazier.shards;
    this.log(`BRAZIER ${this.braziersLit}/${this.brazierTotal}`);
    if (this.braziersLit >= this.brazierTotal && !this.boss && !this.bossDefeated) {
      this.boss = this.enemies.spawnAt(this.bossDef, this.def.boss.x, this.def.boss.y);
      this.slamT = this.bossDef.boss?.slamEvery ?? 4;
      this.log(this.boss ? `GATE OPEN: ${this.bossDef.name}` : 'GATE OPEN (pool full)');
    }
  }

  private defeatBoss(): void {
    if (this.bossDefeated) return;
    this.bossDefeated = true;
    const r = this.def.rewards.boss;
    this.ledger.shards += r.shards;
    this.ledger.embers += r.embers;
    for (let i = 0; i < r.items; i++) { const it = this.rollItem(); if (it) this.ledger.items.push(it); }
    this.boss = null; // its pool slot gets reused by normal spawns: drop the ref so they never slam / show as Vael
    this.slam = null;
    this.slamG.clear();
    this.objects.wake('boss_defeated');
    this.log(`${this.bossDef.name} DEFEATED: waystone awake`);
  }

  private rollItem(): OwnedItem | null {
    if (!this.items.length) return null;
    const t = this.items[(Math.random() * this.items.length) | 0];
    const w = this.def.rarityWeights;
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    let rarity: ItemDef['rarity'] = 'common';
    for (const [k, v] of Object.entries(w) as [ItemDef['rarity'], number][]) { roll -= v; if (roll <= 0) { rarity = k; break; } }
    return { templateId: t.id, name: t.name, slot: t.slot, rarity };
  }

  /** Returns boss slam damage dealt to the hero this frame. */
  update(dt: number, hx: number, hy: number, heroR: number): number {
    if (this.ended) return 0;
    this.elapsed += dt;
    if (this.elapsed >= this.def.timeLimitSec) { this.end('timeout'); return 0; }

    let dmg = 0;
    const b = this.boss;
    const cfg = this.bossDef.boss;
    if (b && b.active && cfg) {
      if (!this.slam) {
        this.slamT -= dt;
        if (this.slamT <= 0) { this.slam = { x: hx, y: hy, t: cfg.slamDelay }; this.slamT = cfg.slamEvery; }
      }
      if (this.slam) {
        const s = this.slam;
        s.t -= dt;
        const g = this.slamG;
        g.clear();
        if (s.t > 0) {
          // Unlit crimson telegraph: outline + fill growing toward impact
          g.circle(s.x, s.y, cfg.slamRadius).stroke({ width: 1, color: 0xd92b3a, alpha: 0.9 })
            .circle(s.x, s.y, cfg.slamRadius * (1 - s.t / cfg.slamDelay)).fill({ color: 0xd92b3a, alpha: 0.3 });
        } else {
          if (Math.hypot(hx - s.x, hy - s.y) <= cfg.slamRadius + heroR) dmg += cfg.slamDamage;
          this.slam = null;
        }
      }
    }
    return dmg;
  }

  /** Hero died in the run. */
  fall(): void { this.end('fallen'); }

  private end(o: RunOutcome): void {
    if (this.ended) return;
    this.ended = true;
    this.slamG.clear();
    this.enemies.onKill = null;
    this.objects.onAction = null;
    this.onEnd(o, this.ledger);
  }

  destroy(): void {
    this.ended = true;
    if (!this.slamG.destroyed) this.slamG.destroy();
  }
}
