import { AnimatedSprite, Assets, Container, Sprite, Texture } from 'pixi.js';
import type { Fx } from '../fx/fx';
import type { Lighting } from '../fx/lighting';

/** A baked map: ground chunks (public/maps/<id>/g_x_y.png), props as y-sorted sprites, collision rows, regions, objectives.
 *  Built offline by tools/build_vigil.py; any prop key maps to public/sprites/props/<key>.png, so new art drops in. */
export interface MapProp { k: string; x: number; y: number; f?: number; id?: string; lit?: boolean; /** ground-level (drawn under actors) */ g?: number }
export interface MapObjective { id: string; name: string; region: string; at: string[]; icon: string; pct: number }
export interface GameMap {
  name: string; w: number; h: number; tile: number; chunk: number; spawn: { x: number; y: number };
  regions: Record<string, { name: string; c: [number, number] }>; objectives: MapObjective[]; props: MapProp[]; solid: string[];
  /** looping props: frames at sprites/props/<k>_0..n-1.png */ anims?: Record<string, { n: number; fps: number }>;
  ambient?: string; npcs?: import('./npcs').NpcDef[];
}
export interface LoadedMap { def: GameMap; ground: Container; props: Sprite[]; flames: { x: number; y: number }[]; byId: Map<string, MapProp>;
  /** sprite of each prop that has an id (objective props) */ spriteById: Map<string, Sprite>;
  /** lit braziers: base position + their light (radius can grow) */ braziers: { x: number; y: number; light: import('../fx/lighting').Light; r0: number }[];
  solidAt(x: number, y: number): boolean; slowAt(x: number, y: number): boolean; roadAt(x: number, y: number): boolean; }

