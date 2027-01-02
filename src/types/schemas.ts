// Content schemas (DEC-022). Minimal V1 shapes; later tickets extend them.

export type CollisionClass = 'walkable' | 'solid' | 'hazard' | 'boundary';

export interface GridLayer<T extends string> {
  legend: Record<string, T>;
  rows: string[];
}

export type MapEntity =
  | { type: 'player_spawn'; x: number; y: number }
  | { type: 'prop'; propId: string; x: number; y: number; dormantUntil?: 'boss_defeated' };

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
  /** Optional: maps without one are peaceful (Emberhold). */
  spawner?: SpawnerDef;
  /** Optional: maps with a run loop (T-07). */
  run?: RunDef;
}

export interface RunDef {
  timeLimitSec: number;
  boss: { enemyId: string; x: number; y: number };
  rewards: {
    brazier: { classXp: number; shards: number };
    boss: { shards: number; embers: number; items: number };
    goldPerKill: number;
  };
  rarityWeights: Record<ItemDef['rarity'], number>;
}

export interface TimelineDef {
  id: string;
  name: string;
  mapId: string;
  hook: string;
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
  baseStats: { hp: number; speed: number; footRadius: number };
  /** Joystick feel: seconds to reach full speed / to stop, and the lowest analog speed past the deadzone. */
  movement: { accelSec: number; decelSec: number; minAnalog: number };
}

export interface SpecDef {
  schemaVersion: number;
  id: string;
  classId: string;
  name: string;
  spells: string[];
  autoAttack: { damage: number; interval: number; reach: number; arcDeg: number };
  flask: { charges: number; healPct: number; rechargeSec: number };
}

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  speed: number;
  sprite: string;
  lootTable: string;
  radius: number;
  contactDamage: number;
  spawnWeight: number;
  graybox: { w: number; h: number; color: string };
  boss?: { slamEvery: number; slamDelay: number; slamRadius: number; slamDamage: number };
}

export interface SpawnerDef {
  enemyFile: string;
  maxAlive: number;
  rampSec: number;
  minDistFromHero: number;
}

export type GearSlot = 'armor' | 'weapon' | 'amulet' | 'ring' | 'relic';

export interface ItemDef {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

/** Spell catalog entry (data/spells/spells_registry.json). Fields beyond the common ones depend on behavior. */
export interface SpellDef {
  id: string;
  name: string;
  behavior: 'bolt' | 'strike' | 'zone' | 'orbit';
  cooldown: number;
  damage: number;
  range?: number;
  speed?: number;
  hitRadius?: number;
  ricochets?: number;
  judgedBonusRicochets?: number;
  ricochetRange?: number;
  delay?: number;
  radius?: number;
  appliesJudgedSec?: number;
  tick?: number;
  duration?: number;
  spreadsJudgedSec?: number;
  count?: number;
  orbitRadius?: number;
  judgedOrbitRadius?: number;
  judgedCheckRange?: number;
  spin?: number;
  perEnemyHitCd?: number;
}
