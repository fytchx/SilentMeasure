import { Container, Graphics, Sprite } from 'pixi.js';
import { HAMMER, ICICLE, MINI_HAMMER, SHIELD, tex, whiteTex } from '../art/pixel';
import { Fx, THEMES, Theme, line, ramp, rampOf } from '../fx/fx';
import { Hittable as Target } from './targets';

/** Universal spell kit. A spell = cooldown + cast animation + ONE behaviour + an element theme (+ optional sprite).
 *  Behaviours: bolt (projectile: chain/bounce/return/pierce), chain (instant arcs), strike (from the sky),
 *  zone (persistent ground field), orbit (objects circling the caster), nova (burst ring), wave (travelling crescent). */

export interface Caster { x: number; y: number; facing: number }
export interface Ctx { fx: Fx; targets: Target[]; caster: Caster; actors: Container; setShield: (inHand: boolean) => void; }

type Common = { theme: string; dmg: number };
export type Behaviour =
  | ({ kind: 'bolt'; sprite?: string; speed: number; hits: number; bounceRange: number; returns?: boolean; pierce?: boolean; size?: number; judgedBounce?: number } & Common)
  | ({ kind: 'chain'; hits: number; range: number } & Common)
  | ({ kind: 'strike'; sprite?: string; splash: number; count?: number; brand?: number } & Common)
  | ({ kind: 'zone'; radius: number; duration: number; tick: number; follow?: boolean; deathBurst?: { radius: number; dmg: number; brand: number } } & Common)
  | ({ kind: 'orbit'; sprite?: string; count: number; radius: number; duration: number; tick: number; perJudged?: { dmg: number; radius: number; cap: number; range: number } } & Common)
  | ({ kind: 'nova'; radius: number } & Common)
  | ({ kind: 'wave'; range: number; width: number } & Common);

export interface SpellDef { id: string; name: string; icon: string[]; cooldown: number; anim: 'melee' | 'cast'; delay: number; b: Behaviour; }

