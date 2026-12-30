import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { digitTex, glowTex } from '../art/pixel';

/** Pixel FX kit. Everything lives in world pixels and is rendered at native resolution, then scaled up,
 *  so particles, rings and rotated sprites stay true pixels. All updates run on the fixed 60 Hz step. */

/** An element's look: a hot-to-cold colour ramp plus how its loose particles move. */
export interface Theme { id: string; name: string; white: number; pale: number; gold: number; amber: number; ember: number; dark: number; motion: 'rise' | 'drift' | 'sparkle' | 'bubble' | 'drip'; }
const T = (id: string, name: string, c: number[], motion: Theme['motion']): Theme => ({ id, name, white: c[0], pale: c[1], gold: c[2], amber: c[3], ember: c[4], dark: c[5], motion });
export const THEMES: Record<string, Theme> = {
  holy: T('holy', 'Holy', [0xfffbe8, 0xfff0b0, 0xffcf5a, 0xf09a2a, 0xc0501c, 0x6a2410], 'rise'),
  fire: T('fire', 'Fire', [0xfff6c8, 0xffd060, 0xff8a20, 0xe0401a, 0x8a1c10, 0x3a0c08], 'rise'),
  frost: T('frost', 'Frost', [0xffffff, 0xd8f4ff, 0x8ad8ff, 0x4a9ee8, 0x2a5aa8, 0x14285a], 'drift'),
  arcane: T('arcane', 'Arcane', [0xfff0ff, 0xf0b0ff, 0xc070ff, 0x8040e0, 0x4a20a0, 0x200c50], 'sparkle'),
  storm: T('storm', 'Storm', [0xffffff, 0xe8f8ff, 0xa0e0ff, 0x60a0ff, 0x3050c0, 0x101848], 'sparkle'),
  shadow: T('shadow', 'Shadow', [0xf0dcff, 0xb080e0, 0x7a44b8, 0x4a2280, 0x26104a, 0x0c0418], 'rise'),
  nature: T('nature', 'Nature', [0xf4ffd0, 0xc8f070, 0x80d040, 0x40a030, 0x206020, 0x0c2810], 'bubble'),
  blood: T('blood', 'Blood', [0xffe0e0, 0xff7070, 0xe02030, 0xa01020, 0x600810, 0x200004], 'drip'),
};
export const HOLY = THEMES.holy;
export const rampOf = (t: Theme) => [t.white, t.pale, t.gold, t.amber, t.ember, t.dark];
const RAMP_HOLY = rampOf(HOLY);

const lerpC = (a: number, b: number, t: number) => {
  const r = (a >> 16) + (((b >> 16) - (a >> 16)) * t), g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t), bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (r << 16) | (g << 8) | bl;
};
export function ramp(cols: number[], t: number) {
  const f = Math.min(0.9999, Math.max(0, t)) * (cols.length - 1), i = Math.floor(f); return lerpC(cols[i], cols[i + 1], f - i);
}

interface P {
  s: Sprite; x: number; y: number; vx: number; vy: number; life: number; max: number;
  drag: number; grav: number; size0: number; size1: number; ramp: number[]; w: number; h: number; alpha: number;
}
export interface Emit {
  x: number; y: number; vx?: number; vy?: number; life?: number; drag?: number; grav?: number;
  size?: number; size1?: number; ramp?: number[]; add?: boolean; w?: number; h?: number; alpha?: number; layer?: 'ground' | 'top';
}

interface Timed { life: number; max: number; tick: (t: number, dt: number) => void; done?: () => void; }

export class Fx {
  ground = new Container(); // under actors
  top = new Container();    // over actors
  private parts: P[] = [];
  private pool: Sprite[] = [];
  private timed: Timed[] = [];
  shake = 0; shakeX = 0; shakeY = 0;
  hitstop = 0;
  flash = 0; // full-screen holy flash amount (read by the scene)

  emit(o: Emit) {
    const s = this.pool.pop() ?? new Sprite(Texture.WHITE);
    s.blendMode = o.add === false ? 'normal' : 'add';
    (o.layer === 'ground' ? this.ground : this.top).addChild(s);
    const life = o.life ?? 0.5;
    this.parts.push({ s, x: o.x, y: o.y, vx: o.vx ?? 0, vy: o.vy ?? 0, life, max: life, drag: o.drag ?? 0, grav: o.grav ?? 0,
      size0: o.size ?? 1, size1: o.size1 ?? o.size ?? 1, ramp: o.ramp ?? RAMP_HOLY, w: o.w ?? 1, h: o.h ?? 1, alpha: o.alpha ?? 1 });
  }

