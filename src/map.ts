import { AnimatedSprite, Application, Assets, Container, Sprite, Text, Texture, TextureSource } from 'pixi.js';
import { CharacterBaker } from './character/baker';
import { ANIMS, AnimName, CELL, FEET_Y } from './character/anims';
import { Character } from './character/types';
import { TEST_ZONE, TILE, bakeZone, dummy, find, solid } from './world/tilemap';

TextureSource.defaultOptions.scaleMode = 'nearest';

// Virtual resolution: ~300 px across, scaled by a whole number so pixels stay square.
const app = new Application();
await app.init({ background: 0x0e1116, antialias: false, resolution: 1, resizeTo: window });
document.body.prepend(app.canvas);
let SCALE = 3;
function fit() { SCALE = Math.max(2, Math.round(Math.min(innerWidth / 200, innerHeight / 300))); world.scale.set(SCALE); }

const SPRITES = ['body/human', 'chest/judgment', 'chest/wrathbound', 'chest/judgment_nohead', 'chest/wrathbound_nohead',
  'headCover/judgment', 'headCover/wrathbound', 'headCover/judgment_tilt', 'headCover/wrathbound_tilt',
  'stances/1h_shield_melee', 'stances/1h_shield_melee_judgment', 'stances/1h_shield_melee_judgment_nohead',
  'stances/2h_melee', 'stances/2h_melee_wrathbound', 'stances/2h_melee_wrathbound_nohead', 'stances/staff_cast', 'chest/stormveil', 'chest/stormveil_nohead', 'stances/staff_cast_stormveil', 'stances/staff_cast_stormveil_nohead', 'headCover/stormveil', 'headCover/judgment_1h_shield_melee', 'headCover/wrathbound_1h_shield_melee', 'headCover/stormveil_1h_shield_melee'];
const sprites = new Map<string, Texture>();
for (const k of SPRITES) { try { sprites.set(k, await Assets.load<Texture>(`sprites/${k}.png`)); } catch { /* missing art */ } }
const baker = new CharacterBaker(app.renderer, sprites);

// The three launch characters (Sorcerer stays bare until Stormveil Regalia lands).
const look = { appearance: { hairLength: 'short', hairColor: 'brown', beard: 'none' } } as const;
const CLASSES: { name: string; c: Character }[] = [
  { name: 'Templar', c: { ...look, stance: '1h_shield', equipment: { chest: { id: 'judgment', rarity: 'epic' }, head: { id: 'judgment', kind: 'helm', rarity: 'epic' }, mainHand: { id: 'sword', rarity: 'rare' }, offHand: { id: 'shield', rarity: 'rare', dye: 'gold' } } } },
  { name: 'Warrior', c: { ...look, stance: '2h', equipment: { chest: { id: 'wrathbound', rarity: 'epic' }, head: { id: 'wrathbound', kind: 'helm', rarity: 'epic' }, mainHand: { id: 'sword', rarity: 'epic' }, offHand: null } } },
  { name: 'Sorcerer', c: { ...look, stance: 'staff', equipment: { chest: { id: 'stormveil', rarity: 'epic' }, head: { id: 'stormveil', kind: 'open', rarity: 'epic' }, mainHand: { id: 'staff', rarity: 'epic' }, offHand: null } } },
];

// ---- world ----
const world = new Container(); app.stage.addChild(world);
const zone = bakeZone(app.renderer);
world.addChild(new Sprite(zone.texture));
const actors = new Container(); actors.sortableChildren = true; world.addChild(actors);
fit(); addEventListener('resize', fit);

const dummies = [...find(TEST_ZONE, 'D')].map(p => { const d = dummy(); d.position.set(p.x, p.y + 6); d.zIndex = d.y; actors.addChild(d); return { d, wobble: 0 }; });
const spawn = find(TEST_ZONE, 'S')[0];

let cls = 0; let frames = baker.bake(CLASSES[cls].c);
const hero = new AnimatedSprite(CharacterBaker.slice(frames, 'idle'));
hero.anchor.set(0.5, FEET_Y / CELL); hero.position.set(spawn.x, spawn.y); actors.addChild(hero);
let anim: AnimName = 'idle'; let busy = false; let facing = 1;
function play(a: AnimName) {
  const d = ANIMS.find(x => x.name === a)!; anim = a;
  hero.textures = CharacterBaker.slice(frames, a); hero.animationSpeed = d.fps / 60; hero.loop = d.loop; hero.gotoAndPlay(0);
}
play('idle');
hero.onComplete = () => { busy = false; play('idle'); };

// ---- input: WASD/arrows + touch stick ----
const keys = new Set<string>();
addEventListener('keydown', e => { if (e.key === ' ') e.preventDefault(); keys.add(e.key.toLowerCase()); if (e.key === ' ') attack(); if (e.key.toLowerCase() === 'e') cast(); });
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
  for (const t of dummies) { const dx = t.d.x - hero.x, dy = t.d.y - hero.y; if (Math.sign(dx) === facing && Math.abs(dx) < 30 && Math.abs(dy) < 14) t.wobble = 1; }
}
function cast() { if (busy) return; busy = true; play('cast'); }

// ---- class picker ----
const ui = document.getElementById('ui')!;
CLASSES.forEach((k, i) => {
  const b = document.createElement('button'); b.textContent = k.name; if (i === cls) b.className = 'on';
  b.onclick = () => { b.blur(); cls = i; frames = baker.bake(k.c); busy = false; play('idle'); Array.from(ui.children).forEach((x, j) => (x.className = j === i ? 'on' : '')); };
  ui.appendChild(b);
});
const fps = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 12, fill: 0xe8dcc0 } }); fps.position.set(8, innerHeight - 20);
app.stage.addChild(fps);

// ---- fixed-timestep simulation ----
const SPEED = 62, STEP = 1000 / 60; let acc = 0, facc = 0;
const blocked = (x: number, y: number) => {
  for (const [ox, oy] of [[-5, -2], [5, -2], [-5, 2], [5, 2]]) {
    const tx = Math.floor((x + ox) / TILE), ty = Math.floor((y + oy) / TILE);
    if (solid(TEST_ZONE[ty]?.[tx] ?? '#')) return true;
  }
  return dummies.some(t => Math.abs(t.d.x - x) < 6 && Math.abs(t.d.y - y) < 4);
};
function step() {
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
  for (const t of dummies) { t.wobble *= 0.9; t.d.rotation = Math.sin(t.wobble * 20) * t.wobble * 0.25; }
}
app.ticker.add(t => {
  acc += t.deltaMS; while (acc >= STEP) { step(); acc -= STEP; }
  // camera: follow hero, clamp to map, snap to whole pixels
  const vw = app.screen.width / SCALE, vh = app.screen.height / SCALE;
  const cx = Math.max(0, Math.min(zone.w * TILE - vw, hero.x - vw / 2)), cy = Math.max(0, Math.min(zone.h * TILE - vh, hero.y - 20 - vh / 2));
  world.position.set(-Math.round(cx) * SCALE, -Math.round(cy) * SCALE);
  if ((facc += t.deltaMS) > 500) { facc = 0; fps.text = `${Math.round(app.ticker.FPS)} fps`; fps.y = app.screen.height - 20; }
});
