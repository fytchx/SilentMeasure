import { AnimatedSprite, Application, Rectangle, Assets, Texture, Graphics, Text, TextureSource, Container } from 'pixi.js';
import { CharacterBaker } from './character/baker';
import { ESSENCE, Motes, bakeGlow } from './character/essence';
import { ANIMS, AnimName, CELL } from './character/anims';
import { Character, GearPiece, HAIR_COLORS, HeadPiece, Rarity } from './character/types';

TextureSource.defaultOptions.scaleMode = 'nearest';

const W = 180, H = 150; // virtual pixel resolution
const app = new Application();
await app.init({ width: W, height: H, background: 0x0e1116, antialias: false, resolution: 1 });
const stage = document.getElementById('stage')!;
stage.appendChild(app.canvas);
function fit() {
  const s = Math.max(1, Math.floor(Math.min(window.innerWidth / W, (window.innerHeight * 0.6) / H)));
  app.canvas.style.width = `${W * s}px`; app.canvas.style.height = `${H * s}px`;
}
fit(); addEventListener('resize', fit);

// Backdrop: cold stone, warm torches (placeholder)
const bg = new Graphics();
bg.rect(0, 0, W, H).fill(0x151a22);
for (let y = 0; y < 110; y += 8) for (let x = (y / 8) % 2 ? 0 : 8; x < W; x += 16) bg.rect(x, y, 15, 7).fill(0x1b222c);
bg.ellipse(W / 2, 50, 40, 46).fill(0x0c1220);
bg.rect(0, 110, W, 40).fill(0x2a2118);
bg.ellipse(W / 2, 118, 50, 8).fill(0x3a2c1e);
for (const tx of [40, 140]) { bg.circle(tx, 40, 14).fill({ color: 0xff9a3c, alpha: 0.08 }); bg.rect(tx - 1, 40, 3, 8).fill(0x5a3a22); bg.rect(tx - 1, 36, 3, 4).fill(0xffb347); }
app.stage.addChild(bg);

// Real art: add 'layer/art' keys here as Gemini pieces land (files in public/sprites/<layer>/<art>.png).
const SPRITES = ['body/human', 'chest/robe', 'chest/plate', 'chest/judgment', 'chest/wrathbound', 'chest/stormveil', 'chest/stormveil_nohead', 'chest/judgment_nohead', 'chest/wrathbound_nohead', 'headCover/judgment', 'headCover/wrathbound', 'headCover/judgment_tilt', 'headCover/wrathbound_tilt', 'headCover/stormveil', 'headCover/judgment_1h_shield_melee', 'headCover/wrathbound_1h_shield_melee', 'headCover/stormveil_1h_shield_melee'];
const sprites = new Map<string, Texture>();
for (const key of SPRITES) {
  try { sprites.set(key, await Assets.load<Texture>(`sprites/${key}.png`)); } catch { /* placeholder fallback */ }
}
const baker = new CharacterBaker(app.renderer, sprites);

// ---- options to cycle (placeholder content) ----
const RARITIES: Rarity[] = ['poor', 'common', 'uncommon', 'rare', 'epic', 'legendary'];
const CHESTS: (GearPiece | null)[] = [null,
  { id: 'robe', rarity: 'uncommon', dye: 'crimson' }, { id: 'robe', rarity: 'rare', dye: 'azure' },
  { id: 'plate', rarity: 'common', dye: 'ash' }, { id: 'plate', rarity: 'epic', dye: 'gold' }, { id: 'robe', rarity: 'legendary', dye: 'moss' }, { id: 'judgment', rarity: 'epic' }, { id: 'wrathbound', rarity: 'epic' }, { id: 'stormveil', rarity: 'epic' }];
const HEADS: (HeadPiece | null)[] = [null,
  { id: 'helm', kind: 'helm', rarity: 'rare' }, { id: 'hood', kind: 'hood', rarity: 'uncommon' }, { id: 'crown', kind: 'crown', rarity: 'epic' },
  { id: 'judgment', kind: 'helm', rarity: 'epic' }, { id: 'wrathbound', kind: 'helm', rarity: 'epic' }, { id: 'stormveil', kind: 'open', rarity: 'epic' }];
const MAINS: (GearPiece | null)[] = [{ id: 'sword', rarity: 'rare' }, { id: 'staff', rarity: 'epic' }, null];
const OFFS: (GearPiece | null)[] = [null, { id: 'shield', rarity: 'uncommon', dye: 'azure' }];
const HAIRS = Object.keys(HAIR_COLORS);

const st = { chest: 0, head: 0, main: 0, off: 0, hairLen: 0, hairCol: 1, beard: 1, anim: 0 };
const char = (): Character => ({
  appearance: { hairLength: (['short', 'long'] as const)[st.hairLen], hairColor: HAIRS[st.hairCol], beard: (['none', 'short', 'long'] as const)[st.beard] },
  equipment: { chest: CHESTS[st.chest], head: HEADS[st.head], mainHand: MAINS[st.main], offHand: OFFS[st.off] },
});

