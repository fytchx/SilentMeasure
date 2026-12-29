import { HEAD_ANCHORS, HeadAnchor, STANCE_HEAD_ANCHORS } from './headAnchors';
import { STANCES, StanceFrame } from './stances';

/** Face-opening centre inside each open helm sprite (upright, tilted), from tools/helm_open.py. */
const HELM_FACE: Record<string, [number, number][]> = { stormveil: [[17.1, 10.0], [16.9, 7.5]] };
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

  /** A helm drawn on its own, its bottom edge on the strip's collar line (first row below the bare head). */
  private helm(art: string, anchor: HeadAnchor): Container {
    const [cx, cy, collar, tilt] = anchor;
    const tex = (tilt === 1 && this.sprites.get(`headCover/${art}_tilt`)) || this.sprites.get(`headCover/${art}`)!;
    const s = new Sprite(tex);
    const face = HELM_FACE[art];
    if (face && tilt !== 2) { // open helm: centre its face opening on the face
      const [fx, fy] = face[tilt === 1 && this.sprites.has(`headCover/${art}_tilt`) ? 1 : 0];
      s.position.set(Math.round(cx + 2 - fx), Math.round(cy - fy)); return s;
    }
    if (tilt === 0) { s.position.set(Math.round(cx - tex.width / 2), collar - tex.height + 1); return s; }
    s.anchor.set(0.5); s.position.set(Math.round(cx), Math.round(cy));
    if (tilt === 2) s.angle = -90; // lying on his back, crisp 90-degree turn
    return s;
  }

  /** Per-frame helm layer (drawn by Gemini on the base body, cut above the neck). Stance frames use the helm's own
   *  stance strip; without one, the idle helm is shifted to the stance frame's head as a stopgap. */
  private helmLayer(art: string, i: number, st: { key: string; k: number; anim: string } | undefined, stance?: string): Container {
    const tex = this.sprites.get(`headCover/${art}`)!;
    if (tex.width < POSES.length * CELL) return this.helm(art, HEAD_ANCHORS.human[i]); // legacy single sprite
    const frameTex = (src: Texture, k: number) => new Sprite(new Texture({ source: src.source, frame: new Rectangle(k * CELL, 0, CELL, CELL) }));
    if (!st) return frameTex(tex, i);
    const own = this.sprites.get(`headCover/${art}_${stance}_${st.anim}`);
    if (own) return frameTex(own, st.k);
    const s = frameTex(tex, 0); const a = HEAD_ANCHORS.human[0], b = STANCE_HEAD_ANCHORS[`${stance}_${st.anim}`]?.[st.k];
    if (b) s.position.set(Math.round(b[0] - a[0]), Math.round(b[1] - a[1]));
    return s;
  }

  /** Which stance drawing frame i uses: the attack/cast frame, or the ready pose for idle. */
  private stanceSlot(c: Character, i: number): { anim: 'melee' | 'cast'; k: number; f: StanceFrame } | undefined {
    const st = c.stance ? STANCES[c.stance] : undefined;
    if (!st) return undefined;
    for (const anim of ['melee', 'cast'] as const) {
      const fr = st[anim]; const k = i - animStart(anim);
      if (fr && k >= 0 && k < fr.length) return { anim, k, f: fr[k] };
    }
    const idle = i - animStart('idle'), src = st[st.idleFrom];
    if (src && idle >= 0 && idle < 4) return { anim: st.idleFrom, k: 0, f: src[0] };
    return undefined;
  }

  /** The stance strip dressed in the equipped chest (headless under a real helm), else the bare body's. */
  private stanceStrip(c: Character, anim: string, chest: string | undefined, helmed: boolean): { key: string; tex: Texture } | undefined {
    const base = `stances/${c.stance}_${anim}`;
    for (const key of chest ? [`${base}_${chest}`] : [base]) {
      const tex = (helmed && this.sprites.get(`${key}_nohead`)) || this.sprites.get(key);
      if (tex) return { key: key.slice('stances/'.length), tex };
    }
    return undefined;
  }

  bake(c: Character): Texture[] {
    const key = lookKey(c);
    const hit = this.cache.get(key);
    if (hit) return hit;
    // Real body art already includes the bare head.
    // Real body art already includes the bare head; placeholder hair/beard don't fit it, so they wait for real hair art.
    const layers = resolveLayers(c).filter(l => !((l.name === 'head' || ((l.name === 'hair' || l.name === 'beard') && !this.sprites.has(`${l.name}/${l.art}`))) && this.sprites.has('body/human')));
    const realBody = (this.sprites.get('body/human')?.width ?? 0) >= POSES.length * CELL; // drawn death frames, no fake rotation
    const chestTex = layers.filter(l => l.name === 'chest').map(l => this.sprites.get(`chest/${l.art}`))[0];
    const realChest = !!chestTex;
    // A full 28-frame chest strip is drawn over the whole posed figure (head included), so the body is skipped.
    const chestStrip = !!chestTex && chestTex.width >= POSES.length * CELL;
    // A closed helm hides the bare head (use headless strips); an open helm keeps the face, drawn through its opening.
    // Per-frame helm layers include everything above the neck (an open helm draws its own face), so the bare head is always removed.
    const helmed = layers.some(l => l.name === 'headCover' && this.sprites.has(`headCover/${l.art}`));
    const drawn = chestStrip ? layers.filter(l => l.name !== 'body') : layers;
    const frames: Texture[] = [];
    const chestId = layers.find(l => l.name === 'chest')?.art;
    for (const [i, pose0] of POSES.entries()) {
      const frame = new Container();
      const slot = this.stanceSlot(c, i);
      const strip = slot && this.stanceStrip(c, slot.anim, chestStrip ? chestId : undefined, helmed);
      let pose = pose0;
      if (slot && strip) {
        const s = slot.f;
        pose = { ...pose0, bob: 0, lean: 0, main: s.main ?? pose0.main, off: s.off ? { x: Math.round(s.off.x), y: Math.round(s.off.y), angle: 0 } : pose0.off };
      }
      const head: HeadAnchor = slot && strip ? STANCE_HEAD_ANCHORS[strip.key][slot.k] : HEAD_ANCHORS[chestStrip && chestId ? chestId : 'human'][i];
      for (const l of drawn) {
        if (l.name === 'headCover' && this.sprites.has(`headCover/${l.art}`)) { frame.addChild(this.helmLayer(l.art, i, slot && strip ? { key: strip.key, k: slot.k, anim: slot.anim } : undefined, c.stance)); continue; }
        // Weapons only where a stance gives real hand anchors.
        if (c.stance && (l.name === 'mainHand' || l.name === 'offHand') && !(slot && strip && (l.name === 'mainHand' ? slot.f.main : slot.f.off))) continue;
        if (slot && strip && (l.name === 'body' || l.name === 'chest')) {
          if (l.name === (chestStrip ? 'chest' : 'body')) frame.addChild(new Sprite(new Texture({ source: strip.tex.source, frame: new Rectangle(slot.k * CELL, 0, CELL, CELL) })));
          continue;
        }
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
