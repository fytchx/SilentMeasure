import { Graphics, Renderer, RenderTexture, Sprite } from 'pixi.js';

/** Environment lighting. A light map at native resolution is cleared to the ambient colour, lights are
 *  added on top in stepped (pixel-art) rings, and the result is multiplied over the ground and actors.
 *  So torches, spells and anything else that registers a light tint the hero and enemies too.
 *  Spell FX drawn after the light map stay full-bright (emissive). */
export interface Light { x: number; y: number; color: number; radius: number; power?: number; flicker?: number; ttl?: number }

export class Lighting {
  ambient = 0x8690b6;
  lights: Light[] = [];
  view = new Sprite();
  private g = new Graphics();
  private rt?: RenderTexture;
  private t = 0;
  constructor() { this.view.blendMode = 'multiply'; }
  add(l: Light) { this.lights.push(l); return l; }
  remove(l: Light) { const i = this.lights.indexOf(l); if (i >= 0) this.lights.splice(i, 1); }
  /** Call once per rendered frame, before rendering the world. camX/camY = world pixel at the view's top-left. */
  update(renderer: Renderer, w: number, h: number, camX: number, camY: number, dt: number) {
    this.t += dt;
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.destroy(true); this.rt = RenderTexture.create({ width: w, height: h, scaleMode: 'nearest' }); this.view.texture = this.rt; }
    for (let i = this.lights.length - 1; i >= 0; i--) { const l = this.lights[i]; if (l.ttl !== undefined && (l.ttl -= dt) <= 0) this.lights.splice(i, 1); }
    const g = this.g.clear();
    g.rect(0, 0, w, h).fill(this.ambient);
    for (const l of this.lights) {
      const fl = l.flicker ? 1 + Math.sin(this.t * 9 + l.x) * 0.05 * l.flicker + Math.sin(this.t * 23 + l.y) * 0.03 * l.flicker : 1;
      const r = l.radius * fl, x = Math.round(l.x - camX), y = Math.round(l.y - camY), p = (l.power ?? 1) * (l.ttl !== undefined ? Math.min(1, l.ttl * 4) : 1);
      if (x < -r || y < -r || x > w + r || y > h + r) continue;
      for (const [k, a] of [[1, 0.16], [0.72, 0.16], [0.45, 0.18]] as const) g.circle(x, y, Math.round(r * k)).fill({ color: l.color, alpha: a * p });
    }
    g.blendMode = 'add';
    renderer.render({ container: g, target: this.rt, clear: true });
    this.view.position.set(camX, camY);
  }
}
