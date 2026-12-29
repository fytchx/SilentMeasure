import { Character, Layer, LAYER_ORDER } from './types';

/**
 * Zane's visual rules:
 * - Chest dictates everything below the neck.
 * - Helms and hoods replace the head (no head, hair or beard drawn).
 * - Crowns and diadems rest on the head (head, hair, beard stay).
 */
export function resolveLayers(c: Character): Layer[] {
  const { appearance: a, equipment: e } = c;
  const layers: Layer[] = [{ name: 'shadow', art: 'shadow' }];

  if (e.offHand) layers.push({ name: 'offHand', art: e.offHand.id, rarity: e.offHand.rarity, dye: e.offHand.dye });
  layers.push({ name: 'body', art: 'human' });
  if (e.chest) layers.push({ name: 'chest', art: e.chest.id, rarity: e.chest.rarity, dye: e.chest.dye });

  const covered = e.head && (e.head.kind === 'helm' || e.head.kind === 'hood' || e.head.kind === 'open');
  if (!covered) {
    layers.push({ name: 'head', art: 'human' });
    if (a.beard !== 'none') layers.push({ name: 'beard', art: a.beard, dye: a.hairColor });
    layers.push({ name: 'hair', art: a.hairLength, dye: a.hairColor });
    if (e.head?.kind === 'crown') layers.push({ name: 'crown', art: e.head.id, rarity: e.head.rarity, dye: e.head.dye });
  } else if (e.head) {
    layers.push({ name: 'headCover', art: e.head.id, rarity: e.head.rarity, dye: e.head.dye });
  }

  if (e.mainHand) layers.push({ name: 'mainHand', art: e.mainHand.id, rarity: e.mainHand.rarity, dye: e.mainHand.dye });

  return layers.sort((x, y) => LAYER_ORDER.indexOf(x.name) - LAYER_ORDER.indexOf(y.name));
}

/** Stable key: re-bake only when this changes. */
export function lookKey(c: Character): string {
  return resolveLayers(c).map(l => `${l.name}:${l.art}:${l.rarity ?? ''}:${l.dye ?? ''}`)
    .join('|') + `|stance:${c.stance ?? ''}`;
}
