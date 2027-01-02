// Content schemas (DEC-022). Minimal V1 shapes; later tickets extend them.

export type CollisionClass = 'walkable' | 'solid' | 'hazard' | 'boundary';

export interface GridLayer<T extends string> {
  legend: Record<string, T>;
  rows: string[];
}

export type MapEntity =
  | { type: 'player_spawn'; x: number; y: number }
  | { type: 'prop'; propId: string; x: number; y: number };

/** Simple 5-layer map format mirroring LDtk's layer names (DEC-022). x/y are foot positions in art px. */
export interface MapDef {
  schemaVersion: number;
  id: string;
  name: string;
  tileSize: number;
  width: number;
  height: number;
  layers: {
    L0_Collision_IntGrid: GridLayer<CollisionClass>;
    L1_Ground_AutoTiles: GridLayer<string>;
    L2_Decals: unknown[];
    L3_Entities_And_Props: MapEntity[];
    L4_Regions_And_Triggers: unknown[];
  };
}

export interface ColliderDef {
  type: 'aabb' | 'circle';
  w?: number;
  h?: number;
  r?: number;
  offsetY?: number;
}

export interface PropDef {
  id: string;
  sprite: string;
  category: string;
  collider: ColliderDef | null;
  ySortOffset: number;
  destructible: { hp: number; brokenSprite: string; dropTable: string } | null;
  interact: {
    mode: 'tap_button' | 'auto_circle';
    radius: number;
    label?: string;
    channelSec?: number;
    action: string;
  } | null;
  /** Graybox placeholder look until art tickets (T-12+). */
  graybox?: { w: number; h: number; color: string; flat?: boolean };
}

export interface ClassDef {
  schemaVersion: number;
  id: string;
  name: string;
  specs: string[];
}

export interface SpecDef {
  schemaVersion: number;
  id: string;
  classId: string;
  name: string;
  spells: string[];
}

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  speed: number;
  sprite: string;
  lootTable: string;
}

export type GearSlot = 'armor' | 'weapon' | 'amulet' | 'ring' | 'relic';

export interface ItemDef {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}