  burst(x: number, y: number, n: number, speed: number, o: Partial<Emit> = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      this.emit({ life: 0.25 + Math.random() * 0.3, drag: 3, ...o, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 + (o.vy ?? 0) });
    }
  }

  /** Banded pixel light. Returns the sprite so callers can move it. */
  glow(x: number, y: number, radius: number, color: number, alpha = 1, layer: 'ground' | 'top' = 'top', life = 0) {
    const s = new Sprite(glowTex()); s.anchor.set(0.5); s.blendMode = 'add'; s.tint = color; s.alpha = alpha;
    s.width = s.height = radius * 2; s.position.set(Math.round(x), Math.round(y));
    (layer === 'ground' ? this.ground : this.top).addChild(s);
    if (life > 0) this.after(life, t => (s.alpha = alpha * (1 - t)), () => s.destroy());
    return s;
  }

  /** Expanding pixel ring on the ground plane (y squashed). */
  ring(x: number, y: number, r0: number, r1: number, life: number, color = HOLY.pale, width = 2, layer: 'ground' | 'top' = 'ground', th: Theme = HOLY) {
    const g = new Graphics(); g.blendMode = 'add'; (layer === 'ground' ? this.ground : this.top).addChild(g);
    this.after(life, t => {
      const e = 1 - (1 - t) * (1 - t), r = r0 + (r1 - r0) * e;
      g.clear().ellipse(Math.round(x), Math.round(y), Math.round(r), Math.round(r * 0.5)).stroke({ color: ramp([th.white, color, th.amber], t), width: Math.max(1, Math.round(width * (1 - t))), alpha: 1 - t * 0.6 });
    }, () => g.destroy());
  }

  /** Run a tick function every step for `life` seconds (t goes 0..1). */
  after(life: number, tick: (t: number, dt: number) => void, done?: () => void) { this.timed.push({ life, max: life, tick, done }); }

  /** Jagged pixel bolt between two points (lightning, tethers). Lasts `life` seconds, flickering. */
  bolt(x0: number, y0: number, x1: number, y1: number, life: number, th: Theme, jag = 4) {
    const g = new Graphics(); g.blendMode = 'add'; this.top.addChild(g);
    const pts = (): [number, number][] => {
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)), out: [number, number][] = [];
      for (let i = 0; i <= n; i++) { const k = i / n, j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * 2 * jag; out.push([x0 + (x1 - x0) * k - ((y1 - y0) / (Math.hypot(x1 - x0, y1 - y0) || 1)) * j, y0 + (y1 - y0) * k + ((x1 - x0) / (Math.hypot(x1 - x0, y1 - y0) || 1)) * j]); }
      return out;
    };
    let p = pts(), f = 0;
    this.after(life, t => {
      if (++f % 3 === 0) p = pts();
      g.clear();
      for (let i = 0; i < p.length - 1; i++) {
        line(g, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], ramp([th.white, th.pale, th.gold], t), 1 - t * 0.5, 2);
        line(g, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], th.white, 1, 1);
      }
    }, () => g.destroy());
  }

  /** Player settings (Settings panel). */
  opts = { numbers: true, shake: true };
  number(x: number, y: number, value: number, color: number, big = false) {
    if (!this.opts.numbers && !big) return;
    const c = new Container(); const str = `${value}${big ? '!' : ''}`; let cx = 0;
    for (const ch of str) { const s = new Sprite(digitTex(ch)); s.tint = color; s.x = cx; cx += s.width - 1; c.addChild(s); }
    c.pivot.set(Math.round(cx / 2), 7); const sc = big ? 2 : 1; this.top.addChild(c);
    const vx = (Math.random() - 0.5) * 16; let px = x, py = y;
    this.after(big ? 0.9 : 0.7, (t, dt) => {
      px += vx * dt; py -= (t < 0.2 ? 60 : 14) * dt;
      const pop = t < 0.12 ? 1 + (1 - t / 0.12) * 0.8 : 1;
      c.scale.set(Math.round(sc * pop * 2) / 2); c.position.set(Math.round(px), Math.round(py)); c.alpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    }, () => c.destroy({ children: true }));
  }

  kick(shake: number, hitstopMs = 0, flash = 0) {
    if (!this.opts.shake) shake = 0;
    this.shake = Math.max(this.shake, shake); this.hitstop = Math.max(this.hitstop, hitstopMs / 1000); this.flash = Math.max(this.flash, flash);
  }

  /** Advance one fixed step. Returns false while frozen by hit-stop. */
  step(dt: number): boolean {
    this.shake *= 0.86; if (this.shake < 0.3) this.shake = 0;
    this.shakeX = Math.round((Math.random() * 2 - 1) * this.shake); this.shakeY = Math.round((Math.random() * 2 - 1) * this.shake);
    this.flash *= 0.8;
    if (this.hitstop > 0) { this.hitstop -= dt; return false; }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.life -= dt;
      if (p.life <= 0) { p.s.removeFromParent(); this.pool.push(p.s); this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const t = 1 - p.life / p.max, sz = Math.max(1, Math.round(p.size0 + (p.size1 - p.size0) * t));
      p.s.tint = ramp(p.ramp, t); p.s.width = sz * p.w; p.s.height = sz * p.h; p.s.alpha = p.alpha * (t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1);
      p.s.position.set(Math.round(p.x - (sz * p.w) / 2), Math.round(p.y - (sz * p.h) / 2));
    }
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const e = this.timed[i]; e.life -= dt; e.tick(Math.min(1, 1 - e.life / e.max), dt);
      if (e.life <= 0) { this.timed.splice(i, 1); e.done?.(); }
    }
    return true;
  }
}

/** Bresenham pixel line into a Graphics (w = square size). */
export function line(g: Graphics, x0: number, y0: number, x1: number, y1: number, color: number, alpha = 1, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy;
  for (let n = 0; n < 400; n++) {
    g.rect(x0 - (w >> 1), y0 - (w >> 1), w, w).fill({ color, alpha });
    if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
