import { AnimatedSprite, Application, Assets, Container, Graphics, RenderTexture, Sprite, Text, Texture, TextureSource } from 'pixi.js';
import { Fx } from './fx/fx';
import { Target } from './combat/targets';
import { Ctx, SpellDef, TEMPLAR_SPELLS, canCast, castSpell, labKit, stepSpells } from './combat/spells';
import { THEMES } from './fx/fx';
import { iconURL } from './art/pixel';
import { CharacterBaker } from './character/baker';
import { ANIMS, AnimName, CELL, FEET_Y } from './character/anims';
import { Character } from './character/types';
import { TEST_ZONE, TILE, bakeZone, find, solid } from './world/tilemap';

TextureSource.defaultOptions.scaleMode = 'nearest';

// Virtual resolution: ~300 px across, scaled by a whole number so pixels stay square.
const app = new Application();
await app.init({ background: 0x0e1116, antialias: false, resolution: 1, resizeTo: window });
document.body.prepend(app.canvas);
let SCALE = 3;
// The world is rendered at native pixel resolution into rt, then shown scaled up: FX, rotations and particles stay true pixels.
let rt = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
const view = new Sprite(rt); app.stage.addChild(view);
const flashLayer = new Graphics(); flashLayer.blendMode = 'add'; app.stage.addChild(flashLayer);
function fit() {
  SCALE = Math.max(2, Math.round(Math.min(innerWidth / 200, innerHeight / 300)));
  rt.destroy(true); rt = RenderTexture.create({ width: Math.ceil(app.screen.width / SCALE), height: Math.ceil(app.screen.height / SCALE), scaleMode: 'nearest' });
  view.texture = rt; view.scale.set(SCALE);
}

const SPRITES = ['body/human', 'chest/judgment', 'chest/wrathbound', 'stances/1h_shield_melee', 'stances/1h_shield_melee_judgment', 'stances/2h_melee', 'stances/2h_melee_wrathbound', 'stances/staff_cast', 'chest/stormveil', 'stances/staff_cast_stormveil'];
const sprites = new Map<string, Texture>();
for (const k of SPRITES) { try { sprites.set(k, await Assets.load<Texture>(`sprites/${k}.png`)); } catch { /* missing art */ } }
const baker = new CharacterBaker(app.renderer, sprites);

// The three launch characters (Sorcerer stays bare until Stormveil Regalia lands).
const look = { appearance: { hairLength: 'short', hairColor: 'brown', beard: 'none' } } as const;
const CLASSES: { name: string; c: Character }[] = [
  { name: 'Templar', c: { ...look, stance: '1h_shield', equipment: { chest: { id: 'judgment', rarity: 'epic' }, head: null, mainHand: { id: 'sword', rarity: 'rare' }, offHand: { id: 'shield', rarity: 'rare', dye: 'gold' } } } },
  { name: 'Warrior', c: { ...look, stance: '2h', equipment: { chest: { id: 'wrathbound', rarity: 'epic' }, head: null, mainHand: { id: 'sword', rarity: 'epic' }, offHand: null } } },
  { name: 'Sorcerer', c: { ...look, stance: 'staff', equipment: { chest: { id: 'stormveil', rarity: 'epic' }, head: null, mainHand: { id: 'staff', rarity: 'epic' }, offHand: null } } },
];

// ---- world ----
const world = new Container();
const zone = bakeZone(app.renderer);
world.addChild(new Sprite(zone.texture));
const fx = new Fx();
world.addChild(fx.ground);
const actors = new Container(); actors.sortableChildren = true; world.addChild(actors);
world.addChild(fx.top);
fit(); addEventListener('resize', () => setTimeout(fit, 50));

const spawn = find(TEST_ZONE, 'S')[0];
// dummies from the map plus a pack near spawn to test bounces and AoE
const dummySpots = [...find(TEST_ZONE, 'D'), ...[[38, -8], [62, 10], [30, 26], [-36, 22], [-50, -6], [55, 36]].map(([dx, dy]) => ({ x: spawn.x + dx, y: spawn.y + dy }))];
const targets = dummySpots.map(p => { const t = new Target(p.x, p.y + 6); actors.addChild(t.view); return t; });

