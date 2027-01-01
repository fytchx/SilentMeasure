// Content schemas (DEC-022). Minimal V1 shapes; later tickets extend them.

export interface MapDef {
  schemaVersion: number;
  id: string;
  name: string;
  tileSize: number;
  width: number;
  height: number;
  layers: unknown[];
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