const SPRITES: Record<string, string[]> = { shield: SHIELD, hammer: HAMMER, mini_hammer: MINI_HAMMER, icicle: ICICLE };
const roll = (base: number) => { const crit = Math.random() < 0.2; return { dmg: Math.round(base * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1)), crit }; };
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, (ay - by) * 1.25);
export function nearest(targets: Target[], x: number, y: number, range: number, skip: Set<Target> = new Set(), prefer = 0) {
  let best: Target | undefined, bd = Infinity;
  for (const t of targets) {
    if (!t.alive || skip.has(t)) continue;
    let d = dist(x, y, t.x, t.y); if (d > range) continue;
    if (prefer && Math.sign(t.x - x) !== prefer) d *= 1.6;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
const inZone = (t: Target, x: number, y: number, r: number) => t.alive && dist(x, y, t.x, t.y) <= r;

// ---------------- Judged (Templar Holy mark) ----------------
/** Brand a target Judged for s seconds (refreshes, never shortens). */
export function brand(fx: Fx, t: Target, s: number) {
  if (!t.alive || s <= 0) return; const fresh = t.judged <= 0; t.judged = Math.max(t.judged, s);
  if (fresh) { const th = THEMES.holy; fx.ring(t.x, t.y, 2, 10, 0.25, th.pale, 1, 'ground', th); for (let i = 0; i < 5; i++) fx.emit({ x: t.x + (Math.random() - 0.5) * 8, y: t.cy, vy: -30 - Math.random() * 20, life: 0.35, size: 1, h: 3, ramp: [th.white, th.gold, th.amber] }); }
}
/** Live zones with a death burst (Hallowed Ground): enemies dying inside erupt in holy fire. */
const burstZones: { x: number; y: number; r: number; burst: { radius: number; dmg: number; brand: number }; th: Theme }[] = [];
let burstCtx: Ctx | undefined;
/** Call when any enemy dies (from anything). */
export function onKill(x: number, y: number) {
  const c = burstCtx; if (!c) return;
  for (const z of burstZones) if (dist(z.x, z.y, x, y) <= z.r) {
    const { fx } = c, th = z.th, R = z.burst.radius;
    fx.ring(x, y, 2, R, 0.3, th.pale, 2, 'ground', th); fx.glow(x, y - 6, R, th.amber, 0.8, 'ground', 0.3);
    fx.burst(x, y - 6, 18, 120, { size: 2, size1: 1, ramp: rampOf(th), vy: -40, grav: 90 }); for (let i = 0; i < 6; i++) mote(fx, th, x + (Math.random() - 0.5) * R, y - Math.random() * 8, 'top', 2);
    fx.after(0.05, () => {}, () => { for (const tg of c.targets) if (inZone(tg, x, y, R)) { const r = roll(z.burst.dmg); tg.hit(fx, r.dmg, r.crit, x, y, 2, th); brand(fx, tg, z.burst.brand); } });
    break;
  }
}

/** Loose element particle (flame tongue, snowflake, spark, bubble, drip) at a point. */
function mote(fx: Fx, th: Theme, x: number, y: number, layer: 'ground' | 'top' = 'top', strength = 1) {
  const r = rampOf(th);
  switch (th.motion) {
    case 'rise': fx.emit({ x, y, vy: (-12 - Math.random() * 14) * strength, vx: (Math.random() - 0.5) * 4, life: 0.5 + Math.random() * 0.3, size: 3, size1: 1, drag: 1.5, ramp: r.slice(1), alpha: 0.85, layer }); break;
    case 'drift': fx.emit({ x, y: y - 8 - Math.random() * 14, vy: 8 + Math.random() * 6, vx: (Math.random() - 0.5) * 10, life: 0.8, size: Math.random() < 0.3 ? 2 : 1, ramp: [th.white, th.pale, th.gold, th.amber], layer }); break;
    case 'sparkle': fx.emit({ x, y: y - Math.random() * 10, vy: -4, life: 0.35 + Math.random() * 0.3, size: Math.random() < 0.25 ? 2 : 1, ramp: [th.white, th.pale, th.gold, th.ember], layer }); break;
    case 'bubble': fx.emit({ x, y, vy: -8 - Math.random() * 8, vx: (Math.random() - 0.5) * 3, life: 0.7, size: Math.random() < 0.4 ? 2 : 1, size1: 2, ramp: [th.pale, th.gold, th.amber, th.ember], alpha: 0.9, layer }); break;
    case 'drip': fx.emit({ x, y: y - 6 - Math.random() * 10, vy: 10, grav: 160, life: 0.45, size: 1, h: 2, ramp: [th.pale, th.gold, th.amber, th.ember], add: false, layer }); break;
  }
}

/** Projectile body: a sprite, or a hot pixel orb (core + rim + light). */
function body(c: Ctx, th: Theme, spriteKey?: string, size = 3) {
  if (spriteKey) { const s = new Sprite(tex(SPRITES[spriteKey], spriteKey)); s.anchor.set(0.5); c.actors.addChild(s); return { view: s as Container, sprite: s }; }
  const g = new Graphics(); g.blendMode = 'add'; c.actors.addChild(g);
  const r = size; g.circle(0, 0, r + 1).fill({ color: th.amber, alpha: 0.7 }).circle(0, 0, r).fill(th.gold).circle(0, 0, Math.max(1, r - 1)).fill(th.pale).rect(-1, -1, 2, 2).fill(th.white);
  return { view: g as Container, sprite: undefined };
}

// ---------------- behaviours ----------------
const live: Array<(dt: number) => boolean> = [];
export function stepSpells(dt: number) { for (let i = live.length - 1; i >= 0; i--) if (!live[i](dt)) live.splice(i, 1); }

function bolt(c: Ctx, b: Extract<Behaviour, { kind: 'bolt' }>) {
  const { fx } = c, th = THEMES[b.theme];
  const first = nearest(c.targets, c.caster.x, c.caster.y, 130, undefined, c.caster.facing);
  const { view, sprite } = body(c, th, b.sprite, b.size);
  const light = fx.glow(0, 0, b.sprite ? 11 : 13, th.gold, b.sprite ? 0.45 : 0.7);
  if (b.returns && b.sprite === 'shield') c.setShield(false);
  let x = c.caster.x + c.caster.facing * 10, y = c.caster.y - 22, spin = 0, hits = 0, target = first, back = false, speed = b.speed, n = 0, cap = b.hits;
  const tx = x + c.caster.facing * 110, ty = y;
  const struck = new Set<Target>();
  live.push(dt => {
    spin += dt * 18; n++;
    let gx: number, gy: number;
    if (back) { gx = c.caster.x; gy = c.caster.y - 22; speed = Math.min(speed + 600 * dt, 420); }
    else if (target) { gx = target.x; gy = target.cy; } else { gx = tx; gy = ty; }
    const dx = gx - x, dy = gy - y, d = Math.hypot(dx, dy), step = speed * dt;
    const end = () => { view.destroy(); light.destroy(); return false; };
    if (d <= step + 2) {
      x = gx; y = gy;
      if (back) { fx.burst(x, y, 10, 50, { ramp: rampOf(th) }); fx.ring(c.caster.x, c.caster.y, 2, 12, 0.25, th.pale, 1, 'ground', th); if (b.sprite === 'shield') c.setShield(true); return end(); }
      if (target) {
        if (b.judgedBounce && target.judged > 0) { cap += b.judgedBounce; fx.glow(x, y, 14, th.white, 1, 'top', 0.15); }
        const r = roll(b.dmg); target.hit(fx, r.dmg, r.crit, x - dx, y - dy, 3, th); struck.add(target); hits++;
        fx.burst(x, y, 16, 110, { size: 2, size1: 1, ramp: rampOf(th) }); fx.ring(target.x, target.y, 3, 16, 0.3, th.gold, 2, 'ground', th);
        fx.glow(x, y, 22, th.pale, 0.9, 'top', 0.25); fx.kick(r.crit ? 3 : 1.5, r.crit ? 60 : 35);
        target = hits < cap ? nearest(c.targets, x, y, b.bounceRange, struck) : undefined;
        if (!target) { if (b.returns) back = true; else return end(); }
      } else if (b.returns) back = true; else { fx.burst(x, y, 10, 60, { ramp: rampOf(th) }); return end(); }
    } else { x += (dx / d) * step; y += (dy / d) * step; }
    if (sprite) { const k = Math.cos(spin); sprite.scale.x = Math.sign(k || 1) * Math.max(0.25, Math.abs(k)); }
    view.position.set(Math.round(x), Math.round(y)); view.zIndex = y + 22; light.position.set(Math.round(x), Math.round(y));
    if (sprite && n % 2 === 0) { // afterimage
      const g = new Sprite(sprite.texture); g.anchor.set(0.5); g.scale.x = sprite.scale.x; g.position.copyFrom(view.position); c.actors.addChild(g); g.zIndex = view.zIndex - 0.1;
      fx.after(0.12, t => (g.alpha = 0.45 * (1 - t)), () => g.destroy());
    }
    if (!sprite) { // orb trail
      fx.emit({ x, y, life: 0.25, size: 3, size1: 1, ramp: rampOf(th).slice(1), vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8 });
      if (n % 2 === 0) mote(fx, th, x, y + 4);
    } else if (Math.random() < 0.4) fx.emit({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8, vy: -10, life: 0.35, ramp: rampOf(th) });
    return true;
  });
}

function chain(c: Ctx, b: Extract<Behaviour, { kind: 'chain' }>) {
  const { fx } = c, th = THEMES[b.theme];
  let px = c.caster.x + c.caster.facing * 12, py = c.caster.y - 26; const struck = new Set<Target>();
  let t = nearest(c.targets, c.caster.x, c.caster.y, b.range, undefined, c.caster.facing), i = 0;
  const hop = () => {
    if (!t || i >= b.hits) return;
    const tg = t; fx.bolt(px, py, tg.x, tg.cy, 0.22, th, 4); fx.glow(tg.x, tg.cy, 18, th.gold, 0.9, 'top', 0.2);
    const r = roll(b.dmg * Math.pow(0.85, i)); tg.hit(fx, r.dmg, r.crit, px, py, 2, th); fx.burst(tg.x, tg.cy, 10, 90, { ramp: rampOf(th) }); fx.kick(1.2, 20);
    struck.add(tg); px = tg.x; py = tg.cy; i++; t = nearest(c.targets, px, py, b.range * 0.7, struck);
    fx.after(0.08, () => {}, hop);
  };
  hop();
}

function strike(c: Ctx, b: Extract<Behaviour, { kind: 'strike' }>) {
  const th = THEMES[b.theme]; const picks = new Set<Target>();
  for (let k = 0; k < (b.count ?? 1); k++) {
    const t = nearest(c.targets, c.caster.x, c.caster.y, 140, picks, c.caster.facing); if (!t) break; picks.add(t);
    c.fx.after(k * 0.18, () => {}, () => skyStrike(c, t, b, th));
  }
}
function skyStrike(c: Ctx, target: Target, b: Extract<Behaviour, { kind: 'strike' }>, th: Theme) {
  const { fx } = c; const X = Math.round(target.x), Y = Math.round(target.y);
  const rune = new Graphics(); rune.blendMode = 'add'; fx.ground.addChild(rune);
  const beam = new Graphics(); beam.blendMode = 'add'; fx.top.addChild(beam);
  const rows = b.sprite ? SPRITES[b.sprite] : undefined;
  const obj = rows ? new Sprite(tex(rows, b.sprite!)) : undefined; const objW = rows ? new Sprite(whiteTex(rows, b.sprite!)) : undefined;
  if (obj && objW) { for (const s of [obj, objW]) { s.anchor.set(0.5, 1); s.visible = false; c.actors.addChild(s); } objW.blendMode = 'add'; objW.tint = th.pale; }
  const orb = rows ? undefined : body(c, th, undefined, 5).view; if (orb) orb.visible = false;
  const TEL = 0.38, FALL = 0.2, HOLD = rows ? 0.7 : 0.05, OUT = rows ? 0.45 : 0.3, ALL = TEL + FALL + HOLD + OUT;
  let impacted = false;
  const crack = new Graphics(); crack.blendMode = 'add'; fx.ground.addChild(crack);
  const cracks = Array.from({ length: 7 }, (_, i) => ({ a: (i / 7) * Math.PI * 2 + Math.random() * 0.5, l: 8 + Math.random() * 12 }));
  fx.after(ALL, t0 => {
    const t = t0 * ALL; rune.clear(); beam.clear();
    if (t < TEL + FALL + 0.1) {
      const k = Math.min(1, t / TEL), r = Math.round(4 + 12 * (1 - (1 - k) ** 3));
      rune.ellipse(X, Y, r, Math.round(r * 0.5)).stroke({ color: th.gold, width: 1, alpha: 0.9 });
      for (let i = 0; i < 6; i++) { const a = t * 5 + (i / 6) * Math.PI * 2; rune.rect(Math.round(X + Math.cos(a) * (r + 3)), Math.round(Y + Math.sin(a) * (r + 3) * 0.5), 1, 1).fill(th.pale); }
      if (Math.random() < 0.5) mote(fx, th, X + (Math.random() - 0.5) * 2 * r, Y + (Math.random() - 0.5) * r * 0.5);
    }
    if (t < TEL + FALL && rows) {
      const k = Math.min(1, t / TEL), w = Math.max(1, Math.round(1 + 3 * k));
      beam.rect(X - Math.floor(w / 2), Y - 160, w, 160).fill({ color: th.pale, alpha: 0.18 + 0.3 * k }).rect(X, Y - 160, 1, 160).fill({ color: th.white, alpha: 0.5 * k });
    }
    if (t >= TEL && t < TEL + FALL) {
      const k = (t - TEL) / FALL, yy = Y - 150 * (1 - k * k), xx = rows ? X : X - 60 * (1 - k * k) * 0.5; // orbs come in at an angle
      if (obj && objW) { obj.visible = objW.visible = true; objW.alpha = 0.25; obj.position.set(Math.round(xx), Math.round(yy) + 4); objW.position.copyFrom(obj.position); obj.zIndex = objW.zIndex = Y + 1; }
      if (orb) { orb.visible = true; orb.position.set(Math.round(xx), Math.round(yy)); orb.zIndex = Y + 1; for (let i = 0; i < 4; i++) fx.emit({ x: xx + (Math.random() - 0.5) * 6, y: yy + (Math.random() - 0.5) * 6, life: 0.3, size: 4, size1: 1, ramp: rampOf(th).slice(1), vx: 20, vy: -40 }); }
      else for (let i = 0; i < 3; i++) fx.emit({ x: xx + (Math.random() - 0.5) * 14, y: yy - 20 - Math.random() * 10, vy: -30, life: 0.18, size: 1, h: 5, ramp: [th.white, th.gold] });
    }
    if (!impacted && t >= TEL + FALL) {
      impacted = true; if (obj && objW) { obj.position.set(X, Y + 4); objW.position.copyFrom(obj.position); } if (orb) orb.visible = false;
      fx.kick(5, 90, 0.5);
      fx.ring(X, Y, 4, 44, 0.35, th.pale, 3, 'ground', th); fx.ring(X, Y, 2, 26, 0.25, th.white, 2, 'ground', th);
      fx.burst(X, Y - 4, 34, 170, { size: 2, size1: 1, grav: 260, life: 0.55, ramp: rampOf(th) });
      fx.burst(X, Y - 2, 14, 60, { ramp: [0x8a7a6a, 0x4a3e36], add: false, size: 3, size1: 1, life: 0.6, drag: 4 });
      fx.glow(X, Y - 6, 40, th.gold, 0.7, 'ground', 0.5);
      for (const tg of c.targets) if (tg === target ? tg.alive : inZone(tg, X, Y, b.splash)) { const r = roll(tg === target ? b.dmg : b.dmg * 0.45); tg.hit(fx, r.dmg, r.crit, X, Y - 20, tg === target ? 1 : 4, th); if (b.brand) brand(fx, tg, b.brand); }
    }
    if (impacted) {
      const k = (t - TEL - FALL) / (HOLD + OUT); crack.clear();
      for (const cr of cracks) { const l = Math.round(cr.l * Math.min(1, k * 6)); for (let j = 2; j < l; j++) crack.rect(Math.round(X + Math.cos(cr.a) * j), Math.round(Y + Math.sin(cr.a) * j * 0.5), 1, 1).fill({ color: ramp([th.white, th.gold, th.ember], k), alpha: 1 - k }); }
      if (obj && objW) {
        objW.alpha = Math.max(0, 0.6 - k * 6);
        if (t > TEL + FALL + HOLD) { const o = (t - TEL - FALL - HOLD) / OUT; obj.alpha = 1 - o; objW.alpha = 0.5 * (1 - o); obj.y = objW.y = Math.round(Y + 4 - o * 6); for (let i = 0; i < 2; i++) mote(fx, th, X + (Math.random() - 0.5) * 16, Y - Math.random() * 10); }
      }
    }
  }, () => { rune.destroy(); beam.destroy(); crack.destroy(); obj?.destroy(); objW?.destroy(); orb?.destroy(); });
}

/** Live ground zones (for 'standing in Hallowed Ground' checks). */
export const liveZones: { x: number; y: number; r: number }[] = [];
function zone(c: Ctx, b: Extract<Behaviour, { kind: 'zone' }>) {
  const { fx } = c, th = THEMES[b.theme], R = b.radius; let X = Math.round(c.caster.x), Y = Math.round(c.caster.y);
  const lz = { x: X, y: Y, r: R }; liveZones.push(lz);
  const g = new Graphics(); g.blendMode = 'add'; fx.ground.addChild(g);
  const light = fx.glow(X, Y, R * 1.3, th.amber, 0, 'ground'); light.height = R * 1.3;
  let acc = 0, rot = 0; fx.ring(X, Y, 4, R, 0.3, th.pale, 3, 'ground', th);
  const bz = b.deathBurst ? { x: X, y: Y, r: R, burst: b.deathBurst, th } : undefined; if (bz) { burstZones.push(bz); burstCtx = c; }
  fx.after(b.duration, (t, dt) => {
    if (b.follow) { X = Math.round(c.caster.x); Y = Math.round(c.caster.y); lz.x = X; lz.y = Y; light.position.set(X, Y); if (bz) { bz.x = X; bz.y = Y; } }
    const fade = t < 0.08 ? t / 0.08 : t > 0.88 ? (1 - t) / 0.12 : 1; rot += dt * 0.9; light.alpha = 0.55 * fade;
    g.clear()
      .ellipse(X, Y, R, Math.round(R * 0.5)).fill({ color: th.amber, alpha: 0.2 * fade })
      .ellipse(X, Y, R - 6, Math.round((R - 6) * 0.5)).fill({ color: th.gold, alpha: 0.08 * fade })
      .ellipse(X, Y, R, Math.round(R * 0.5)).stroke({ color: th.gold, width: 1, alpha: 0.85 * fade });
    for (let i = 0; i < 24; i++) { if (i % 3 === 2) continue; const a = rot + (i / 24) * Math.PI * 2, rr = R - 4; g.rect(Math.round(X + Math.cos(a) * rr), Math.round(Y + Math.sin(a) * rr * 0.5), 2, 1).fill({ color: th.pale, alpha: 0.9 * fade }); }
    for (let i = 0; i < 4; i++) { const a = -rot * 0.6 + (i / 4) * Math.PI * 2; for (let j = 4; j < R - 10; j += 2) g.rect(Math.round(X + Math.cos(a) * j), Math.round(Y + Math.sin(a) * j * 0.5), 1, 1).fill({ color: th.gold, alpha: 0.6 * fade }); }
    const n = Math.random() < 0.5 ? Math.round(3 * fade) : Math.round(2 * fade);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, rr = R * Math.sqrt(0.15 + Math.random() * 0.85) * 0.95, py = Y + Math.sin(a) * rr * 0.5; mote(fx, th, X + Math.cos(a) * rr, py, py < Y ? 'ground' : 'top'); }
    acc += dt;
    if (acc >= b.tick) { acc -= b.tick; for (const tg of c.targets) if (inZone(tg, X, Y, R)) { const r = roll(b.dmg); tg.hit(fx, r.dmg, r.crit, X, Y, 0.5, th); for (let i = 0; i < 4; i++) mote(fx, th, tg.x + (Math.random() - 0.5) * 8, tg.y - Math.random() * 6, 'top', 2); } }
  }, () => { g.destroy(); light.destroy(); liveZones.splice(liveZones.indexOf(lz), 1); if (bz) burstZones.splice(burstZones.indexOf(bz), 1); });
}

function orbit(c: Ctx, b: Extract<Behaviour, { kind: 'orbit' }>) {
  const { fx } = c, th = THEMES[b.theme], R = b.radius;
  const objs = Array.from({ length: b.count }, () => body(c, th, b.sprite, 2));
  objs.forEach(o => o.sprite?.anchor.set(0.5, 0.3));
  const arcs = new Graphics(); arcs.blendMode = 'add'; fx.top.addChild(arcs);
  const floor = new Graphics(); floor.blendMode = 'add'; fx.ground.addChild(floor);
  let ang = 0, acc = 0; fx.ring(c.caster.x, c.caster.y, 4, R + 4, 0.3, th.pale, 2, 'ground', th); fx.kick(2, 0);
  fx.after(b.duration, (t, dt) => {
    const X = c.caster.x, Y = c.caster.y; let nj = 0;
    if (b.perJudged) { for (const tg of c.targets) if (tg.judged > 0 && inZone(tg, X, Y, b.perJudged.range)) nj++; nj = Math.min(nj, b.perJudged.cap); }
    const pj = b.perJudged, grow = Math.min(1, t / 0.18), shrink = t > 0.85 ? (1 - t) / 0.15 : 1, r = R * (1 + (pj ? nj * pj.radius : 0)) * grow * (0.6 + 0.4 * shrink); ang += dt * (11 + nj);
    objs.forEach((o, i) => {
      const a = ang + (i / b.count) * Math.PI * 2, hx = X + Math.cos(a) * r, hy = Y - 12 + Math.sin(a) * r * 0.5;
      o.view.position.set(Math.round(hx), Math.round(hy)); if (o.sprite) o.view.rotation = Math.round((ang * 2.2 + i) / (Math.PI / 4)) * (Math.PI / 4);
      o.view.zIndex = Y + Math.sin(a) * r * 0.5; o.view.alpha = shrink;
      fx.emit({ x: hx, y: hy - 3, vx: -Math.sin(a) * 30, vy: Math.cos(a) * 15, life: 0.25, size: 2, size1: 1, ramp: rampOf(th) });
    });
    arcs.clear(); floor.clear();
    for (let k = 0; k < 3; k++) { const rr = r * (0.75 + k * 0.15), base = ang * (1.3 - k * 0.15) + k * 2, hgt = Y - 4 - k * 9; for (let j = 0; j < 14; j++) { const a = base + j * 0.11; arcs.rect(Math.round(X + Math.cos(a) * rr), Math.round(hgt + Math.sin(a) * rr * 0.45), 2, 1).fill({ color: j < 3 ? th.white : th.gold, alpha: (1 - j / 14) * 0.9 * shrink }); } }
    floor.ellipse(X, Y, Math.round(r + 2), Math.round((r + 2) * 0.5)).stroke({ color: th.gold, width: 1, alpha: 0.7 * shrink }).fill({ color: th.amber, alpha: 0.08 * shrink });
    acc += dt;
    if (acc >= b.tick) { acc -= b.tick; let any = false; for (const tg of c.targets) if (inZone(tg, X, Y, r + 6)) { const ro = roll(b.dmg * (1 + (pj ? nj * pj.dmg : 0))); tg.hit(fx, ro.dmg, ro.crit, X, Y, 3, th); fx.burst(tg.x, tg.cy, 8, 90, { ramp: rampOf(th) }); any = true; } if (any) fx.kick(1.5, 25); }
  }, () => { objs.forEach(o => o.view.destroy()); arcs.destroy(); floor.destroy(); });
}

function nova(c: Ctx, b: Extract<Behaviour, { kind: 'nova' }>) {
  const { fx } = c, th = THEMES[b.theme], X = c.caster.x, Y = c.caster.y, R = b.radius;
  fx.kick(3, 50, 0.3); fx.glow(X, Y - 10, R, th.gold, 0.8, 'ground', 0.45);
  fx.ring(X, Y, 4, R, 0.35, th.pale, 3, 'ground', th); fx.ring(X, Y, 2, R * 0.7, 0.3, th.white, 2, 'ground', th);
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; fx.emit({ x: X + Math.cos(a) * 6, y: Y - 6 + Math.sin(a) * 3, vx: Math.cos(a) * R * 3.2, vy: Math.sin(a) * R * 1.6, drag: 5, life: 0.4, size: 2, size1: 1, ramp: rampOf(th) }); }
  for (let i = 0; i < 14; i++) mote(fx, th, X + (Math.random() - 0.5) * R * 1.6, Y + (Math.random() - 0.5) * R * 0.8);
  fx.after(0.12, () => {}, () => { for (const tg of c.targets) if (inZone(tg, X, Y, R)) { const r = roll(b.dmg); tg.hit(fx, r.dmg, r.crit, X, Y, 5, th); } });
}