let cls = 0; let frames = baker.bake(CLASSES[cls].c);
let shieldIn = true;
const bakeHero = () => { const c = CLASSES[cls].c; frames = baker.bake(shieldIn ? c : { ...c, equipment: { ...c.equipment, offHand: null } }); };
const hero = new AnimatedSprite(CharacterBaker.slice(frames, 'idle'));
hero.anchor.set(0.5, FEET_Y / CELL); hero.position.set(spawn.x, spawn.y); actors.addChild(hero);
let anim: AnimName = 'idle'; let busy = false; let facing = 1;
function play(a: AnimName) {
  const d = ANIMS.find(x => x.name === a)!; anim = a;
  hero.textures = CharacterBaker.slice(frames, a); hero.animationSpeed = d.fps / 60; hero.loop = d.loop; hero.gotoAndPlay(0);
}
play('idle');
hero.onComplete = () => { busy = false; play('idle'); };
function setShield(inHand: boolean) {
  shieldIn = inHand; bakeHero();
  const f = hero.currentFrame, playing = hero.playing; hero.textures = CharacterBaker.slice(frames, anim);
  if (playing) hero.gotoAndPlay(Math.min(f, hero.totalFrames - 1)); else hero.gotoAndStop(Math.min(f, hero.totalFrames - 1));
}

