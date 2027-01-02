// Universal Map Loader (T-03, DEC-022): one loader for every map in /data/maps.
import { Container, Graphics } from 'pixi.js';
import { loadData } from '../engine/AssetLoader';
import { CollisionWorld, type StaticCollider } from '../engine/Collision';
import type { CollisionClass, MapDef, PropDef } from '../types/schemas';

export interface LoadedMap {
  def: MapDef;
  widthPx: number;
  heightPx: number;
  ground: Container;
  props: Container[];
  /** Flat props (stairs, floor plates) drawn under the Y-sorted world. */
  flats: Container[];
  placed: PlacedProp[];
  collision: CollisionWorld;
  spawn: { x: number; y: number };
}

// Graybox ground colors per L1 terrain name (placeholder until T-13/T-14 art).
const TERRAIN_COLORS: Record<string, number> = {
  stone_plaza: 0x3a3d47, cobble: 0x2e313a, ash_soil: 0x35302c, stone_path: 0x45444a,
  deep_water: 0x10263a, cliff: 0x1a1712, ruin_wall: 0x17181d, mist: 0x56607a,
};

export interface PlacedProp {
  def: PropDef;
  x: number;
  y: number;
  view: Container;
  collider: StaticCollider | null;
  dormantUntil?: string;
}

let registryCache: Map<string, PropDef> | null = null;

async function propRegistry(): Promise<Map<string, PropDef>> {
  if (!registryCache) {
    const list = await loadData<PropDef[]>('props/props_registry.json');
    registryCache = new Map(list.map((p) => [p.id, p]));
  }
  return registryCache;
}

export async function loadMap(id: string): Promise<LoadedMap> {
  const [def, registry] = await Promise.all([loadData<MapDef>(`maps/${id}.json`), propRegistry()]);
  validate(def);
  const T = def.tileSize;
  const L = def.layers;

  // L0 collision
  const classOf = (ch: string): CollisionClass => L.L0_Collision_IntGrid.legend[ch] ?? 'solid';
  const solid = L.L0_Collision_IntGrid.rows.map((row) => [...row].map((ch) => classOf(ch) !== 'walkable'));
  const collision = new CollisionWorld(solid, T);

  // L1 ground (graybox fills, one Graphics)
  const ground = new Container({ label: `ground:${def.id}` });
  const g = new Graphics();
  L.L1_Ground_AutoTiles.rows.forEach((row, ty) => {
    [...row].forEach((ch, tx) => {
      const terrain = L.L1_Ground_AutoTiles.legend[ch];
      const base = TERRAIN_COLORS[terrain] ?? 0xff00ff;
      const shade = (tx + ty) % 2 === 0 ? base : lighten(base, 6);
      g.rect(tx * T, ty * T, T, T).fill(shade);
    });
  });
  // Edge lip where walkable meets non-walkable, so boundaries read as edges
  solid.forEach((row, ty) => row.forEach((s, tx) => {
    if (s && ty > 0 && !solid[ty - 1][tx]) g.rect(tx * T, ty * T, T, 3).fill(0x0b0c10);
  }));
  ground.addChild(g);

  // L3 entities
  let spawn = { x: (def.width * T) / 2, y: (def.height * T) / 2 };
  const props: Container[] = [];
  const flats: Container[] = [];
  const placed: PlacedProp[] = [];
  for (const e of L.L3_Entities_And_Props) {
    if (e.type === 'player_spawn') { spawn = { x: e.x, y: e.y }; continue; }
    const p = registry.get(e.propId);
    if (!p) throw new Error(`${def.id}: unknown propId "${e.propId}"`);
    const view = buildProp(p, e.x, e.y);
    (p.graybox?.flat ? flats : props).push(view);
    const c = p.collider;
    let collider: StaticCollider | null = null;
    if (c?.type === 'aabb' && c.w && c.h) {
      const cy = e.y + (c.offsetY ?? 0);
      collider = { kind: 'aabb', x: e.x - c.w / 2, y: cy - c.h / 2, w: c.w, h: c.h };
    } else if (c?.type === 'circle' && c.r) {
      collider = { kind: 'circle', x: e.x, y: e.y + (c.offsetY ?? 0), r: c.r };
    }
    if (collider) collision.add(collider);
    placed.push({ def: p, x: e.x, y: e.y, view, collider, dormantUntil: e.dormantUntil });
  }

  return { def, widthPx: def.width * T, heightPx: def.height * T, ground, props, flats, placed, collision, spawn };
}

function buildProp(p: PropDef, x: number, y: number): Container {
  const box = p.graybox ?? { w: 24, h: 24, color: '#FF00FF' };
  const c = new Container({ label: p.id }) as Container & { ySortOffset?: number };
  const g = new Graphics();
  drawBox(g, box.w, box.h, parseInt(box.color.replace('#', ''), 16), !box.flat);
  c.addChild(g);
  c.position.set(x, y); // feet at (x, y)
  c.ySortOffset = p.ySortOffset;
  return c;
}

/** Graybox block with feet at (0, 0). */
export function drawBox(g: Graphics, w: number, h: number, color: number, shadow = true): void {
  g.clear();
  if (shadow) g.ellipse(0, 0, w / 2, Math.max(3, w / 6)).fill({ color: 0x000000, alpha: 0.35 });
  g.rect(-w / 2, -h, w, h).fill(color);
  g.rect(-w / 2, -h, w, h).stroke({ width: 1, color: lighten(color, 40), alignment: 1 });
}

function validate(d: MapDef): void {
  const L = d.layers;
  const bad = (m: string) => { throw new Error(`${d.id}: ${m}`); };
  if (d.tileSize !== 32) bad('tileSize must be 32 (DEC-012)');
  for (const [name, layer] of [['L0', L?.L0_Collision_IntGrid], ['L1', L?.L1_Ground_AutoTiles]] as const) {
    if (!layer || layer.rows.length !== d.height) bad(`${name} needs ${d.height} rows`);
    if (layer.rows.some((r) => r.length !== d.width)) bad(`${name} rows must be ${d.width} wide`);
  }
  if (!Array.isArray(L.L3_Entities_And_Props)) bad('L3 missing');
}

function lighten(c: number, n: number): number {
  const r = Math.min(255, ((c >> 16) & 255) + n);
  const g = Math.min(255, ((c >> 8) & 255) + n);
  const b = Math.min(255, (c & 255) + n);
  return (r << 16) | (g << 8) | b;
}
