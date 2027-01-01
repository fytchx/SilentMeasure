import { AnimatedSprite, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Fx } from '../fx/fx';
import type { Lighting } from '../fx/lighting';
import type { LoadedMap } from './vigilMap';
import type { Enemy } from '../game/enemies';

/** Ashen Vigil objectives (spec Map 1). Everything is driven by the objective props' ids in map.json:
 *  - channel: stand at the prop until the ring fills (braziers, roots, bell, shrine, waystone)
 *  - hold: stay in the altar's circle while the horde surges (the ford)
 *  - discover: walk up to it (the plinth oath)
 *  - boss: Warden Vael wakes once the three main objectives are done; the Bellringer answers the bell.
 *  Each completed objective drops a reward chest. State art swaps come from B12 (obj_*.png). */
export interface ObjHost {
  hero: { x: number; y: number }; fx: Fx; light: Lighting; map: LoadedMap; actors: Container; overlay: Container;
  spawnAdds(x: number, y: number, n: number): void; spawnBoss(key: 'vael' | 'bellringer', x: number, y: number): Enemy | undefined;
  reward(x: number, y: number, size: number): void; toast(title: string, sub: string): void; complete(id: string): void; victory(): void;
}
const KEYS = ['obj_brazier_unlit', 'obj_brazier_lit_0', 'obj_brazier_lit_1', 'obj_brazier_lit_2', 'obj_brazier_lit_3', 'obj_altar_dark', 'obj_altar_lit', 'obj_root_dead',
  'obj_bell', 'obj_bell_ring_0', 'obj_bell_ring_1', 'obj_bell_ring_2', 'obj_bell_ring_3', 'obj_chest', 'obj_chest_open_0', 'obj_chest_open_1', 'obj_chest_open_2', 'obj_chest_open_3', 'obj_chest_opened',
  'obj_shrine_dim', 'obj_shrine_lit', 'obj_waystone', 'obj_waystone_0', 'obj_waystone_1', 'obj_waystone_2', 'obj_waystone_3', 'warden_throne_broken'];
