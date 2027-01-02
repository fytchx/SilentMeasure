// T-05: destructibles + smart context interactables (DEC-018, DEC-019), all driven by props_registry.json.
import { Container, Graphics } from 'pixi.js';
import type { StaticCollider } from '../engine/Collision';
import { drawBox, type PlacedProp } from './MapLoader';

interface AutoCircle { prop: PlacedProp; ring: Graphics; progress: number; done: boolean; dormant: boolean }

export class WorldObjects {
  private readonly destructibles = new Map<StaticCollider, PlacedProp>();
  private readonly autos: AutoCircle[] = [];
  private readonly taps: PlacedProp[] = [];
  private readonly button: HTMLButtonElement;
  private readonly toast: HTMLDivElement;
  private current: PlacedProp | null = null;
  private toastTimer = 0;

  /** Every fired action (tap button, finished objective) goes here (T-07 RunDirector / main). */
  onAction: ((action: string, prop: PlacedProp | null) => void) | null = null;

  constructor(placed: PlacedProp[], ringLayer: Container, uiRoot: HTMLElement, private readonly log: (msg: string) => void) {
    for (const p of placed) {
      if (p.def.destructible && p.collider) this.destructibles.set(p.collider, p);
      const it = p.def.interact;
      if (it?.mode === 'auto_circle') {
        const ring = new Graphics();
        ring.position.set(p.x, p.y);
        ringLayer.addChild(ring);
        this.autos.push({ prop: p, ring, progress: 0, done: false, dormant: !!p.dormantUntil });
      } else if (it?.mode === 'tap_button') {
        this.taps.push(p);
      }
    }
    for (const a of this.autos) this.drawRing(a);

    // Graybox Tap-to-Interact button (final look is T-08). Sibling of the joystick
    // zone, so its pointer never reaches the stick (pointerId isolation).
    this.button = document.createElement('button');
    this.button.style.cssText = 'position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 24px);transform:translateX(-50%);min-width:120px;min-height:48px;padding:0 20px;border:1px solid var(--border-gold);border-radius:var(--radius-md);background:var(--surface-obsidian);color:var(--accent-holy);font:700 14px var(--font-ui);letter-spacing:0.08em;display:none;touch-action:none;';
    this.button.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.current) this.fire(this.current.def.interact!.label ?? '', this.current.def.interact!.action, this.current);
    });
    this.toast = document.createElement('div');
    this.toast.style.cssText = 'position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);transform:translateX(-50%);padding:4px 10px;border-radius:var(--radius-sm);background:rgba(20,22,29,0.85);color:var(--text-bone);font:600 12px var(--font-ui);white-space:nowrap;display:none;pointer-events:none;';
    uiRoot.append(this.button, this.toast);
  }

  private readonly propHp = new Map<PlacedProp, number>();

  /** Nearest intact destructible within reach of (x, y), for auto-attack. */
  destructibleNear(x: number, y: number, reach: number): PlacedProp | null {
    let best: PlacedProp | null = null;
    let bestD = reach;
    for (const p of this.destructibles.values()) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestD) { best = p; bestD = d; }
    }
    return best;
  }

  /** Real damage from combat (T-06). Breaks the prop at 0 HP. */
  damageProp(p: PlacedProp, dmg: number): void {
    const c = p.collider;
    if (!c || !this.destructibles.has(c)) return;
    const hp = (this.propHp.get(p) ?? p.def.destructible!.hp) - dmg;
    this.propHp.set(p, hp);
    if (hp > 0) return;
    this.destructibles.delete(c);
    c.enabled = false;
    const g = p.view.children[0] as Graphics;
    const box = p.def.graybox!;
    drawBox(g, box.w + 6, 4, 0x2a2420); // rubble
    (p.view as Container & { ySortOffset?: number }).ySortOffset = -100000; // rubble lies under walkers
    this.fire('SMASH', `destroy:${p.def.id} drop:${p.def.destructible!.dropTable}`);
  }

  update(dt: number, hx: number, hy: number): void {
    for (const a of this.autos) {
      if (a.done || a.dormant) continue;
      const it = a.prop.def.interact!;
      const inside = Math.hypot(hx - a.prop.x, hy - a.prop.y) <= it.radius;
      const rate = dt / (it.channelSec ?? 1);
      const before = a.progress;
      a.progress = Math.max(0, Math.min(1, a.progress + (inside ? rate : -rate)));
      if (a.progress >= 1) { a.done = true; this.fire('OBJECTIVE', it.action, a.prop); }
      if (a.progress !== before || a.done) this.drawRing(a);
    }

    let best: PlacedProp | null = null;
    let bestD = Infinity;
    for (const p of this.taps) {
      const d = Math.hypot(hx - p.x, hy - p.y);
      if (d <= p.def.interact!.radius && d < bestD) { best = p; bestD = d; }
    }
    if (best !== this.current) {
      this.current = best;
      this.button.style.display = best ? 'block' : 'none';
      if (best) this.button.textContent = best.def.interact!.label ?? 'INTERACT';
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast.style.display = 'none';
    }
  }

  /** Wake every objective waiting on this event (e.g. boss_defeated). */
  wake(event: string): void {
    for (const a of this.autos) if (a.dormant && a.prop.dormantUntil === event) { a.dormant = false; this.drawRing(a); }
  }

  /** Objectives of one action, e.g. 'objective:rekindle_brazier'. */
  countObjectives(action: string): number {
    return this.autos.filter((a) => a.prop.def.interact!.action === action).length;
  }

  destroy(): void {
    this.button.remove();
    this.toast.remove();
    for (const a of this.autos) a.ring.destroy();
  }

  private drawRing(a: AutoCircle): void {
    const r = a.prop.def.interact!.radius;
    const g = a.ring;
    g.clear();
    if (a.dormant) { g.circle(0, 0, r).stroke({ width: 1, color: 0x8e95a5, alpha: 0.4 }); return; }
    const col = a.done ? 0xf5c451 : 0xe85d24;
    g.circle(0, 0, r).fill({ color: col, alpha: a.done ? 0.18 : 0.08 }).stroke({ width: 1, color: col, alpha: 0.7 });
    if (a.progress > 0 && !a.done) {
      g.moveTo(0, 0).arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + a.progress * Math.PI * 2).lineTo(0, 0)
        .fill({ color: 0xf5c451, alpha: 0.22 });
    }
  }

  private fire(label: string, action: string, prop: PlacedProp | null = null): void {
    this.log(`${label}: ${action}`);
    this.onAction?.(action, prop);
    this.toast.textContent = `${label} → ${action}`;
    this.toast.style.display = 'block';
    this.toastTimer = 1.6;
  }
}
