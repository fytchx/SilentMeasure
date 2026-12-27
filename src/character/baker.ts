import { Container, Renderer, RenderTexture, Texture } from 'pixi.js';
import { ANIMS, AnimName, CELL, FEET_Y, POSES, animStart } from './anims';
import { lookKey, resolveLayers } from './rules';
import { Character } from './types';
import { drawLayer } from './placeholder';

/**
 * Bakes every layer of a character into ONE texture per frame.
 * Combat then draws a single sprite per hero, however much gear it wears.
 * Re-bake only when lookKey changes (equip, dye, hair...).
 */
export class CharacterBaker {
  private cache = new Map<string, Texture[]>();
  constructor(private renderer: Renderer) {}

  bake(c: Character): Texture[] {
    const key = lookKey(c);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const layers = resolveLayers(c);
    const frames: Texture[] = [];
    for (const pose of POSES) {
      const frame = new Container();
      for (const l of layers) {
        const part = drawLayer(l, pose);
        if (l.name !== 'shadow' && pose.fallen) { // fall backwards around the feet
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
