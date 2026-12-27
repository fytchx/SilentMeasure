import { describe, expect, it } from 'vitest';
import { resolveLayers } from '../src/character/rules';
import { TOTAL_FRAMES, POSES } from '../src/character/anims';
import { Character } from '../src/character/types';

const base = (): Character => ({
  appearance: { hairLength: 'long', hairColor: 'brown', beard: 'short' },
  equipment: { chest: { id: 'robe', rarity: 'rare' }, head: null, mainHand: { id: 'sword', rarity: 'common' }, offHand: null },
});
const names = (c: Character) => resolveLayers(c).map(l => l.name);

describe('character layer rules', () => {
  it('bare head shows head, beard and hair', () => {
    expect(names(base())).toEqual(['shadow', 'body', 'chest', 'head', 'beard', 'hair', 'mainHand']);
  });
  it('helm replaces head, hair and beard', () => {
    const c = base(); c.equipment.head = { id: 'helm', kind: 'helm', rarity: 'rare' };
    expect(names(c)).toEqual(['shadow', 'body', 'chest', 'headCover', 'mainHand']);
  });
  it('hood replaces head too', () => {
    const c = base(); c.equipment.head = { id: 'hood', kind: 'hood', rarity: 'common' };
    expect(names(c)).not.toContain('hair');
  });
  it('crown sits on top of hair', () => {
    const c = base(); c.equipment.head = { id: 'crown', kind: 'crown', rarity: 'epic' };
    const n = names(c);
    expect(n).toContain('hair'); expect(n.indexOf('crown')).toBeGreaterThan(n.indexOf('hair'));
  });
  it('no beard draws no beard layer', () => {
    const c = base(); c.appearance.beard = 'none';
    expect(names(c)).not.toContain('beard');
  });
  it('off-hand draws behind the body', () => {
    const c = base(); c.equipment.offHand = { id: 'shield', rarity: 'common' };
    const n = names(c); expect(n.indexOf('offHand')).toBeLessThan(n.indexOf('body'));
  });
  it('animation set is 28 frames with a pose each', () => {
    expect(TOTAL_FRAMES).toBe(28); expect(POSES.length).toBe(28);
  });
});