// ---- input: WASD/arrows + touch stick ----
const keys = new Set<string>();
addEventListener('keydown', e => { if (e.key === ' ') e.preventDefault(); keys.add(e.key.toLowerCase()); if (e.key === ' ') attack(); if (e.key.toLowerCase() === 'e') cast(); const n = '12345678'.indexOf(e.key); if (n >= 0) useSkill(n); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
const stick = document.getElementById('stick')!, knob = document.getElementById('knob')!;
const touch = { x: 0, y: 0, id: -1 };
function stickMove(e: PointerEvent) {
  const r = stick.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const m = Math.hypot(dx, dy), max = r.width / 2; if (m > max) { dx *= max / m; dy *= max / m; }
  touch.x = dx / max; touch.y = dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`;
}
stick.addEventListener('pointerdown', e => { touch.id = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e); });
stick.addEventListener('pointermove', e => e.pointerId === touch.id && stickMove(e));
const release = () => { touch.id = -1; touch.x = touch.y = 0; knob.style.transform = ''; };
stick.addEventListener('pointerup', release); stick.addEventListener('pointercancel', release);
document.getElementById('atk')!.onpointerdown = attack;
document.getElementById('cast')!.onpointerdown = cast;

function attack() {
  if (busy || hero.visible === false) return; busy = true; play('melee');
  pending.push({ at: 0.22, run: () => { for (const t of targets) { const dx = t.x - hero.x, dy = t.y - hero.y; if (t.alive && Math.sign(dx) === facing && Math.abs(dx) < 30 && Math.abs(dy) < 14) { const crit = Math.random() < 0.2; t.hit(fx, Math.round((20 + Math.random() * 6) * (crit ? 1.8 : 1)), crit, hero.x, hero.y, 3); fx.burst(t.x - facing * 4, t.cy, 8, 80, { size: 1 }); fx.kick(crit ? 2 : 1, crit ? 45 : 25); } } } });
}
// ---- skills ----
const pending: { at: number; run: () => void }[] = [];
let frozen = false;
const caster = { x: 0, y: 0, facing: 1 };
const ctx: Ctx = { fx, targets, caster, actors, setShield };
let kit: SpellDef[] = []; const cds: number[] = [];
const skillsEl = document.getElementById('skills')!;
function setKit(k: SpellDef[], tint?: number) {
  kit = k; cds.length = 0; skillsEl.innerHTML = ''; skillsEl.className = tint === undefined ? '' : 'lab';
  k.forEach((sp, i) => {
    cds[i] = 0;
    const b = document.createElement('button'); b.className = 'skill'; b.id = `sk${i}`; b.title = sp.name;
    b.innerHTML = `<img src="${iconURL(sp.icon, 3, tint)}"><span class="cd"></span><small>${sp.name}</small>`;
    b.onpointerdown = e => { e.preventDefault(); useSkill(i); }; skillsEl.appendChild(b);
  });
  document.getElementById('cast')!.style.display = k.length ? 'none' : '';
}
function useSkill(i: number) {
  const sp = kit[i]; if (!sp || busy || cds[i] > 0) return;
  caster.x = hero.x; caster.y = hero.y; caster.facing = facing;
  if (!canCast(ctx, sp, shieldIn)) return;
  busy = true; cds[i] = sp.cooldown; play(sp.anim);
  pending.push({ at: sp.delay, run: () => { caster.x = hero.x; caster.y = hero.y; caster.facing = facing; castSpell(ctx, sp); } });
}
function cast() { if (busy) return; busy = true; play('cast'); }

// ---- class picker ----
const ui = document.getElementById('ui')!;
const elems = document.getElementById('elems')!;
let theme = 'fire';
function showLab(on: boolean) {
  elems.innerHTML = ''; elems.style.display = on ? 'flex' : 'none'; if (!on) return;
  for (const th of Object.values(THEMES)) {
    const b = document.createElement('button'); b.textContent = th.name; b.style.borderColor = '#' + th.gold.toString(16).padStart(6, '0'); if (th.id === theme) b.className = 'on';
    b.onclick = () => { b.blur(); theme = th.id; setKit(labKit(theme), th.gold); Array.from(elems.children).forEach(x => (x.className = x === b ? 'on' : '')); };
    elems.appendChild(b);
  }
  setKit(labKit(theme), THEMES[theme].gold);
}
CLASSES.push({ name: 'Spell Lab', c: CLASSES[2].c });
CLASSES.forEach((k, i) => {
  const b = document.createElement('button'); b.textContent = k.name; if (i === cls) b.className = 'on';
  b.onclick = () => { b.blur(); cls = i; shieldIn = true; bakeHero(); busy = false; play('idle'); setKit(i === 0 ? TEMPLAR_SPELLS : []); showLab(i === 3); Array.from(ui.children).forEach((x, j) => (x.className = j === i ? 'on' : '')); };
  ui.appendChild(b);
});
setKit(TEMPLAR_SPELLS);
const fps = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 12, fill: 0xe8dcc0 } }); fps.position.set(8, innerHeight - 20);
app.stage.addChild(fps);

// ---- fixed-timestep simulation ----
const SPEED = 62, STEP = 1000 / 60; let acc = 0, facc = 0;
const blocked = (x: number, y: number) => {
  for (const [ox, oy] of [[-5, -2], [5, -2], [-5, 2], [5, 2]]) {
    const tx = Math.floor((x + ox) / TILE), ty = Math.floor((y + oy) / TILE);
    if (solid(TEST_ZONE[ty]?.[tx] ?? '#')) return true;
  }
  return targets.some(t => t.alive && Math.abs(t.x - x) < 6 && Math.abs(t.y - y) < 4);
};
function step() {
  const dt = 1 / 60;
  if (!fx.step(dt)) { if (hero.playing) { hero.stop(); frozen = true; } return; }
  if (frozen) { frozen = false; if (!hero.loop && hero.currentFrame >= hero.totalFrames - 1) hero.onComplete?.(); else hero.play(); }
  for (let i = pending.length - 1; i >= 0; i--) { pending[i].at -= dt; if (pending[i].at <= 0) { const p = pending.splice(i, 1)[0]; p.run(); } }
  caster.x = hero.x; caster.y = hero.y; caster.facing = facing;
  stepSpells(dt);
  for (const t of targets) t.step(dt);
  kit.forEach((sp, i) => { if (cds[i] > 0) cds[i] = Math.max(0, cds[i] - dt); const el = document.querySelector<HTMLElement>(`#sk${i} .cd`); if (el) el.style.background = cds[i] > 0 ? `conic-gradient(#0e1116cc ${(cds[i] / sp.cooldown) * 360}deg, transparent 0)` : 'transparent'; });
  let mx = touch.x, my = touch.y;
  if (keys.has('a') || keys.has('arrowleft')) mx = -1; if (keys.has('d') || keys.has('arrowright')) mx = 1;
  if (keys.has('w') || keys.has('arrowup')) my = -1; if (keys.has('s') || keys.has('arrowdown')) my = 1;
  const m = Math.hypot(mx, my), moving = m > 0.2 && !busy;
  if (moving) {
    const v = (SPEED / 60) * Math.min(1, m) / m;
    const nx = hero.x + mx * v, ny = hero.y + my * v * 0.8;
    if (!blocked(nx, hero.y)) hero.x = nx; if (!blocked(hero.x, ny)) hero.y = ny;
    if (Math.abs(mx) > 0.15) facing = Math.sign(mx);
  }
  if (!busy) { if (moving && anim !== 'run') play('run'); if (!moving && anim !== 'idle') play('idle'); }
  hero.scale.x = facing; hero.zIndex = hero.y;
}
app.ticker.add(t => {
  acc += t.deltaMS; while (acc >= STEP) { step(); acc -= STEP; }
  // camera: follow hero, clamp to map, snap to whole pixels
  const vw = rt.width, vh = rt.height;
  const cx = Math.max(0, Math.min(zone.w * TILE - vw, hero.x - vw / 2)), cy = Math.max(0, Math.min(zone.h * TILE - vh, hero.y - 20 - vh / 2));
  world.position.set(-Math.round(cx) + fx.shakeX, -Math.round(cy) + fx.shakeY);
  app.renderer.render({ container: world, target: rt, clear: true });
  flashLayer.clear(); if (fx.flash > 0.03) flashLayer.rect(0, 0, app.screen.width, app.screen.height).fill({ color: 0xfff0c0, alpha: fx.flash * 0.35 });
  if ((facc += t.deltaMS) > 500) { facc = 0; fps.text = `${Math.round(app.ticker.FPS)} fps`; fps.y = app.screen.height - 20; }
});
