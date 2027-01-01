import { Container, Graphics, Sprite } from 'pixi.js';
import { Fx, Theme, HOLY } from '../fx/fx';
import { Hittable, JUDGE } from '../combat/targets';
import { art, animSet, type AnimSet } from './assets';
import { EnemyDef } from './data';

/** One pooled enemy. Same hit() contract as dummies, so every spell works on it. */
export class Enemy implements Hittable {
  view = new Container(); body = new Sprite(); white = new Sprite(); bar = new Graphics();
  def!: EnemyDef; x = 0; y = 0; px = 0; py = 0; hp = 0; max = 0; on = false; flash = 0; kx = 0; ky = 0; t = Math.random() * 10; barT = 0; judged = 0; empowered = false; rune = new Graphics(); atkCd = 0; slot = Math.random() * Math.PI * 2; mode = 0; modeT = 0; cdx = 0; cdy = 0;
  /** atlas animation state */ anim?: AnimSet; cur = 'walk'; at = 0; lock = 0; moving = true;
  /** haste from a Bell Acolyte */ buffT = 0; /** rooted in place (boss windup, archer draw) */ hold = 0; /** free per-type timers */ aT = 1 + Math.random() * 2; phase = 1;
  onDeath: (e: Enemy) => void = () => {};
  constructor() {
    const sh = new Graphics().ellipse(0, 0, 6, 2).fill({ color: 0, alpha: 0.35 });
    for (const s of [this.body, this.white]) s.anchor.set(0.5, 1);
    this.white.blendMode = 'add'; this.rune.blendMode = 'add'; this.view.addChild(sh, this.body, this.white, this.bar, this.rune); this.view.visible = false;
  }
  get alive() { return this.on; }
  /** Play a one-shot animation (attack, hit, summon...) for `dur` seconds, or its natural length at 10 fps. */
  play(name: string, dur?: number) { const a = this.anim?.[name]; if (!a) return; this.cur = name; this.at = 0; this.lock = dur ?? a.t.length / 10; }
  frame() {
    const A = this.anim!; const a = A[this.cur] ?? A.walk ?? A.idle; const n = a.t.length;
    const fps = this.cur === 'walk' ? 5 + this.def.speed / 9 : this.cur === 'idle' ? 6 : this.lock > 0 ? n / Math.max(0.05, this.lockMax()) : 10;
    let f = Math.floor(this.at * fps); f = this.cur === 'walk' || this.cur === 'idle' ? f % n : Math.min(n - 1, f);
    this.body.texture = a.t[f]; this.white.texture = a.w[f]; this.body.anchor.set(a.ax[f], 1); this.white.anchor.set(a.ax[f], 1);
  }
  private lockMax() { return this.lock + this.at; }
  get cy() { return this.y - this.body.height * 0.5; }
  spawn(def: EnemyDef, x: number, y: number, hpMul: number) {
    this.def = def; this.x = this.px = x; this.y = this.py = y; this.max = this.hp = Math.round(def.hp * hpMul); this.on = true; this.kx = this.ky = 0; this.barT = 0; this.atkCd = 0.6; this.mode = 0; this.modeT = 0; this.slot = Math.random() * Math.PI * 2; this.judged = 0; this.empowered = false; this.body.tint = 0xffffff; this.buffT = this.hold = 0; this.aT = 1 + Math.random() * 2; this.phase = 1;
    this.anim = def.anim ? animSet(def.anim) : undefined; this.cur = 'walk'; this.at = Math.random(); this.lock = 0;
    if (this.anim) this.frame(); else { const a = art(def.sprite); this.body.texture = a.frames[0]; this.white.texture = a.white[0]; this.body.anchor.set(0.5, 1); this.white.anchor.set(0.5, 1); } this.view.visible = true; this.view.alpha = 0;
  }
  hit(fx: Fx, dmg: number, crit: boolean, fromX: number, fromY: number, knock = 2, th: Theme = HOLY) {
    if (!this.on) return;
    if (this.judged > 0) dmg *= JUDGE.amp;
    this.hp -= dmg; this.flash = 3; this.barT = 2;
    if (this.anim && this.lock <= 0 && this.def.tier !== 'boss') this.play('hit', 0.16);
    const dx = this.x - fromX, dy = this.y - fromY, m = Math.hypot(dx, dy) || 1, k = (knock * 2.2) / this.def.mass;
    this.kx += (dx / m) * k; this.ky += (dy / m) * k * 0.6;
    fx.number(this.x, this.y - this.body.height - 4, Math.round(dmg), crit ? th.pale : th.gold, crit);
    if (this.hp <= 0) {
      this.on = false; this.view.visible = false;
      fx.burst(this.x, this.cy, this.anim ? 6 : 14, 70, { ramp: [0xd8d0b8, 0x7a8a6a, 0x3a2a2a], add: false, grav: 140, life: 0.5, size: 2, size1: 1 });
      this.onDeath(this);
    }
  }
}

