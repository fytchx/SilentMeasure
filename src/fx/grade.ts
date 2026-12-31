import { Filter, GlProgram } from 'pixi.js';
import { vertex } from './outline';

/** Subtle Diablo II-style post grade on the final frame: a little desaturation, deeper blacks,
 *  cool shadows and warm highlights, a soft vignette and faint moving grain. Strength 0..1. */
const fragment = `in vec2 vTextureCoord; out vec4 finalColor;
uniform sampler2D uTexture; uniform highp vec4 uInputSize; uniform highp vec4 uOutputFrame; uniform float uTime; uniform float uStrength;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(void){
  vec4 c = texture(uTexture, vTextureCoord); vec3 g = c.rgb; float l = dot(g, vec3(0.299, 0.587, 0.114));
  g = mix(vec3(l), g, 0.86);                                   // 14% desaturate
  g = pow(max(g, 0.0), vec3(1.06));                             // deeper blacks
  g *= mix(vec3(0.93, 0.97, 1.07), vec3(1.07, 1.0, 0.88), smoothstep(0.2, 0.75, l)); // cool shadows, warm highlights
  highp vec2 uv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  float v = smoothstep(0.95, 0.3, length((uv - 0.5) * vec2(1.0, 0.8)));
  g *= mix(0.68, 1.0, v);                                       // soft vignette
  g += (rnd(floor(uv * uOutputFrame.zw) + floor(uTime * 12.0)) - 0.5) * 0.045; // faint grain
  finalColor = vec4(mix(c.rgb, g, uStrength), c.a); }`;

export function makeGrade() {
  const f = new Filter({ glProgram: new GlProgram({ vertex, fragment, name: 'grade-filter' }), resolution: 1,
    resources: { gradeUniforms: { uTime: { value: 0, type: 'f32' }, uStrength: { value: 1, type: 'f32' } } } });
  const u = (f.resources.gradeUniforms as any).uniforms as { uTime: number; uStrength: number };
  return { filter: f, set time(t: number) { u.uTime = t; }, set strength(s: number) { u.uStrength = s; } };
}