let frames = baker.bake(char());
const hero = new AnimatedSprite(CharacterBaker.slice(frames, 'idle'));
hero.anchor.set(0.5, 60 / CELL); hero.position.set(W / 2, 118); hero.scale.set(2); // integer scale keeps pixels square
// Essence aura (armor with an ESSENCE color): pulsing additive halo + drifting motes.
const glow = new AnimatedSprite([Texture.EMPTY]);
glow.anchor.copyFrom(hero.anchor); glow.position.copyFrom(hero.position); glow.scale.copyFrom(hero.scale);
glow.blendMode = 'add'; glow.visible = false;
const motesLayer = new Container(); app.stage.addChild(glow, hero, motesLayer);
let motes: Motes | null = null;
let glowFrames: Texture[] = [];
// Glow comes from the armor only (not head/skin): one texture per baked frame index.
function chestFrames(id: string): Texture[] {
  const tex = sprites.get(`chest/${id}`)!;
  const strip = tex.width >= frames.length * CELL;
  return frames.map((_, i) => strip ? new Texture({ source: tex.source, frame: new Rectangle(i * CELL, 0, CELL, CELL) }) : tex);
}
function applyEssence() {
  const id = CHESTS[st.chest]?.id ?? '';
  const color = ESSENCE[id];
  glowFrames.forEach(t => t.destroy(true)); glowFrames = [];
  motes?.destroy({ children: true }); motes = null; glow.visible = false;
  if (color === undefined) return;
  glowFrames = bakeGlow(app.renderer, chestFrames(id), color);
  glow.visible = true; motes = new Motes(color); motesLayer.addChild(motes);
}
let time = 0;
app.ticker.add(t => {
  if (!glow.visible) return;
  time += t.deltaMS;
  const a = ANIMS[st.anim];
  const start = ANIMS.slice(0, st.anim).reduce((n, x) => n + x.frames, 0);
  glow.texture = glowFrames[start + hero.currentFrame] ?? Texture.EMPTY;
  glow.alpha = 0.45 + 0.25 * Math.sin(time / 600);
  void a;
  motes?.tick(t.deltaMS, hero.x - 14, hero.y - 100, 28, 96);
});

function playAnim() {
  const a = ANIMS[st.anim];
  hero.textures = CharacterBaker.slice(frames, a.name as AnimName);
  hero.animationSpeed = a.fps / 60; hero.loop = a.loop; hero.gotoAndPlay(0);
}
function refresh() { frames = baker.bake(char()); playAnim(); applyEssence(); crowd.visible && fillCrowd(); }
playAnim(); applyEssence();

// ---- stress test: many baked heroes ----
const crowd = new Container(); crowd.visible = false; app.stage.addChild(crowd);
function fillCrowd() {
  crowd.removeChildren().forEach(c => c.destroy());
  for (let i = 0; i < 200; i++) {
    const s = new AnimatedSprite(CharacterBaker.slice(frames, 'run'));
    s.anchor.set(0.5, 1); s.position.set(Math.random() * W, 60 + Math.random() * 90);
    s.animationSpeed = 10 / 60; s.gotoAndPlay(Math.floor(Math.random() * 6)); crowd.addChild(s);
  }
}

const fps = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 8, fill: 0xe8dcc0 } });
fps.position.set(2, 2); app.stage.addChild(fps);
let acc = 0;
app.ticker.add(t => { if ((acc += t.deltaMS) > 500) { acc = 0; fps.text = `${Math.round(app.ticker.FPS)} fps`; } });

// ---- buttons ----
const panel = document.getElementById('panel')!;
const label = (n: string, v: string) => `${n}: ${v}`;
function btn(name: string, get: () => string, next: () => void, full = false) {
  const b = document.createElement('button'); if (full) b.className = 'full';
  const sync = () => (b.textContent = label(name, get()));
  b.onclick = () => { next(); sync(); refresh(); };
  sync(); panel.appendChild(b);
}
const cyc = (k: keyof typeof st, n: number) => () => { st[k] = (st[k] + 1) % n; };
const gearName = (g: GearPiece | null) => (g ? `${g.id} (${g.rarity})` : 'none');
btn('Chest', () => gearName(CHESTS[st.chest]), cyc('chest', CHESTS.length));
btn('Head', () => gearName(HEADS[st.head]), cyc('head', HEADS.length));
btn('Main hand', () => gearName(MAINS[st.main]), cyc('main', MAINS.length));
btn('Off hand', () => gearName(OFFS[st.off]), cyc('off', OFFS.length));
btn('Hair', () => (['short', 'long'] as const)[st.hairLen], cyc('hairLen', 2));
btn('Hair color', () => HAIRS[st.hairCol], cyc('hairCol', HAIRS.length));
btn('Beard', () => (['none', 'short', 'long'] as const)[st.beard], cyc('beard', 3));
btn('Anim', () => ANIMS[st.anim].name, cyc('anim', ANIMS.length));
btn('Stress test', () => (crowd.visible ? '200 heroes' : 'off'), () => { crowd.visible = !crowd.visible; hero.visible = !crowd.visible; }, true);
void RARITIES;