function wave(c: Ctx, b: Extract<Behaviour, { kind: 'wave' }>) {
  const { fx } = c, th = THEMES[b.theme], f = c.caster.facing; const Y = c.caster.y; let x = c.caster.x + f * 8, travelled = 0;
  const g = new Graphics(); g.blendMode = 'add'; c.actors.addChild(g); const struck = new Set<Target>();
  const light = fx.glow(x, Y - 12, 16, th.gold, 0.6);
  live.push(dt => {
    const v = 220 * dt; x += f * v; travelled += v; const k = travelled / b.range; g.clear(); light.position.set(Math.round(x), Y - 12); light.alpha = 0.6 * (1 - k);
    const h = b.width; // crescent: an arc of pixels, bright leading edge
    for (let i = -h; i <= h; i++) {
      const bend = Math.round((1 - (i / h) ** 2) * 6) * f, px = Math.round(x + bend), py = Math.round(Y - 12 + i * 0.9);
      line(g, px - f * 10, py, px, py, ramp([th.gold, th.amber, th.ember], Math.abs(i) / h), 0.7 * (1 - k), 1);
      g.rect(px, py, 3, 1).fill({ color: Math.abs(i) < h * 0.6 ? th.white : th.pale, alpha: 1 - k * 0.5 });
    }
    g.zIndex = Y + 1;
    if (Math.random() < 0.8) mote(fx, th, x - f * 4, Y + (Math.random() - 0.5) * 6);
    for (const tg of c.targets) if (!struck.has(tg) && tg.alive && Math.abs(tg.x - x) < 7 && Math.abs(tg.y - Y) < h * 0.8) {
      struck.add(tg); const r = roll(b.dmg); tg.hit(fx, r.dmg, r.crit, x - f * 10, Y, 5, th); fx.burst(tg.x, tg.cy, 12, 100, { ramp: rampOf(th) }); fx.kick(1.5, 30);
    }
    if (travelled >= b.range) { g.destroy(); light.destroy(); return false; }
    return true;
  });
}