type Node = { id: string; obj: string; kind: 'channel' | 'hold' | 'discover'; x: number; y: number; need: number; p: number; done: boolean; s?: Sprite };
export class Objectives {
  tex = new Map<string, Texture>(); nodes: Node[] = []; ring = new Graphics(); surge = false; vael?: Enemy; bell?: Enemy; vaelAwake = false; won = false;
  private loops: { s: Sprite; t: Texture[]; fps: number; at: number; once?: boolean; end?: Texture }[] = [];
  private chests: { s: Sprite; x: number; y: number; size: number; t: number; open: boolean }[] = [];
  done = new Set<string>();
  constructor(private h: ObjHost) { h.overlay.addChild(this.ring); }
  async init() {
    await Promise.all(KEYS.map(async k => { try { const t = await Assets.load<Texture>(`sprites/props/${k}.png`); t.source.scaleMode = 'nearest'; this.tex.set(k, t); } catch { /* art missing */ } }));
    const m = this.h.map, add = (id: string, obj: string, kind: Node['kind'], need: number) => { const p = m.byId.get(id); if (p) this.nodes.push({ id, obj, kind, x: p.x, y: p.y, need, p: 0, done: false, s: m.spriteById.get(id) }); };
    for (let i = 0; i < 3; i++) add(`vigil_brazier_${i}`, 'rekindle', 'channel', 2.5);
    for (let i = 0; i < 3; i++) add(`blighted_root_${i}`, 'purge_bough', 'channel', 2);
    add('ford_altar', 'hold_ford', 'hold', 20); add('bell_arch', 'bellringer', 'channel', 1.2); add('sunken_crown', 'oath_mire', 'channel', 1.5);
    add('plinth_statue', 'oath_plinth', 'discover', 0); add('waystone', 'waystone', 'channel', 1);
  }
  /** Objective tracker lines for the HUD. */
  lines() {
    const c = (o: string) => this.nodes.filter(n => n.obj === o), k = (o: string) => `${c(o).filter(n => n.done).length}/${c(o).length}`;
    const L: { t: string; done: boolean }[] = [
      { t: `Rekindle the Vigil ${k('rekindle')}`, done: this.done.has('rekindle') },
      { t: `Hold the Ford ${Math.min(20, Math.floor(c('hold_ford')[0]?.p ?? 0))}/20s`, done: this.done.has('hold_ford') },
      { t: `Purge the Bough ${k('purge_bough')}`, done: this.done.has('purge_bough') },
    ];
    if (this.vaelAwake) L.push({ t: this.won ? 'Warden Vael slain' : "Slay Warden Vael at the Plinth", done: this.won });
    return L;
  }
  private swap(n: Node, key: string) { const t = this.tex.get(key); if (t && n.s) { if (n.s instanceof AnimatedSprite) n.s.stop(); this.loops = this.loops.filter(l => l.s !== n.s); n.s.texture = t; } }
  private loop(n: Node, pre: string, fps: number, once?: string) {
    const t = [0, 1, 2, 3].map(i => this.tex.get(`${pre}_${i}`)!).filter(Boolean); if (!n.s || !t.length) return;
    if (n.s instanceof AnimatedSprite) n.s.stop(); this.loops = this.loops.filter(l => l.s !== n.s);
    this.loops.push({ s: n.s, t, fps, at: 0, once: !!once, end: once ? this.tex.get(once) : undefined });
  }
  private finish(n: Node) {
    const h = this.h, fx = h.fx; n.done = true;
    fx.ring(n.x, n.y - 10, 6, 46, 0.5, 0xffd27a, 2); fx.burst(n.x, n.y - 16, 18, 70, { ramp: [0xfff2c0, 0xffd060, 0xff9a3c], vy: -40, life: 0.7, size: 2, size1: 1 }); fx.kick(1.5, 0);
    switch (n.obj) {
      case 'rekindle': {
        this.loop(n, 'obj_brazier_lit', 8); const l = h.light.add({ x: n.x, y: n.y - 16, color: 0xffa64a, radius: 90, power: 1.8, flicker: 1 });
        h.map.braziers.push({ x: n.x, y: n.y, light: l, r0: 90 }); h.map.flames.push({ x: n.x, y: n.y - 26 }); break; }
      case 'purge_bough': this.swap(n, 'obj_root_dead'); h.spawnAdds(n.x, n.y, 3); break;
      case 'hold_ford': this.swap(n, 'obj_altar_lit'); h.light.add({ x: n.x, y: n.y - 12, color: 0xffe0a0, radius: 110, power: 1.3, flicker: 1 }); this.surge = false; break;
      case 'oath_mire': this.swap(n, 'obj_shrine_lit'); h.light.add({ x: n.x, y: n.y - 30, color: 0xffe0a0, radius: 70, power: 1, flicker: 1 }); break;
      case 'waystone': this.loop(n, 'obj_waystone', 5); h.light.add({ x: n.x, y: n.y - 30, color: 0xffd890, radius: 60, power: 0.9, flicker: 1 }); h.toast('Waystone attuned', 'The road remembers you'); return;
      case 'bellringer': this.loop(n, 'obj_bell_ring', 9); this.bell = h.spawnBoss('bellringer', n.x, n.y + 40); h.toast('The bell tolls', 'The Hollow Bellringer answers'); return;
      case 'oath_plinth': h.toast("Vigil's Plinth", this.vaelAwake ? 'The Warden stirs on his throne' : 'A broken oath waits here'); break;
    }
    const group = this.nodes.filter(m => m.obj === n.obj);
    if (group.every(m => m.done)) this.completeObj(n.obj, n.x, n.y);
    else h.toast(group[0].obj === 'rekindle' ? 'Brazier lit' : 'Root purged', `${group.filter(m => m.done).length} of ${group.length}`);
  }
  private completeObj(obj: string, x: number, y: number) {
    const h = this.h; this.done.add(obj); h.complete(obj);
    const names: Record<string, string> = { rekindle: 'The Vigil burns again', hold_ford: 'The Ford holds', purge_bough: 'The Bough is cleansed', oath_mire: 'Oath of the Mire', bellringer: 'The bell falls silent', oath_plinth: '' };
    if (names[obj]) h.toast(names[obj], 'A reward chest appears');
    if (obj !== 'oath_plinth') this.chest(x + 22, y + 10, obj === 'bellringer' ? 3 : 2);
    if (!this.vaelAwake && ['rekindle', 'hold_ford', 'purge_bough'].every(o => this.done.has(o))) {
      this.vaelAwake = true; setTimeout(() => h.toast('Warden Vael wakes', "Face him at Vigil's Plinth"), 2800);
      const t = h.map.byId.get('warden_throne') ?? h.map.byId.get('plinth_statue')!; this.vael = h.spawnBoss('vael', t.x, t.y + 30);
    }
  }
  private chest(x: number, y: number, size: number) {
    const s = new Sprite(this.tex.get('obj_chest')); s.anchor.set(0.5, 1); s.scale.set(1.25); s.position.set(x, y); s.zIndex = y; this.h.actors.addChild(s);
    this.h.light.add({ x, y: y - 8, color: 0xffd27a, radius: 36, power: 0.8, flicker: 1 }); this.chests.push({ s, x, y, size, t: 0, open: false });
  }
  /** Boss death hooks, called by the game when a boss enemy dies. */
  bossDied(e: Enemy) {
    if (e === this.bell) { this.completeObj('bellringer', e.x, e.y); const n = this.nodes.find(n => n.obj === 'bellringer'); if (n) this.swap(n, 'obj_bell'); }
    if (e === this.vael) { this.won = true; this.done.add('warden_vael'); this.h.complete('warden_vael'); const t = this.h.map.spriteById.get('warden_throne'), tb = this.tex.get('warden_throne_broken'); if (t && tb) t.texture = tb;
      this.chest(e.x, e.y + 6, 5); setTimeout(() => this.h.victory(), 3200); }
  }
  step(dt: number) {
    const h = this.h, hx = h.hero.x, hy = h.hero.y; let ch: Node | undefined; this.surge = false;
    for (const n of this.nodes) {
      if (n.done) continue; const d = Math.hypot(n.x - hx, (n.y - hy) * 1.3);
      if (n.kind === 'discover') { if (d < 80) this.finish(n); continue; }
      if (n.kind === 'hold') { const inside = d < 58; if (inside || n.p > 0) this.surge = true; n.p = inside ? n.p + dt : Math.max(0, n.p - dt * 0.5); if (inside) ch = n; if (n.p >= n.need) this.finish(n); continue; }
      if (d < 26) { n.p += dt; ch = n; if (n.p >= n.need) this.finish(n); } else n.p = Math.max(0, n.p - dt * 2);
    }
    // channel ring at the hero's feet (gold), hold ring around the altar (pale)
    const g = this.ring.clear();
    if (ch && !ch.done) {
      const f = Math.min(1, ch.p / ch.need), cx = ch.kind === 'hold' ? ch.x : Math.round(hx), cy = ch.kind === 'hold' ? ch.y : Math.round(hy) - 2, r = ch.kind === 'hold' ? 58 : 12;
      g.ellipse(cx, cy, r, r * 0.55).stroke({ color: 0x2a1a10, width: 3, alpha: 0.6 });
      g.moveTo(cx, cy - r).arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2).stroke({ color: 0xffd27a, width: 2 }); g.scale.set(1, 1);
    }
    for (const l of this.loops) { l.at += dt; const i = Math.floor(l.at * l.fps); if (l.once && i >= l.t.length) { if (l.end) l.s.texture = l.end; continue; } l.s.texture = l.t[i % l.t.length]; }
    this.loops = this.loops.filter(l => !(l.once && Math.floor(l.at * l.fps) >= l.t.length));
    for (const c of this.chests) {
      if (!c.open && Math.hypot(c.x - hx, (c.y - hy) * 1.3) < 20) { c.open = true; h.fx.burst(c.x, c.y - 14, 24, 80, { ramp: [0xfff2c0, 0xffd060, 0xff9a3c], vy: -60, life: 0.8, size: 2, size1: 1 }); h.reward(c.x, c.y, c.size); }
      if (c.open && c.t < 1) { c.t += dt; const i = Math.floor(c.t * 8); c.s.texture = this.tex.get(i < 4 ? `obj_chest_open_${i}` : 'obj_chest_opened') ?? c.s.texture; }
    }
  }
}
