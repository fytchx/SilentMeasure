import { Container, Filter, GlProgram, Sprite, Texture } from 'pixi.js';

/** Unlit 1 px outlines (spec 9.2). Mirror sprites of whatever should read through the dark go into an
 *  OutlineLayer; one filter pass draws a solid ring of `color` around their union, and nothing inside it,
 *  so the lit sprite underneath stays as it is. Placed above the light map, so darkness never dims it. */
export const vertex = `in vec2 aPosition; out vec2 vTextureCoord;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
void main(void){ vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0; p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0); vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw); }`;
const fragment = `in vec2 vTextureCoord; out vec4 finalColor;
uniform sampler2D uTexture; uniform highp vec4 uInputSize; uniform vec4 uColor;
void main(void){ vec2 px = uInputSize.zw; float c = texture(uTexture, vTextureCoord).a;
  float n = max(max(texture(uTexture, vTextureCoord + vec2(px.x, 0.0)).a, texture(uTexture, vTextureCoord - vec2(px.x, 0.0)).a),
                max(texture(uTexture, vTextureCoord + vec2(0.0, px.y)).a, texture(uTexture, vTextureCoord - vec2(0.0, px.y)).a));
  if (c > 0.5 || n < 0.5) { finalColor = vec4(0.0); return; }
  finalColor = vec4(uColor.rgb * uColor.a, uColor.a); }`;

export class OutlineLayer {
  view = new Container(); private pool: Sprite[] = []; private used = 0; private u: { uColor: Float32Array };
  constructor(color: number, alpha = 1) {
    const f = new Filter({ glProgram: new GlProgram({ vertex, fragment, name: 'outline-filter' }), padding: 2, resolution: 1,
      resources: { outlineUniforms: { uColor: { value: new Float32Array(4), type: 'vec4<f32>' } } } });
    this.u = (f.resources.outlineUniforms as any).uniforms; this.setColor(color, alpha);
    this.view.filters = [f];
  }
  setColor(color: number, alpha = 1) { const v = this.u.uColor; v[0] = ((color >> 16) & 255) / 255; v[1] = ((color >> 8) & 255) / 255; v[2] = (color & 255) / 255; v[3] = alpha; }
  /** Call once per rendered frame, then add() each sprite to outline, then end(). */
  begin() { this.used = 0; }
  add(t: Texture, x: number, y: number, ax: number, ay: number, sx = 1, sy = 1) {
    let s = this.pool[this.used]; if (!s) { s = new Sprite(); this.pool.push(s); this.view.addChild(s); }
    this.used++; s.texture = t; s.anchor.set(ax, ay); s.position.set(x, y); s.scale.set(sx, sy); s.visible = true;
  }
  end() { for (let i = this.used; i < this.pool.length; i++) this.pool[i].visible = false; this.view.visible = this.used > 0; }
}