export function castSpell(c: Ctx, sp: SpellDef) {
  const b = sp.b;
  switch (b.kind) {
    case 'bolt': return bolt(c, b); case 'chain': return chain(c, b); case 'strike': return strike(c, b);
    case 'zone': return zone(c, b); case 'orbit': return orbit(c, b); case 'nova': return nova(c, b); case 'wave': return wave(c, b);
  }
}
/** Whether the spell has something to do right now (e.g. a strike needs a target, the shield must be in hand). */
export function canCast(c: Ctx, sp: SpellDef, shieldIn: boolean) {
  const b = sp.b;
  if (b.kind === 'bolt' && b.sprite === 'shield' && !shieldIn) return false;
  if (b.kind === 'strike' || b.kind === 'chain') return !!nearest(c.targets, c.caster.x, c.caster.y, 140, undefined, c.caster.facing);
  return true;
}

// ---------------- kits (data only) ----------------
const ICON: Record<Behaviour['kind'], string[]> = {
  bolt: ['....hh', '..hhhh', 'hhhhhh', '..hhhh', '....hh'], chain: ['h....', '.h...', '..hh.', '....h', '...h.', '..h..'],
  strike: ['..h..', '..h..', '..h..', 'hhhhh', '.hhh.', '..h..'], zone: ['.h.h.h.', 'h.h.h.h', '.hhhhh.', 'hhhhhhh'],
  orbit: ['..h..', 'h...h', '..o..', 'h...h', '..h..'], nova: ['h.h.h', '.hhh.', 'hhhhh', '.hhh.', 'h.h.h'], wave: ['hh...', '.hh..', '..hhh', '.hh..', 'hh...'],
};
export const TEMPLAR_SPELLS: SpellDef[] = [
  { id: 'aegis_throw', name: 'Aegis Throw', icon: SHIELD, cooldown: 4, anim: 'melee', delay: 0.2, b: { kind: 'bolt', theme: 'holy', sprite: 'shield', speed: 240, hits: 4, bounceRange: 85, returns: true, dmg: 46, judgedBounce: 2 } },
  { id: 'verdict', name: 'Verdict', icon: HAMMER, cooldown: 6, anim: 'cast', delay: 0.15, b: { kind: 'strike', theme: 'holy', sprite: 'hammer', splash: 22, dmg: 160, brand: 6 } },
  { id: 'hallowed_ground', name: 'Hallowed Ground', icon: ['..g..', '.gGg.', 'gGwGg', '.gGg.', 'oooooo'], cooldown: 10, anim: 'cast', delay: 0.2, b: { kind: 'zone', theme: 'holy', radius: 40, duration: 6, tick: 0.5, dmg: 16, deathBurst: { radius: 26, dmg: 34, brand: 5 } } },
  { id: 'hammerstorm', name: 'Hammerstorm', icon: MINI_HAMMER, cooldown: 8, anim: 'melee', delay: 0.1, b: { kind: 'orbit', theme: 'holy', sprite: 'mini_hammer', count: 5, radius: 44, duration: 1.6, tick: 0.25, dmg: 30, perJudged: { dmg: 0.15, radius: 0.06, cap: 5, range: 70 } } },
];