/** Death animations play out on pooled corpse sprites, hold a moment on the ground, then fade. */
class Corpses {
  private pool: { s: Sprite; a?: import('./assets').Anim; t: number; on: boolean }[] = [];
  constructor(layer: Container, n = 48) { for (let i = 0; i < n; i++) { const s = new Sprite(); s.visible = false; layer.addChild(s); this.pool.push({ s, t: 0, on: false }); } }
  spawn(e: Enemy) {
    const a = e.anim?.death; if (!a) return; const c = this.pool.find(c => !c.on) ?? this.pool[0];
    c.on = true; c.a = a; c.t = 0; c.s.visible = true; c.s.alpha = 1; c.s.position.set(Math.round(e.x), Math.round(e.y)); c.s.zIndex = e.y - 2; c.s.scale.x = e.body.scale.x; c.s.tint = e.body.tint;
  }
  step(dt: number) {
    for (const c of this.pool) { if (!c.on || !c.a) continue; c.t += dt; const n = c.a.t.length, f = Math.min(n - 1, Math.floor(c.t * 11));
      c.s.texture = c.a.t[f]; c.s.anchor.set(c.a.ax[f], 1); const hold = n / 11 + 1.4; if (c.t > hold) c.s.alpha = Math.max(0, 1 - (c.t - hold) * 2); if (c.s.alpha <= 0) { c.on = false; c.s.visible = false; } }
  }
  clear() { for (const c of this.pool) { c.on = false; c.s.visible = false; } }
}

