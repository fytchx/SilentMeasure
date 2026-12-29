import { Sprite } from 'pixi.js';
import { SHIELD, SWORD, SWORD_GRIP, tex } from '../art/pixel';
import { Container, Graphics } from 'pixi.js';
import { FEET_Y, FramePose } from './anims';
import { HAIR_COLORS, Layer, RARITY_COLORS } from './types';

/**
 * Programmer art. Each function draws ONE layer for ONE frame, at cell coordinates.
 * When real sprite sheets exist, the baker uses those instead; the rules and anchors stay identical.
 */
const SKIN = 0xd9a47a, OUTLINE = 0x0b0b10, LINEN = 0x8c7b62;
const DYES: Record<string, number> = { crimson: 0x8e1b1b, azure: 0x23497a, moss: 0x3c5a2a, ash: 0x55575c, gold: 0xb8892b };

const dyeOf = (l: Layer, fallback: number): number => (l.dye ? DYES[l.dye] ?? HAIR_COLORS[l.dye] : undefined) ?? fallback;
const trim = (l: Layer) => RARITY_COLORS[l.rarity ?? 'common'];

function box(g: Graphics, x: number, y: number, w: number, h: number, fill: number) {
  g.rect(x - 1, y - 1, w + 2, h + 2).fill(OUTLINE);
  g.rect(x, y, w, h).fill(fill);
}

function weapon(art: string, l: Layer): Graphics {
  const g = new Graphics();
  const t = trim(l);
  if (art === 'staff') {
    g.rect(-1, -22, 3, 30).fill(OUTLINE); g.rect(0, -21, 1, 28).fill(0x6b4a2b);
    g.circle(0.5, -23, 3).fill(OUTLINE); g.circle(0.5, -23, 2).fill(t);
  } else if (art === 'shield') {
    const s = new Sprite(tex(SHIELD, 'shield')); s.anchor.set(0.5); g.addChild(s);
  } else { // sword: pixel sprite, grip on the hand anchor
    const s = new Sprite(tex(SWORD, 'sword')); s.position.set(-SWORD_GRIP.x, -SWORD_GRIP.y); g.addChild(s);
  }
  return g;
}

export function drawLayer(l: Layer, pose: FramePose): Container {
  const g = new Graphics();
  const bx = pose.lean, by = pose.bob;
  switch (l.name) {
    case 'shadow': g.ellipse(32, FEET_Y, 11, 3).fill({ color: 0x000000, alpha: 0.4 }); return g;
    case 'body': // base linens: shows when no chest is worn
      box(g, 27 + bx, 28 + by, 10, 14, LINEN); // torso
      box(g, 28 + bx, 42 + by, 3, FEET_Y - 42 - by, LINEN); box(g, 33 + bx, 42 + by, 3, FEET_Y - 42 - by, LINEN); // legs
      box(g, 37 + bx, 30 + by, 3, 10, SKIN); return g; // front arm
    case 'chest': {
      const c = dyeOf(l, 0x6b6f78), t = trim(l);
      if (l.art === 'robe') {
        g.poly([26 + bx, 27 + by, 38 + bx, 27 + by, 41 + bx, FEET_Y, 23 + bx, FEET_Y]).fill(OUTLINE);
        g.poly([27 + bx, 28 + by, 37 + bx, 28 + by, 40 + bx, FEET_Y - 1, 24 + bx, FEET_Y - 1]).fill(c);
        g.rect(31 + bx, 28 + by, 2, FEET_Y - 29 - by).fill(t);
      } else { // plate
        box(g, 26 + bx, 27 + by, 12, 16, c);
        box(g, 24 + bx, 26 + by, 5, 4, t); box(g, 35 + bx, 26 + by, 5, 4, t); // pauldrons
        box(g, 28 + bx, 43 + by, 3, FEET_Y - 43 - by, c); box(g, 33 + bx, 43 + by, 3, FEET_Y - 43 - by, c);
        g.rect(26 + bx, 41 + by, 12, 2).fill(t); // belt
      }
      return g;
    }
    case 'head': box(g, 28 + bx, 17 + by, 9, 10, SKIN); g.rect(35 + bx, 21 + by, 1, 1).fill(OUTLINE); return g;
    case 'beard': {
      const c = dyeOf(l, 0x5a3a22);
      if (l.art === 'long') { g.rect(30 + bx, 23 + by, 8, 9).fill(OUTLINE); g.rect(31 + bx, 24 + by, 6, 7).fill(c); }
      else { g.rect(30 + bx, 23 + by, 8, 5).fill(OUTLINE); g.rect(31 + bx, 24 + by, 6, 3).fill(c); }
      return g;
    }
    case 'hair': {
      const c = dyeOf(l, 0x5a3a22);
      g.rect(27 + bx, 15 + by, 11, 5).fill(OUTLINE); g.rect(28 + bx, 16 + by, 9, 3).fill(c);
      if (l.art === 'long') { g.rect(26 + bx, 17 + by, 4, 14).fill(OUTLINE); g.rect(27 + bx, 18 + by, 2, 12).fill(c); }
      else { g.rect(27 + bx, 17 + by, 3, 5).fill(OUTLINE); g.rect(28 + bx, 18 + by, 1, 3).fill(c); }
      return g;
    }
    case 'crown': {
      const c = dyeOf(l, 0xd4a72c);
      g.rect(28 + bx, 12 + by, 9, 4).fill(OUTLINE);
      g.rect(29 + bx, 13 + by, 7, 2).fill(c);
      g.rect(29 + bx, 11 + by, 1, 2).fill(c); g.rect(32 + bx, 10 + by, 1, 3).fill(c); g.rect(35 + bx, 11 + by, 1, 2).fill(c);
      g.rect(32 + bx, 13 + by, 1, 1).fill(trim(l));
      return g;
    }
    case 'headCover': {
      const c = dyeOf(l, l.art === 'hood' ? 0x2d2a33 : 0x6b6f78);
      if (l.art === 'hood') {
        g.poly([26 + bx, 29 + by, 27 + bx, 15 + by, 33 + bx, 12 + by, 39 + bx, 17 + by, 39 + bx, 29 + by]).fill(OUTLINE);
        g.poly([27 + bx, 28 + by, 28 + bx, 16 + by, 33 + bx, 13 + by, 38 + bx, 18 + by, 38 + bx, 28 + by]).fill(c);
        g.rect(31 + bx, 19 + by, 6, 7).fill(0x0b0b10); g.rect(35 + bx, 21 + by, 1, 1).fill(0xe8dcc0);
      } else { // helm
        box(g, 27 + bx, 14 + by, 11, 13, c);
        g.rect(31 + bx, 20 + by, 7, 2).fill(OUTLINE); // visor slit
        g.rect(32 + bx, 13 + by, 1, 14).fill(trim(l));
      }
      return g;
    }
    case 'mainHand': case 'offHand': {
      const a = l.name === 'mainHand' ? pose.main : pose.off;
      const w = weapon(l.art, l);
      w.position.set(a.x + bx, a.y + by);
      w.angle = a.angle;
      return w;
    }
  }
}