/** Spell Lab: every behaviour in a chosen element, to audition combinations. */
export function labKit(theme: string): SpellDef[] {
  const frost = theme === 'frost';
  const list: [Behaviour['kind'], string, Behaviour][] = [
    ['bolt', 'Bolt', { kind: 'bolt', theme, speed: 230, hits: 1, bounceRange: 0, dmg: 60, size: 3 }],
    ['bolt', 'Ricochet', { kind: 'bolt', theme, speed: 230, hits: 4, bounceRange: 85, dmg: 40, size: 2 }],
    ['chain', 'Chain', { kind: 'chain', theme, hits: 5, range: 110, dmg: 55 }],
    ['strike', 'Strike', { kind: 'strike', theme, sprite: frost ? 'icicle' : undefined, splash: 24, dmg: 140, count: frost ? 3 : 1 }],
    ['zone', 'Field', { kind: 'zone', theme, radius: 40, duration: 5, tick: 0.5, dmg: 16 }],
    ['orbit', 'Orbit', { kind: 'orbit', theme, count: 6, radius: 40, duration: 1.6, tick: 0.25, dmg: 26 }],
    ['nova', 'Nova', { kind: 'nova', theme, radius: 46, dmg: 70 }],
    ['wave', 'Wave', { kind: 'wave', theme, range: 120, width: 14, dmg: 65 }],
  ];
  return list.map(([k, name, b], i) => ({ id: `lab_${i}`, name, icon: ICON[k], cooldown: 0.6, anim: k === 'orbit' || k === 'wave' ? 'melee' : 'cast', delay: 0.15, b }));
}
