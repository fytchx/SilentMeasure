import { AnimatedSprite, Assets, Container, Sprite, Texture } from 'pixi.js';

/** Town NPCs and critters (data in map.json `npcs`). Each loops a 4-frame strip: sprites/npc/<k>_0..3.png,
 *  or sprites/<k>_i.png when k starts with "props/". Wanderers stroll inside a radius of home and flip to face their heading;
 *  `idle` swaps to another strip while standing (the cat sits). Talkable NPCs carry an overhead marker (ui/ov_<ov>.png). */
export interface NpcDef { id: string; name?: string; title?: string; k: string; idle?: string; x: number; y: number; fps?: number; mode?: 'idle' | 'wander'; r?: number; speed?: number;
  ov?: string; lines?: string[]; action?: string; talk?: boolean }
export interface Npc { def: NpcDef; s: AnimatedSprite; walk: Texture[]; rest?: Texture[]; hx: number; hy: number; tx: number; ty: number; wait: number; ov?: Sprite }
const path = (k: string, i: number) => (k.startsWith('props/') ? `sprites/${k}_${i}.png` : `sprites/npc/${k}_${i}.png`);
async function strip(k: string) { const fr = await Promise.all([0, 1, 2, 3].map(i => Assets.load<Texture>(path(k, i)))); fr.forEach(t => (t.source.scaleMode = 'nearest')); return fr; }
export class Npcs {
  list: Npc[] = [];
  static async load(defs: NpcDef[], actors: Container, overlay: Container) {
    const n = new Npcs();
    for (const d of defs) {
      const walk = await strip(d.k), rest = d.idle ? await strip(d.idle) : undefined;
      const s = new AnimatedSprite(rest ?? walk); s.anchor.set(0.5, 1); s.position.set(d.x, d.y); s.animationSpeed = (d.fps ?? 5) / 60; s.gotoAndPlay(Math.floor(Math.random() * 4));
      actors.addChild(s); let ov: Sprite | undefined;
      if (d.ov && d.talk !== false) { const t = await Assets.load<Texture>(`ui/ov_${d.ov}.png`); t.source.scaleMode = 'nearest'; ov = new Sprite(t); ov.anchor.set(0.5, 1); overlay.addChild(ov); }
      n.list.push({ def: d, s, walk, rest, hx: d.x, hy: d.y, tx: d.x, ty: d.y, wait: Math.random() * 3, ov });
    }
    return n;
  }
  /** Moves wanderers, bobs markers, and returns the nearest talkable NPC within reach of the hero. */
  step(dt: number, t: number, hx: number, hy: number, blocked: (x: number, y: number) => boolean, reach = 30) {
    let best: Npc | undefined, bd = reach;
    for (const n of this.list) {
      const d = n.def, s = n.s;
      if (d.mode === 'wander') {
        const dx = n.tx - s.x, dy = n.ty - s.y, dist = Math.hypot(dx, dy);
        if (dist < 2) {
          if (n.rest && s.textures !== n.rest) { s.textures = n.rest; s.play(); }
          if ((n.wait -= dt) <= 0) { const r = (d.r ?? 4) * 16, a = Math.random() * Math.PI * 2; n.tx = n.hx + Math.cos(a) * r * Math.random(); n.ty = n.hy + Math.sin(a) * r * Math.random(); n.wait = 2 + Math.random() * 5; }
        } else {
          if (n.rest && s.textures !== n.walk) { s.textures = n.walk; s.play(); }
          const v = (d.speed ?? 14) * dt, nx = s.x + (dx / dist) * v, ny = s.y + (dy / dist) * v;
          if (blocked(nx, ny) || Math.hypot(nx - hx, ny - hy) < 10) { n.tx = s.x; n.ty = s.y; } else { s.x = nx; s.y = ny; if (Math.abs(dx) > 0.5) s.scale.x = Math.sign(dx); }
        }
      }
      s.zIndex = s.y;
      if (n.ov) { n.ov.position.set(Math.round(s.x), Math.round(s.y - s.height - 4 + Math.sin(t * 2.4 + s.x) * 1.5)); }
      if (d.talk !== false && d.lines) { const dd = Math.hypot(s.x - hx, (s.y - hy) * 1.3); if (dd < bd) { bd = dd; best = n; } }
      else if (d.talk === false || !d.lines) { /* critter */ }
    }
    return best;
  }
}
