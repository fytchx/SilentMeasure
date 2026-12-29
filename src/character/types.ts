export type HairLength = 'short' | 'long';
export type BeardStyle = 'none' | 'short' | 'long';
export type HeadKind = 'helm' | 'hood' | 'crown' | 'open'; // open: helm with a face opening (face shows, hair hidden)
export type Rarity = 'poor' | 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface Appearance {
  hairLength: HairLength;
  hairColor: string; // key in HAIR_COLORS
  beard: BeardStyle;
}

export interface GearPiece {
  id: string;      // art id, e.g. 'robe', 'plate' — maps to a sprite sheet later
  rarity: Rarity;
  dye?: string;    // palette key for recolors (WoW-style variants of one shape)
}

export interface HeadPiece extends GearPiece { kind: HeadKind }

export interface Equipment {
  chest: GearPiece | null; // covers everything below the neck
  head: HeadPiece | null;  // helm/hood replace the head; crown sits on it
  mainHand: GearPiece | null;
  offHand: GearPiece | null;
}

export interface Character { appearance: Appearance; equipment: Equipment; stance?: string }

/** Visual layers, drawn back to front in this order. */
export const LAYER_ORDER = [
  'shadow', 'offHand', 'body', 'chest', 'head', 'beard', 'hair', 'crown', 'headCover', 'mainHand',
] as const;
export type LayerName = (typeof LAYER_ORDER)[number];

export interface Layer { name: LayerName; art: string; rarity?: Rarity; dye?: string }

export const HAIR_COLORS: Record<string, number> = {
  black: 0x1d1a1f, brown: 0x5a3a22, auburn: 0x8a3b1e, blond: 0xc9a45a, ash: 0x9a9a92, white: 0xe6e2d6,
};

export const RARITY_COLORS: Record<Rarity, number> = {
  poor: 0x9d9d9d, common: 0xffffff, uncommon: 0x1eff00, rare: 0x0070dd, epic: 0xa335ee, legendary: 0xff8000,
};