/** Every light-giving prop lights the world (candles, mushrooms, tents, statues). */
export const PROP_SCALE = 1.25;
const PROP_LIGHT: Record<string, { c: number; r: number; p: number; dy: number; f?: number }> = {
  candles: { c: 0xffb45a, r: 42, p: 1.2, dy: 10, f: 2 }, mushrooms: { c: 0x7ad8c8, r: 28, p: 0.8, dy: 6 }, tent: { c: 0xffa040, r: 60, p: 0.9, dy: 8, f: 1 },
  angel_statue: { c: 0x9ab0d8, r: 34, p: 0.6, dy: 30 }, knight_statue: { c: 0xffd890, r: 70, p: 0.8, dy: 30 }, banner: { c: 0xff9a4a, r: 30, p: 0.5, dy: 20, f: 1 },
  gibbet: { c: 0xff8a3a, r: 36, p: 0.8, dy: 30, f: 2 },
  // Emberhold: every lamp, window, forge and the Chronolith itself casts light
  lamp_anim: { c: 0xffc070, r: 76, p: 1.1, dy: 64, f: 1 }, wall_lantern: { c: 0xffb060, r: 56, p: 1, dy: 40, f: 1 }, campfire_anim: { c: 0xff9a40, r: 96, p: 1.4, dy: 12, f: 3 },
  forge: { c: 0xff8a30, r: 110, p: 1.2, dy: 50, f: 2 }, inn: { c: 0xffb868, r: 120, p: 1.0, dy: 60, f: 1 }, chapel: { c: 0xffc080, r: 110, p: 0.9, dy: 70, f: 1 },
  chronolith: { c: 0xffd27a, r: 190, p: 1.5, dy: 110, f: 1 }, portal_pad: { c: 0xffcf70, r: 64, p: 0.9, dy: 10, f: 1 }, fountain_anim: { c: 0x8ab8e8, r: 48, p: 0.6, dy: 30 }, dock_post: { c: 0x9ac8d8, r: 44, p: 0.5, dy: 20 }, reeds: { c: 0x8ad8c8, r: 26, p: 0.4, dy: 6 },
  vault: { c: 0xffb060, r: 60, p: 0.9, dy: 70, f: 1 }, market: { c: 0xffb060, r: 70, p: 0.9, dy: 80, f: 1 }, gate: { c: 0xffb060, r: 90, p: 1, dy: 70, f: 1 }, tower: { c: 0xffb060, r: 56, p: 0.9, dy: 70, f: 1 },
  fireflies: { c: 0xd8f080, r: 34, p: 0.7, dy: 12, f: 3 }, sand_wisp: { c: 0xffd27a, r: 30, p: 0.6, dy: 20, f: 2 }, anvil: { c: 0xffa040, r: 40, p: 0.8, dy: 16, f: 4 }, trainer_yard: { c: 0xffb060, r: 60, p: 0.6, dy: 60, f: 1 }, signpost: { c: 0xffb060, r: 40, p: 0.9, dy: 30, f: 2 }, celtic_cross: { c: 0x8ab0c8, r: 22, p: 0.4, dy: 20 },
};
export async function loadMap(id: string, actors: Container, light: Lighting): Promise<LoadedMap> {
  const def: GameMap = await (await fetch(`maps/${id}/map.json`)).json();
  const ground = new Container(); const n = Math.ceil((def.w * def.tile) / def.chunk);
  const jobs: Promise<void>[] = [];
  for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) jobs.push(Assets.load<Texture>(`maps/${id}/g_${cx}_${cy}.png`).then(t => {
    t.source.scaleMode = 'nearest'; const s = new Sprite(t); s.position.set(cx * def.chunk, cy * def.chunk); s.cullable = true; ground.addChild(s);
  }));
  const anims = def.anims ?? {};
  const keys = [...new Set(def.props.filter(p => p.k !== 'marker' && !anims[p.k]).map(p => p.k))];
  const tex = new Map<string, Texture>(); const atex = new Map<string, Texture[]>();
  jobs.push(...Object.entries(anims).map(async ([k, a]) => { const fr = await Promise.all(Array.from({ length: a.n }, (_, i) => Assets.load<Texture>(`sprites/props/${k}_${i}.png`))); fr.forEach(t => (t.source.scaleMode = 'nearest')); atex.set(k, fr); }));
  await Promise.all([...jobs, ...keys.map(async k => { try { const t = await Assets.load<Texture>(`sprites/props/${k}.png`); t.source.scaleMode = 'nearest'; tex.set(k, t); } catch { /* missing art: skipped */ } })]);
  const props: Sprite[] = []; const flames: { x: number; y: number }[] = []; const byId = new Map<string, MapProp>(); const spriteById = new Map<string, Sprite>(); const braziers: LoadedMap['braziers'] = [];
  for (const p of def.props) {
    if (p.id) byId.set(p.id, p);
    const fr = atex.get(p.k), t = tex.get(p.k); if (!t && !fr) continue;
    let s: Sprite;
    if (fr) { const a = new AnimatedSprite(fr); a.animationSpeed = anims[p.k].fps / 60; a.gotoAndPlay(Math.floor(Math.random() * fr.length)); s = a; } else s = new Sprite(t!);
    s.anchor.set(0.5, 1); s.position.set(p.x, p.y + 4); s.zIndex = p.g ? -1e6 + p.y : p.y; s.cullable = true; s.scale.set(p.f ? -PROP_SCALE : PROP_SCALE, PROP_SCALE);
    actors.addChild(s); props.push(s); if (p.id) spriteById.set(p.id, s);
    if (p.lit) { const l = light.add({ x: p.x, y: p.y - 14, color: 0xffa64a, radius: 80, power: 1.8, flicker: 1 }); flames.push({ x: p.x, y: p.y - 18 }); braziers.push({ x: p.x, y: p.y, light: l, r0: 80 }); }
    const L = PROP_LIGHT[p.k]; if (L && !(p.k === 'brazier' && !p.lit)) light.add({ x: p.x, y: p.y - L.dy, color: L.c, radius: L.r, power: L.p, flicker: L.f });
    if (p.k === 'waystone') light.add({ x: p.x, y: p.y - 30, color: 0x8a8460, radius: 44, power: 0.8 });
  }
  const T = def.tile, row = (y: number) => def.solid[Math.floor(y / T)];
  return { def, ground, props, flames, byId, spriteById, braziers,
    solidAt: (x, y) => (row(y)?.[Math.floor(x / T)] ?? '#') === '#',
    slowAt: (x, y) => row(y)?.[Math.floor(x / T)] === '~',
    roadAt: (x, y) => row(y)?.[Math.floor(x / T)] === '=' };
}

/** Brazier fire: a few rising embers per lit brazier near the camera. */
export function stepFlames(fx: Fx, flames: { x: number; y: number }[], cx: number, cy: number, vw: number, vh: number) {
  for (const f of flames) {
    if (f.x < cx - 20 || f.x > cx + vw + 20 || f.y < cy - 40 || f.y > cy + vh + 40) continue;
    if (Math.random() < 0.6) fx.emit({ x: f.x + (Math.random() - 0.5) * 7, y: f.y + 2, vx: (Math.random() - 0.5) * 6, vy: -18 - Math.random() * 16, life: 0.35 + Math.random() * 0.3,
      size: 2, size1: 1, ramp: [0xfff2c0, 0xffd060, 0xff9a3c, 0xd8501e, 0x7a2a14, 0x2a1410], drag: 1 });
  }
}
