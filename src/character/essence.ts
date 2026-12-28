import { Container, Graphics, Renderer, RenderTexture, Sprite, Texture } from 'pixi.js';
import { CELL } from './anims';

/** Armor ids that carry an essence aura, with its color. */
export const ESSENCE: Record<string, number> = {
  wrathbound: 0x4aa8ff,
};

const RINGS: [number, number][] = [[1, 0.55], [2, 0.25]]; // radius px, alpha

/** Pixel-art halo: the frame's silhouette stamped at 1-2 px offsets, tinted. One texture per baked frame. */
export function bakeGlow(renderer: Renderer, frames: Texture[], color: number): Texture[] {
  return frames.map(f => {
    const c = new Container();
    for (const [r, a] of RINGS) {
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
        const s = new Sprite(f); s.tint = color; s.alpha = a; s.position.set(dx, dy); c.addChild(s);
      }
    }
    const rt = RenderTexture.create({ width: CELL, height: CELL, scaleMode: 'nearest' });
    renderer.render({ container: c, target: rt, clear: true });
    c.destroy({ children: true });
    return rt;
  });
}

/** Small pool of 1-px motes drifting up through the body. */
export class Motes extends Container {
  private ps: { g: Graphics; life: number; vx: number; vy: number }[] = [];
  constructor(private color: number, count = 10) {
    super();
    for (let i = 0; i < count; i++) {
      const g = new Graphics().rect(0, 0, 1, 1).fill(color); g.blendMode = 'add';
      this.addChild(g); this.ps.push({ g, life: Math.random(), vx: 0, vy: 0 });
    }
  }
  /** bounds: x,y,w,h in parent space where motes spawn */
  tick(dt: number, x: number, y: number, w: number, h: number) {
    for (const p of this.ps) {
      p.life -= dt / 1400;
      if (p.life <= 0) {
        p.life = 1; p.g.position.set(x + Math.random() * w, y + h * (0.3 + Math.random() * 0.7));
        p.vx = (Math.random() - 0.5) * 0.004; p.vy = -0.008 - Math.random() * 0.01;
      }
      p.g.x += p.vx * dt; p.g.y += p.vy * dt;
      p.g.alpha = Math.sin(p.life * Math.PI) * 0.9;
    }
  }
}
