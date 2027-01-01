import { Assets, Rectangle, Texture } from 'pixi.js';
import { tex, whiteTex } from '../art/pixel';

/** Asset slots. Every game object names a sprite key. If public/sprites/<key>.png exists it is used
 *  (a horizontal strip of `frames` equal cells); otherwise the hand-placed pixel stand-in is drawn.
 *  Dropping real art in needs no code change. */
export interface Art { frames: Texture[]; white: Texture[]; }
const store = new Map<string, Art>();

function silhouette(t: Texture): Texture {
  const src = t.source.resource as CanvasImageSource; const f = t.frame;
  const c = document.createElement('canvas'); c.width = f.width; c.height = f.height; const x = c.getContext('2d')!;
  x.drawImage(src, f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, f.width, f.height);
  const w = Texture.from(c); w.source.scaleMode = 'nearest'; return w;
}

export async function loadArt(slots: { key: string; frames?: number; fallback: string[] }[]) {
  await Promise.all(slots.map(async s => {
    let real: Texture | undefined;
    try { const t = await Assets.load<Texture>(`sprites/${s.key}.png`); if (t?.width) real = t; } catch { /* no art yet */ }
    if (real) {
      real.source.scaleMode = 'nearest'; const n = s.frames ?? 1, w = Math.floor(real.width / n);
      const frames = Array.from({ length: n }, (_, i) => new Texture({ source: real!.source, frame: new Rectangle(i * w, 0, w, real!.height) }));
      store.set(s.key, { frames, white: frames.map(silhouette) });
    } else store.set(s.key, { frames: [tex(s.fallback, s.key)], white: [whiteTex(s.fallback, s.key)] });
  }));
}
export const art = (key: string) => store.get(key)!;

/** Animated actors from the packed atlas (tools/cut_v1.py): every run enemy and boss in one or two textures,
 *  so the whole horde draws in a handful of batches. Each anim keeps its frames, white flash silhouettes and feet anchors. */
export interface Anim { t: Texture[]; w: Texture[]; ax: number[] }
export type AnimSet = Record<string, Anim>;
const sets = new Map<string, AnimSet>();
export async function loadAtlas() {
  const meta = await (await fetch('sprites/enemies/atlas.json')).json() as { pages: number; frames: Record<string, Record<string, number[][]>> };
  const pages = await Promise.all(Array.from({ length: meta.pages }, (_, i) => Assets.load<Texture>(`sprites/enemies/atlas_${i}.png`)));
  pages.forEach(p => (p.source.scaleMode = 'nearest'));
  for (const [id, anims] of Object.entries(meta.frames)) {
    const set: AnimSet = {};
    for (const [name, frs] of Object.entries(anims)) {
      const t = frs.map(([x, y, w, h, pg]) => new Texture({ source: pages[pg].source, frame: new Rectangle(x, y, w, h) }));
      set[name] = { t, w: t.map(silhouette), ax: frs.map(f => f[5] / f[2]) };
    }
    sets.set(id, set);
  }
}
export const animSet = (id: string) => sets.get(id);
