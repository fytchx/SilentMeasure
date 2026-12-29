import { Container, Graphics, Sprite } from 'pixi.js';
import { HAMMER, MINI_HAMMER, SHIELD, tex, whiteTex } from '../art/pixel';
import { Fx, HOLY, ramp } from '../fx/fx';
import { Target } from './targets';

/** Spells are data: a cooldown, a cast animation, and one of a few reusable behaviours
 *  (projectile, sky strike, ground zone, orbit). New spells are mostly new configs of these. */

export interface Caster { x: number; y: number; facing: number }
export interface Ctx {
  fx: Fx; targets: Target[]; caster: Caster; actors: Container;
  setShield: (inHand: boolean) => void;
}
export interface SpellDef {
  id: string; name: string; icon: string[]; cooldown: number; anim: 'melee' | 'cast';
  delay: number; // seconds into the cast animation when the effect fires
  canCast?: (c: Ctx) => boolean;
  fire: (c: Ctx) => void;
}

const roll = (base: number) => { const crit = Math.random() < 0.2; return { dmg: Math.round(base * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1)), crit }; };
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, (ay - by) * 1.25);
export function nearest(c: Ctx, x: number, y: number, range: number, skip: Set<Target> = new Set(), prefer = 0) {
  let best: Target | undefined, bd = Infinity;
  for (const t of c.targets) {
    if (!t.alive || skip.has(t)) continue;
    let d = dist(x, y, t.x, t.y); if (d > range) continue;
    if (prefer && Math.sign(t.x - x) !== prefer) d *= 1.6; // favour what the hero faces
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
const inZone = (t: Target, x: number, y: number, r: number) => t.alive && dist(x, y, t.x, t.y) <= r;

// ---------- behaviour: bouncing projectile that returns ----------
interface ProjOpts { rows: string[]; key: string; speed: number; hits: number; bounceRange: number; dmg: number; returns: boolean; }
function projectile(c: Ctx, o: ProjOpts) {
  const first = nearest(c, c.caster.x, c.caster.y, 130, undefined, c.caster.facing);
  const { fx } = c;
  const s = new Sprite(tex(o.rows, o.key)); s.anchor.set(0.5);
  const light = fx.glow(0, 0, 11, HOLY.gold, 0.45);
  c.actors.addChild(s); c.setShield(false);
  let ghostN = 0; let x = c.caster.x + c.caster.facing * 10, y = c.caster.y - 22, spin = 0, hits = 0, target = first, back = false, speed = o.speed;
  let tx = x + c.caster.facing * 90, ty = y; // nothing to hit: fly out straight, then come back
  const struck = new Set<Target>();
  const tick = (dt: number) => {
    spin += dt * 18;
    let gx: number, gy: number;
    if (back) { gx = c.caster.x; gy = c.caster.y - 22; speed = Math.min(speed + 600 * dt, 420); }
    else if (target) { gx = target.x; gy = target.cy; }
    else { gx = tx; gy = ty; }
    const dx = gx - x, dy = gy - y, d = Math.hypot(dx, dy), stepLen = speed * dt;
    if (d <= stepLen + 2) {
      x = gx; y = gy;
      if (back) { // caught
        fx.burst(x, y, 10, 50, { size: 1 }); fx.ring(c.caster.x, c.caster.y, 2, 12, 0.25, HOLY.pale, 1);
        c.setShield(true); s.destroy(); light.destroy(); return false;
      }
      if (target) {
        const r = roll(o.dmg); target.hit(fx, r.dmg, r.crit, x - dx, y - dy, 3); struck.add(target); hits++;
        fx.burst(x, y, 16, 110, { size: 2, size1: 1 }); fx.ring(target.x, target.y, 3, 16, 0.3, HOLY.gold, 2); fx.kick(r.crit ? 3 : 1.5, r.crit ? 60 : 35);
        fx.glow(x, y, 22, HOLY.pale, 0.9, 'top', 0.25);
        target = hits < o.hits ? nearest(c, x, y, o.bounceRange, struck) : undefined;
        if (!target) back = true;
      } else back = true;
    } else { x += (dx / d) * stepLen; y += (dy / d) * stepLen; }
    // spinning on its vertical axis reads as a thrown disc in side view
    s.scale.x = Math.cos(spin) >= 0 ? Math.max(0.25, Math.abs(Math.cos(spin))) : -Math.max(0.25, Math.abs(Math.cos(spin)));
    s.position.set(Math.round(x), Math.round(y)); s.zIndex = y + 22;
    light.position.set(Math.round(x), Math.round(y));
    // afterimage + sparks
    if ((ghostN = (ghostN + 1) % 2) === 0) {
    const ghost = new Sprite(tex(o.rows, o.key)); ghost.anchor.set(0.5);
    ghost.scale.x = s.scale.x; ghost.position.copyFrom(s.position); c.actors.addChild(ghost); ghost.zIndex = s.zIndex - 0.1;
    fx.after(0.12, t => (ghost.alpha = 0.45 * (1 - t)), () => ghost.destroy()); }
    if (Math.random() < 0.4) fx.emit({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8, vy: -10, life: 0.35, size: 1 });
    return true;
  };
  return tick;
}

// ---------- behaviour: weapon summoned from the sky ----------
function skyStrike(c: Ctx, target: Target, dmg: number) {
  const { fx } = c; const X = Math.round(target.x), Y = Math.round(target.y);
  const rune = new Graphics(); rune.blendMode = 'add'; fx.ground.addChild(rune);
  const beam = new Graphics(); beam.blendMode = 'add'; fx.top.addChild(beam);
  const ham = new Sprite(tex(HAMMER, 'hammer')); ham.anchor.set(0.5, 1); ham.visible = false; c.actors.addChild(ham);
  const hamW = new Sprite(whiteTex(HAMMER, 'hammer')); hamW.anchor.set(0.5, 1); hamW.blendMode = 'add'; hamW.tint = HOLY.pale; hamW.visible = false; c.actors.addChild(hamW);
  const TEL = 0.38, FALL = 0.2, HOLD = 0.7, OUT = 0.45, ALL = TEL + FALL + HOLD + OUT;
  let impacted = false;
  const crack = new Graphics(); crack.blendMode = 'add'; fx.ground.addChild(crack);
  const cracks = Array.from({ length: 7 }, (_, i) => ({ a: (i / 7) * Math.PI * 2 + Math.random() * 0.5, l: 8 + Math.random() * 12 }));
  fx.after(ALL, t0 => {
    const t = t0 * ALL;
    // telegraph: spinning rune on the ground + gathering light column
    rune.clear();
    if (t < TEL + FALL + 0.1) {
      const k = Math.min(1, t / TEL), r = Math.round(4 + 12 * (1 - (1 - k) ** 3));
      rune.ellipse(X, Y, r, Math.round(r * 0.5)).stroke({ color: HOLY.gold, width: 1, alpha: 0.9 });
      for (let i = 0; i < 6; i++) { const a = t * 5 + (i / 6) * Math.PI * 2; rune.rect(Math.round(X + Math.cos(a) * (r + 3)), Math.round(Y + Math.sin(a) * (r + 3) * 0.5), 1, 1).fill(HOLY.pale); }
      if (Math.random() < 0.6) fx.emit({ x: X + (Math.random() - 0.5) * 2 * r, y: Y + (Math.random() - 0.5) * r * 0.5, vy: -40 - Math.random() * 30, life: 0.4, size: 1, h: 2 });
    }
    beam.clear();
    if (t < TEL + FALL) {
      const k = Math.min(1, t / TEL), w = Math.max(1, Math.round(1 + 3 * k));
      beam.rect(X - Math.floor(w / 2), Y - 160, w, 160).fill({ color: HOLY.pale, alpha: 0.18 + 0.3 * k });
      beam.rect(X, Y - 160, 1, 160).fill({ color: HOLY.white, alpha: 0.5 * k });
    }
    // fall
    if (t >= TEL && t < TEL + FALL) {
      const k = (t - TEL) / FALL, yy = Y - 150 * (1 - k * k);
      ham.visible = true; hamW.visible = true; hamW.alpha = 0.25;
      ham.position.set(X, Math.round(yy) + 4); hamW.position.copyFrom(ham.position); ham.zIndex = hamW.zIndex = Y + 1;
      for (let i = 0; i < 3; i++) fx.emit({ x: X + (Math.random() - 0.5) * 14, y: yy - 20 - Math.random() * 10, vy: -30, life: 0.18, size: 1, h: 5, ramp: [HOLY.white, HOLY.gold] });
    }
    // impact
    if (!impacted && t >= TEL + FALL) {
      impacted = true; ham.position.set(X, Y + 4); hamW.position.copyFrom(ham.position);
      fx.kick(5, 90, 0.5);
      fx.ring(X, Y, 4, 44, 0.35, HOLY.pale, 3); fx.ring(X, Y, 2, 26, 0.25, HOLY.white, 2);
      fx.burst(X, Y - 4, 34, 170, { size: 2, size1: 1, grav: 260, life: 0.55 });
      fx.burst(X, Y - 2, 14, 60, { ramp: [0x8a7a6a, 0x4a3e36], add: false, size: 3, size1: 1, life: 0.6, drag: 4 });
      fx.glow(X, Y - 6, 40, HOLY.gold, 0.7, 'ground', 0.5);
      for (const tg of c.targets) {
        if (tg === target ? tg.alive : inZone(tg, X, Y, 22)) { const r = roll(tg === target ? dmg : dmg * 0.45); tg.hit(fx, r.dmg, r.crit, X, Y - 20, tg === target ? 1 : 4); }
      }
    }
    if (impacted) {
      const k = (t - TEL - FALL) / (HOLD + OUT);
      crack.clear();
      for (const cr of cracks) {
        const l = Math.round(cr.l * Math.min(1, k * 6));
        for (let j = 2; j < l; j++) crack.rect(Math.round(X + Math.cos(cr.a) * j), Math.round(Y + Math.sin(cr.a) * j * 0.5), 1, 1).fill({ color: ramp([HOLY.white, HOLY.gold, HOLY.ember], k), alpha: 1 - k });
      }
      hamW.alpha = Math.max(0, 0.6 - k * 6);
      if (t > TEL + FALL + HOLD) { // dissolve upward into motes
        const o = (t - TEL - FALL - HOLD) / OUT; ham.alpha = 1 - o; hamW.visible = true; hamW.alpha = 0.5 * (1 - o); ham.y = hamW.y = Math.round(Y + 4 - o * 6);
        for (let i = 0; i < 2; i++) fx.emit({ x: X + (Math.random() - 0.5) * 16, y: Y - Math.random() * 22, vy: -25 - Math.random() * 20, life: 0.5, size: 1 });
      }
    }
  }, () => { rune.destroy(); beam.destroy(); crack.destroy(); ham.destroy(); hamW.destroy(); });
}

// ---------- behaviour: burning ground zone ----------
function holyGround(c: Ctx, X: number, Y: number, R: number, dur: number, tickEvery: number, dmg: number) {
  const { fx } = c; X = Math.round(X); Y = Math.round(Y);
  const g = new Graphics(); g.blendMode = 'add'; fx.ground.addChild(g);
  const light = fx.glow(X, Y, R * 1.3, HOLY.amber, 0, 'ground'); light.height = R * 1.3;
  let acc = 0; let rot = 0;
  fx.ring(X, Y, 4, R, 0.3, HOLY.pale, 3);
  fx.after(dur, (t, dt) => {
    const fade = t < 0.08 ? t / 0.08 : t > 0.88 ? (1 - t) / 0.12 : 1; rot += dt * 0.9;
    light.alpha = 0.55 * fade;
    g.clear();
    g.ellipse(X, Y, R, Math.round(R * 0.5)).fill({ color: HOLY.amber, alpha: 0.2 * fade });
    g.ellipse(X, Y, R - 6, Math.round((R - 6) * 0.5)).fill({ color: HOLY.gold, alpha: 0.08 * fade });
    g.ellipse(X, Y, R, Math.round(R * 0.5)).stroke({ color: HOLY.gold, width: 1, alpha: 0.85 * fade });
    // rotating glyph ring
    for (let i = 0; i < 24; i++) {
      if (i % 3 === 2) continue;
      const a = rot + (i / 24) * Math.PI * 2, rr = R - 4;
      g.rect(Math.round(X + Math.cos(a) * rr), Math.round(Y + Math.sin(a) * rr * 0.5), 2, 1).fill({ color: HOLY.pale, alpha: 0.9 * fade });
    }
    for (let i = 0; i < 4; i++) { // inner cross of light
      const a = -rot * 0.6 + (i / 4) * Math.PI * 2;
      for (let j = 4; j < R - 10; j += 2) g.rect(Math.round(X + Math.cos(a) * j), Math.round(Y + Math.sin(a) * j * 0.5), 1, 1).fill({ color: HOLY.gold, alpha: 0.6 * fade });
    }
    // flames: tongues rising from random points, hotter near the rim
    const n = Math.random() < 0.5 ? Math.round(3 * fade) : Math.round(2 * fade);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, rr = R * Math.sqrt(0.15 + Math.random() * 0.85) * 0.95;
      const px = X + Math.cos(a) * rr, py = Y + Math.sin(a) * rr * 0.5;
      fx.emit({ x: px, y: py, vy: -12 - Math.random() * 14, vx: (Math.random() - 0.5) * 4, life: 0.5 + Math.random() * 0.3, size: 3, size1: 1, h: 1, drag: 1.5,
        ramp: [HOLY.pale, HOLY.gold, HOLY.amber, HOLY.ember, HOLY.dark], alpha: 0.85, layer: py < Y ? 'ground' : 'top' });
    }
    if (Math.random() < 0.25 * fade) fx.emit({ x: X + (Math.random() - 0.5) * R * 2, y: Y + (Math.random() - 0.5) * R, vy: -35, vx: (Math.random() - 0.5) * 10, life: 1.1, size: 1, grav: -10 });
    acc += dt;
    if (acc >= tickEvery) {
      acc -= tickEvery;
      for (const tg of c.targets) if (inZone(tg, X, Y, R)) {
        const r = roll(dmg); tg.hit(fx, r.dmg, r.crit, X, Y, 0.5);
        for (let i = 0; i < 5; i++) fx.emit({ x: tg.x + (Math.random() - 0.5) * 8, y: tg.y - Math.random() * 6, vy: -45, life: 0.4, size: 2, size1: 1 });
      }
    }
  }, () => { g.destroy(); light.destroy(); });
}

// ---------- behaviour: weapons whirling around the caster ----------
function storm(c: Ctx, count: number, dur: number, R: number, tickEvery: number, dmg: number) {
  const { fx } = c;
  const hams = Array.from({ length: count }, () => { const s = new Sprite(tex(MINI_HAMMER, 'mini')); s.anchor.set(0.5, 0.3); c.actors.addChild(s); return s; });
  const arcs = new Graphics(); arcs.blendMode = 'add'; fx.top.addChild(arcs);
  const floor = new Graphics(); floor.blendMode = 'add'; fx.ground.addChild(floor);
  let ang = 0, acc = 0;
  fx.ring(c.caster.x, c.caster.y, 4, R + 4, 0.3, HOLY.pale, 2); fx.kick(2, 0);
  fx.after(dur, (t, dt) => {
    const X = c.caster.x, Y = c.caster.y; const grow = Math.min(1, t / 0.18), shrink = t > 0.85 ? (1 - t) / 0.15 : 1;
    const r = R * grow * (0.6 + 0.4 * shrink); ang += dt * 11;
    hams.forEach((s, i) => {
      const a = ang + (i / count) * Math.PI * 2, hx = X + Math.cos(a) * r, hy = Y - 12 + Math.sin(a) * r * 0.5;
      s.position.set(Math.round(hx), Math.round(hy)); s.rotation = Math.round((ang * 2.2 + i) / (Math.PI / 4)) * (Math.PI / 4); // 8-way spin = crisp pixels
      s.zIndex = Y + Math.sin(a) * r * 0.5; s.alpha = shrink;
      fx.emit({ x: hx, y: hy - 3, vx: -Math.sin(a) * 30, vy: Math.cos(a) * 15, life: 0.25, size: 2, size1: 1 });
    });
    arcs.clear(); floor.clear();
    for (let k = 0; k < 3; k++) { // wind arcs at three heights
      const rr = r * (0.75 + k * 0.15), base = ang * (1.3 - k * 0.15) + k * 2, hgt = Y - 4 - k * 9;
      for (let j = 0; j < 14; j++) {
        const a = base + j * 0.11; const alpha = (1 - j / 14) * 0.9 * shrink;
        arcs.rect(Math.round(X + Math.cos(a) * rr), Math.round(hgt + Math.sin(a) * rr * 0.45), 2, 1).fill({ color: j < 3 ? HOLY.white : HOLY.gold, alpha });
      }
    }
    floor.ellipse(X, Y, Math.round(r + 2), Math.round((r + 2) * 0.5)).stroke({ color: HOLY.gold, width: 1, alpha: 0.7 * shrink }).fill({ color: HOLY.amber, alpha: 0.08 * shrink });
    if (Math.random() < 0.8) { const a = Math.random() * Math.PI * 2; fx.emit({ x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r * 0.5, vx: Math.cos(a) * 40, vy: Math.sin(a) * 20 - 10, life: 0.4, add: false, ramp: [0x9a8a78, 0x5a4e44], size: 2, size1: 1, layer: 'ground' }); }
    acc += dt;
    if (acc >= tickEvery) {
      acc -= tickEvery;
      let any = false;
      for (const tg of c.targets) if (inZone(tg, X, Y, r + 6)) { const ro = roll(dmg); tg.hit(fx, ro.dmg, ro.crit, X, Y, 3); fx.burst(tg.x, tg.cy, 8, 90, { size: 1 }); any = true; }
      if (any) fx.kick(1.5, 25);
    }
  }, () => { hams.forEach(s => s.destroy()); arcs.destroy(); floor.destroy(); });
}

// ---------- Templar kit (our names; WoW is inspiration only) ----------
const proj: Array<(dt: number) => boolean> = [];
export function stepSpells(dt: number) { for (let i = proj.length - 1; i >= 0; i--) if (!proj[i](dt)) proj.splice(i, 1); }
let shieldAway = false;

export const TEMPLAR_SPELLS: SpellDef[] = [
  {
    id: 'aegis_throw', name: 'Aegis Throw', icon: SHIELD, cooldown: 4, anim: 'melee', delay: 0.2,
    canCast: () => !shieldAway,
    fire: c => { shieldAway = true; const set = c.setShield; proj.push(projectile({ ...c, setShield: b => { shieldAway = !b; set(b); } }, { rows: SHIELD, key: 'shield', speed: 240, hits: 4, bounceRange: 85, dmg: 46, returns: true })); },
  },
  {
    id: 'verdict', name: 'Verdict', icon: HAMMER, cooldown: 6, anim: 'cast', delay: 0.15,
    canCast: c => !!nearest(c, c.caster.x, c.caster.y, 140, undefined, c.caster.facing),
    fire: c => { const t = nearest(c, c.caster.x, c.caster.y, 140, undefined, c.caster.facing); if (t) skyStrike(c, t, 160); },
  },
  {
    id: 'hallowed_ground', name: 'Hallowed Ground', icon: ['..g..', '.gGg.', 'gGwGg', '.gGg.', 'oooooo'], cooldown: 10, anim: 'cast', delay: 0.2,
    fire: c => holyGround(c, c.caster.x, c.caster.y, 40, 6, 0.5, 16),
  },
  {
    id: 'hammerstorm', name: 'Hammerstorm', icon: MINI_HAMMER, cooldown: 8, anim: 'melee', delay: 0.1,
    fire: c => storm(c, 5, 1.6, 44, 0.25, 30),
  },
];