/** Fixed pool + spatial hash for separation (no allocation per frame). */
export class Horde {
  list: Enemy[] = []; private grid = new Map<number, Enemy[]>(); corpses: Corpses;
  constructor(n: number, layer: Container, onDeath: (e: Enemy) => void) {
    this.corpses = new Corpses(layer);
    for (let i = 0; i < n; i++) { const e = new Enemy(); e.onDeath = x => { this.corpses.spawn(x); onDeath(x); }; layer.addChild(e.view); this.list.push(e); }
  }
  get count() { let n = 0; for (const e of this.list) if (e.on) n++; return n; }
  /** Draw enemies between their last two sim positions (a = 0..1) so motion is smooth at any refresh rate. */
  lerp(a: number) { for (const e of this.list) if (e.on) e.view.position.set(Math.round(e.px + (e.x - e.px) * a), Math.round(e.py + (e.y - e.py) * a)); }
  spawn(def: EnemyDef, x: number, y: number, hpMul: number) { const e = this.list.find(e => !e.on); if (e) e.spawn(def, x, y, hpMul); return e; }
  clear() { for (const e of this.list) { e.on = false; e.view.visible = false; } this.corpses.clear(); }
  step(dt: number, px: number, py: number, blocked: (x: number, y: number) => boolean) {
    const C = 12, key = (x: number, y: number) => (Math.floor(x / C) + 1000) * 4096 + Math.floor(y / C) + 1000;
    this.corpses.step(dt);
    for (const e of this.list) { e.px = e.x; e.py = e.y; }
    this.grid.forEach(a => (a.length = 0));
    for (const e of this.list) if (e.on) { const k = key(e.x, e.y); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(e); }
    for (const e of this.list) {
      if (!e.on) continue;
      e.t += dt; e.flash = Math.max(0, e.flash - 1); e.barT -= dt;
      // AI: each enemy holds a slot angle around the hero and closes on that point, so packs surround instead of
      // queueing in a line. Fast walkers flank wider. Gravebrutes wind up and charge. Wisps keep range and dart in.
      const rd = Math.hypot(px - e.x, py - e.y) || 1, id = e.def.id;
      const ring = id === 'wisp' ? 62 : id === 'archer' ? 96 : id === 'acolyte' ? 70 : id === 'skeleton' || id === 'hound' ? 30 : 14, lead = Math.min(1, rd / 140);
      let tx = px + Math.cos(e.slot) * ring * lead, ty = py + Math.sin(e.slot) * ring * 0.6 * lead;
      if (id === 'wisp') { e.modeT -= dt; if (e.modeT <= 0) { e.mode = e.mode ? 0 : 1; e.modeT = e.mode ? 0.9 : 2.2 + Math.random(); } if (e.mode) { tx = px; ty = py; } e.slot += dt * 0.6; }
      let spd = e.buffT > 0 ? 1.35 : 1; e.buffT -= dt; if (e.hold > 0) { e.hold -= dt; spd = 0; }
      if (id === 'brute') {
        e.modeT -= dt;
        if (e.mode === 0 && rd < 95 && e.modeT <= 0) { e.mode = 1; e.modeT = 0.6; e.flash = 0; }
        else if (e.mode === 1) { spd = 0; e.white.visible = Math.sin(e.t * 40) > 0; if (e.modeT <= 0) { e.mode = 2; e.modeT = 0.55; e.cdx = (px - e.x) / rd; e.cdy = (py - e.y) / rd; } }
        else if (e.mode === 2) { spd = 3.4; tx = e.x + e.cdx * 100; ty = e.y + e.cdy * 100; if (e.modeT <= 0) { e.mode = 0; e.modeT = 2.5; } }
      }
      let dx = tx - e.x, dy = ty - e.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      if (d < 3 && rd > 10) { dx = (px - e.x) / rd; dy = (py - e.y) / rd; }
      let sx = 0, sy = 0; const cgx = Math.floor(e.x / C), cgy = Math.floor(e.y / C);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const a = this.grid.get((cgx + ox + 1000) * 4096 + cgy + oy + 1000); if (!a) continue;
        for (const o of a) { if (o === e) continue; const ex = e.x - o.x, ey = e.y - o.y, dd = Math.hypot(ex, ey), min = e.def.r + o.def.r; if (dd < min && dd > 0.01) { const f = ((min - dd) / min) * (o.def.mass / (e.def.mass + o.def.mass)) * 2; sx += (ex / dd) * f; sy += (ey / dd) * f; } }
      }
      const v = e.def.speed * dt * spd, nx = e.x + dx * v + sx * 0.8 + e.kx * 0.5, ny = e.y + dy * v * 0.8 + sy * 0.8 + e.ky * 0.5;
      e.kx *= 0.82; e.ky *= 0.82;
      const mv = Math.abs(nx - e.x) + Math.abs(ny - e.y);
      if (!blocked(nx, e.y)) e.x = nx; if (!blocked(e.x, ny)) e.y = ny;
      // Real art: play its walk strip (fps scales with speed); stand-ins get a bob instead.
      let bob = 0;
      if (e.anim) { e.at += dt; if (e.lock > 0) e.lock -= dt; else { const want = spd > 0 && mv > 0.05 ? 'walk' : 'idle'; if (want !== e.cur) { e.cur = want; e.at = 0; } } e.frame(); }
      else { const a = art(e.def.sprite), n = a.frames.length;
        if (n > 1) { const f = Math.floor(e.t * (3 + e.def.speed / 8)) % n; e.body.texture = a.frames[f]; e.white.texture = a.white[f]; }
        else bob = Math.abs(Math.sin(e.t * 8)); }
      e.view.position.set(Math.round(e.x), Math.round(e.y)); e.view.zIndex = e.y; e.view.alpha = Math.min(1, e.view.alpha + dt * 4);
      e.body.scale.x = e.white.scale.x = dx < 0 ? -1 : 1; e.body.y = e.white.y = -Math.round(bob);
      if (!(e.def.id === 'brute' && e.mode === 1)) e.white.visible = e.flash > 0;
      // Judged: a gold rune floats over the head while the mark lasts
      e.judged = Math.max(0, e.judged - dt); e.rune.clear();
      if (e.judged > 0) {
        const top = -Math.round(e.body.height) - 6 + Math.round(Math.sin(e.t * 6)), a = e.judged < 1 ? (Math.sin(e.t * 30) > 0 ? 1 : 0.3) : 1;
        e.rune.rect(-1, top - 4, 2, 7).fill({ color: 0xfff0b0, alpha: a }).rect(-3, top - 2, 6, 1).fill({ color: 0xffd060, alpha: a })
          .rect(-3, top + 3, 6, 1).fill({ color: 0xffd060, alpha: 0.8 * a }).rect(-4, top - 4, 1, 1).fill({ color: 0xffb040, alpha: a }).rect(3, top - 4, 1, 1).fill({ color: 0xffb040, alpha: a });
      }
      e.bar.clear();
      if (e.barT > 0 && e.def.mass >= 2) { const w = 18, f = Math.max(0, Math.round((e.hp / e.max) * (w - 2))), top = -e.body.height - 4; e.bar.rect(-w / 2, top, w, 3).fill(0x180e14).rect(-w / 2 + 1, top + 1, f, 1).fill(0xc83a3a); }
    }
  }
}
