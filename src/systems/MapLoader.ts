// Universal Map Loader (T-03, DEC-022): one loader for every map in /data/maps.
import { Container, Graphics } from 'pixi.js';
import { loadData } from '../engine/AssetLoader';
import { CollisionWorld } from '../engine/Collision';
import type { CollisionClass, MapDef, PropDef } from '../types/schemas';

export interface LoadedMap {
  def: MapDef;
  widthPx: number;
  heightPx: number;
  ground: Container;
  props: Container[];
  collision: CollisionWorld;
  spawn: { x: number; y: number };
}

// Graybox ground colors per L1 terrain name (placeholder until T-13/T-14 art).
const TERRAIN_COLORS: Record<string, number> = {
  stone_plaza: 0x3a3d47, cobble: 0x2e313a, ash_soil: 0x35302c, stone_path: 0x45444a,
  deep_water: 0x10263a, cliff: 0x1a1712, ruin_wall: 0x17181d, mist: 0x56607a,
};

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
  for (const e of L.L3_Entities_And_Props) {
    if (e.type === 'player_spawn') { spawn = { x: e.x, y: e.y }; continue; }
    const p = registry.get(e.propId);
    if (!p) throw new Error(`${def.id}: unknown propId "${e.propId}"`);
    props.push(buildProp(p, e.x, e.y));
    const c = p.collider;
    if (c?.type === 'aabb' && c.w && c.h) {
      const cy = e.y + (c.offsetY ?? 0);
      collision.add({ kind: 'aabb', x: e.x - c.w / 2, y: cy - c.h / 2, w: c.w, h: c.h });
    } else if (c?.type === 'circle' && c.r) {
      collision.add({ kind: 'circle', x: e.x, y: e.y + (c.offsetY ?? 0), r: c.r });
    }
  }

  return { def, widthPx: def.width * T, heightPx: def.height * T, ground, props, collision, spawn };
}

function buildProp(p: PropDef, x: number, y: number): Container {
  const box = p.graybox ?? { w: 24, h: 24, color: '#FF00FF' };
  const c = new Container({ label: p.id }) as Container & { ySortOffset?: number };
  const g = new Graphics();
  const color = parseInt(box.color.replace('#', ''), 16);
  g.ellipse(0, 0, box.w / 2, Math.max(3, box.w / 6)).fill({ color: 0x000000, alpha: 0.35 }); // contact shadow
  g.rect(-box.w / 2, -box.h, box.w, box.h).fill(color);
  g.rect(-box.w / 2, -box.h, box.w, box.h).stroke({ width: 1, color: lighten(color, 40), alignment: 1 });
  c.addChild(g);
  c.position.set(x, y); // feet at (x, y)
  c.ySortOffset = p.ySortOffset;
  return c;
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
