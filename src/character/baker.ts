import { HEAD_ANCHORS } from './headAnchors';
import { STANCES } from './stances';
import { Container, Rectangle, Renderer, RenderTexture, Sprite, Texture } from 'pixi.js';
import { ANIMS, AnimName, CELL, FEET_Y, POSES, animStart } from './anims';
import { lookKey, resolveLayers } from './rules';
import { Character, Layer } from './types';
import { FramePose } from './anims';
import { drawLayer } from './placeholder';

/**
 * Bakes every layer of a character into ONE texture per frame.
 * Combat then draws a single sprite per hero, however much gear it wears.
 * Re-bake only when lookKey changes (equip, dye, hair...).
 */
/** Row where real chest art starts (base body above it = head and neck). */
export const NECK_Y = 17;

export class CharacterBaker {
  private cache = new Map<string, Texture[]>();
  /** Real sprite sheets keyed 'layer/art' (e.g. 'body/human'). One 64px frame = reused for all 28; a 28-frame strip = per frame. */
  constructor(private renderer: Renderer, private sprites = new Map<string, Texture>()) {}

  private part(l: Layer, pose: FramePose, i: number, headOnly = false, helmed = false): Container {
    // Under a real helm, use the chest strip with the bare head removed, if one exists.
    let tex = (helmed && l.name === 'chest' && this.sprites.get(`chest/${l.art}_nohead`)) || this.sprites.get(`${l.name}/${l.art}`);
    // Real chest art is drawn neck-down and replaces the whole body below the neck.
    if (tex && headOnly) tex = new Texture({ source: tex.source, frame: new Rectangle(0, 0, CELL, NECK_Y) });
    if (!tex) return drawLayer(l, pose);
    const frames = Math.floor(tex.width / CELL);
    const frame = frames >= POSES.length
      ? new Texture({ source: tex.source, frame: new Rectangle(i * CELL, 0, CELL, CELL) })
      : tex;
    const s = new Sprite(frame);
    if (frames < POSES.length) s.position.set(pose.lean, pose.bob); // single frame: fake motion with pose offsets
    return s;
  }

  /** A helm drawn on its own, pinned to the base body's head anchor for frame i. */
  private helm(art: string, i: number, anchor = HEAD_ANCHORS[i]): Container {
    const [cx, cy, top, tilt] = anchor;
    const tex = (tilt === 1 && this.sprites.get(`headCover/${art}_tilt`)) || this.sprites.get(`headCover/${art}`)!;
    const s = new Sprite(tex);
    if (tilt === 0) { s.position.set(Math.round(cx - tex.width / 2), top - 2); return s; }
    s.anchor.set(0.5); s.position.set(Math.round(cx), Math.round(cy));
    if (tilt === 2) s.angle = -90; // lying on his back, crisp 90-degree turn
    return s;
  }

  /** Frame k of a stance's attack, dressed in the equipped chest (headless under a real helm) or the bare body. */
  private stanceFrame(c: Character, layers: Layer[], k: number, helmed: boolean): Texture | undefined {
    const chest = layers.find(l => l.name === 'chest')?.art;
    const base = `stances/${c.stance}_melee`;
    const key = chest ? `${base}_${chest}` : base;
    const tex = (helmed && this.sprites.get(`${key}_nohead`)) || this.sprites.get(key);
    if (!tex) return undefined;
    return new Texture({ source: tex.source, frame: new Rectangle(k * CELL, 0, CELL, CELL) });
  }

  bake(c: Character): Texture[] {
    const key = lookKey(c);
    const hit = this.cache.get(key);
    if (hit) return hit;
    // Real body art already includes the bare head.
    const layers = resolveLayers(c).filter(l => !(l.name === 'head' && this.sprites.has('body/human')));
    const realBody = (this.sprites.get('body/human')?.width ?? 0) >= POSES.length * CELL; // drawn death frames, no fake rotation
    const chestTex = layers.filter(l => l.name === 'chest').map(l => this.sprites.get(`chest/${l.art}`))[0];
    const realChest = !!chestTex;
    // A full 28-frame chest strip is drawn over the whole posed figure (head included), so the body is skipped.
    const chestStrip = !!chestTex && chestTex.width >= POSES.length * CELL;
    const helmed = layers.some(l => l.name === 'headCover' && this.sprites.has(`headCover/${l.art}`));
    const drawn = chestStrip ? layers.filter(l => l.name !== 'body') : layers;
    const frames: Texture[] = [];
    const stance = c.stance ? STANCES[c.stance] : undefined;
    const meleeAt = animStart('melee');
    for (const [i, pose0] of POSES.entries()) {
      const frame = new Container();
      // Stance attack frame: its own body/chest drawing, hand anchors and head anchor.
      const k = i - meleeAt;
      const stanceTex = stance && k >= 0 && k < stance.melee.length ? this.stanceFrame(c, layers, k, helmed) : undefined;
      let pose = pose0;
      if (stanceTex && stance) {
        const s = stance.melee[k];
        pose = { ...pose0, bob: 0, lean: 0, main: s.main ?? pose0.main, off: s.off ? { x: Math.round(s.off.x), y: Math.round(s.off.y), angle: 0 } : pose0.off };
      }
      for (const l of drawn) {
        if (l.name === 'headCover' && this.sprites.has(`headCover/${l.art}`)) { frame.addChild(this.helm(l.art, i, stanceTex && stance ? stance.head[k] : undefined)); continue; }
        if (stanceTex && (l.name === 'body' || l.name === 'chest')) { if (l.name === (chestStrip ? 'chest' : 'body')) frame.addChild(new Sprite(stanceTex)); continue; }
        const part = this.part(l, pose, i, l.name === 'body' && realChest, helmed);
        if (l.name !== 'shadow' && pose.fallen && !realBody) { // fall backwards around the feet
          const pivot = new Container();
          pivot.position.set(32, FEET_Y); pivot.angle = -pose.fallen;
          part.position.x -= 32; part.position.y -= FEET_Y;
          pivot.addChild(part); frame.addChild(pivot);
        } else frame.addChild(part);
      }
      const rt = RenderTexture.create({ width: CELL, height: CELL, scaleMode: 'nearest' });
      this.renderer.render({ container: frame, target: rt, clear: true });
      frame.destroy({ children: true });
      frames.push(rt);
    }
    this.cache.set(key, frames);
    return frames;
  }

  static slice(frames: Texture[], anim: AnimName): Texture[] {
    const a = ANIMS.find(x => x.name === anim)!;
    const s = animStart(anim);
    return frames.slice(s, s + a.frames);
  }

  clear() { for (const f of this.cache.values()) f.forEach(t => t.destroy(true)); this.cache.clear(); }
}
