import { Lighting } from './fx/lighting';
import { AnimatedSprite, Application, Assets, Container, Graphics, RenderTexture, Sprite, Texture, TextureSource } from 'pixi.js';
import { Fx, HOLY } from './fx/fx';
import { Ctx, SpellDef, TEMPLAR_SPELLS, canCast, castSpell, liveZones, onKill, stepSpells } from './combat/spells';
import { OutlineLayer } from './fx/outline';
import { JUDGE } from './combat/targets';
import { iconURL } from './art/pixel';
import { CharacterBaker } from './character/baker';
import { ANIMS, AnimName, CELL, FEET_Y } from './character/anims';
import { Character } from './character/types';
import { TILE } from './world/tilemap';
import { loadMap, stepFlames } from './world/vigilMap';
import { Npcs, type Npc } from './world/npcs';
import { loadProfile, saveProfile, goTo } from './game/profile';
/** Instance: ?map=town (Emberhold hub, default) or a timed run map (?map=vigil). */
const MAP_ID = new URLSearchParams(location.search).get('map') ?? 'town';
const TOWN = MAP_ID === 'town';
const profile = loadProfile();
if (TOWN) document.body.classList.add('town');
import { Minimap } from './ui/minimap';
import { ART_SLOTS, BASE_STATS, BOSSES, CARDS, Card, ENEMIES, Stats, eliteOf, xpNeed } from './game/data';
import { Objectives } from './world/objectives';
import { art, loadArt, loadAtlas } from './game/assets';
import { Enemy, Horde } from './game/enemies';

TextureSource.defaultOptions.scaleMode = 'nearest';
const app = new Application();
await app.init({ background: 0x0e1116, antialias: false, resolution: Math.min(3, devicePixelRatio || 1), autoDensity: true, resizeTo: window });
document.body.prepend(app.canvas);
let SCALE = 3;
let rt = RenderTexture.create({ width: 8, height: 8, scaleMode: 'nearest' });
const view = new Sprite(rt); app.stage.addChild(view);

const flashLayer = new Graphics(); flashLayer.blendMode = 'add'; app.stage.addChild(flashLayer);
// Edge warnings (screen space): heavies, empowered mobs (later elites, bosses, projectiles). Trash never gets one.
const edgeLayer = new Container(); app.stage.addChild(edgeLayer);
const pointerTex = await Assets.load<Texture>('ui/pointer.png'); pointerTex.source.scaleMode = 'nearest';
const pointers = Array.from({ length: 6 }, () => { const p = new Sprite(pointerTex); p.anchor.set(0.5); p.visible = false; edgeLayer.addChild(p); return p; });
/** Camera zoom. BASE shows ~240 world px across a phone (was ~206). Near a point of interest it eases out to
 *  POI_ZOOM x BASE and drifts toward it by at most PULL_MAX px. ~90% of play it sits dead on the hero. */
/** Scale pass (Zane 2026-12-31, 'a bit of both'): hero drawn at 85% (57 -> ~48 px), world props at 125%. */
const HERO_SCALE = 0.85;
const CAM = { viewW: 280, viewH: 520, poiZoom: 0.9, pullMax: 36, pullFrac: 0.18, objR: 230, eliteR: 190, ease: 1.6 };
let BASE = 2, zoom = 2, camZ = 1, pullX = 0, pullY = 0;
function fit() {
  BASE = Math.max(1.25, Math.min(innerWidth / CAM.viewW, innerHeight / CAM.viewH)); SCALE = BASE;
  // render texture sized for the widest zoom, so zooming never reallocates
  rt.destroy(true); rt = RenderTexture.create({ width: Math.ceil(app.screen.width / (BASE * CAM.poiZoom)) + 4, height: Math.ceil(app.screen.height / (BASE * CAM.poiZoom)) + 4, scaleMode: 'nearest' });
  view.texture = rt;
}

const SPRITES = ['body/human', 'chest/judgment', 'stances/1h_shield_melee', 'stances/1h_shield_melee_judgment'];
const sprites = new Map<string, Texture>();
for (const k of SPRITES) { try { sprites.set(k, await Assets.load<Texture>(`sprites/${k}.png`)); } catch { /* missing */ } }
await loadArt(ART_SLOTS); if (!TOWN) await loadAtlas();
const baker = new CharacterBaker(app.renderer, sprites);
const TEMPLAR: Character = { appearance: { hairLength: 'short', hairColor: 'brown', beard: 'none' }, stance: '1h_shield', equipment: { chest: { id: 'judgment', rarity: 'epic' }, head: null, mainHand: { id: 'sword', rarity: 'rare' }, offHand: { id: 'shield', rarity: 'rare', dye: 'gold' } } };

// ---- world ----
const world = new Container();
const fx = new Fx(); world.addChild(fx.ground);
const light = new Lighting();
const actors = new Container(); actors.sortableChildren = true; world.addChild(actors);
world.addChild(light.view);
// Unlit readability layers (spec 9.2): above the light map, below spell FX and damage numbers.
const poiLine = new OutlineLayer(0xd8b070, 0.6), eliteLine = { emp: new OutlineLayer(0xff8a2a), elite: new OutlineLayer(0x6ae0ff), boss: new OutlineLayer(0xff3a3a) }, heroLine = new OutlineLayer(0xffc060, 0.75);
const pipLayer = new Container();
world.addChild(poiLine.view, eliteLine.emp.view, eliteLine.elite.view, eliteLine.boss.view, heroLine.view, pipLayer);
world.addChild(fx.top);
const map = await loadMap(MAP_ID, actors, light);
if (map.def.ambient) light.ambient = parseInt(map.def.ambient);
const npcs = await Npcs.load(map.def.npcs ?? [], actors, pipLayer); world.addChildAt(map.ground, 0);
const zone = { w: map.def.w, h: map.def.h };
const mmImg = new Image(); mmImg.src = `maps/${MAP_ID}/minimap.png`; await mmImg.decode();
const minimap = new Minimap(map, mmImg);
fit(); addEventListener('resize', () => setTimeout(fit, 50));
// Swarms: cap screen shake and hitstop so a hundred hits don't freeze the game.
const rawKick = fx.kick.bind(fx); let kickBudget = 0;
fx.kick = (s: number, h = 0, f = 0) => { const allowStop = kickBudget <= 0 && h >= 50; if (allowStop) kickBudget = 0.25; rawKick(Math.min(s, 3), allowStop ? Math.min(h, 70) : 0, f); };

const spawn = map.def.spawn;
// Spell glows light up the world (and the hero/enemies) for a moment.
const rawGlow = fx.glow.bind(fx);
fx.glow = (x, y, r, c, a = 1, layer = 'top', life = 0) => { if (light.lights.length < 60) light.add({ x, y, color: c, radius: Math.max(24, r * 1.8), power: Math.min(1, a), ttl: Math.max(0.15, life || 0.25) }); return rawGlow(x, y, r, c, a, layer, life); };
const heroLight = light.add({ x: 0, y: 0, color: 0x7a6a54, radius: 84, power: 0.9 });
// Warm foot glow (~38 px) so the hero never sinks into a dark horde.
const footGlow = new Graphics(); footGlow.blendMode = 'add';
for (const [rx, a] of [[19, 0.07], [14, 0.08], [9, 0.1]] as const) footGlow.ellipse(0, 0, rx, Math.round(rx * 0.45)).fill({ color: 0xffa040, alpha: a });
fx.ground.addChild(footGlow);
const tileSolid = (x: number, y: number) => map.solidAt(x, y);
const blocked = (x: number, y: number) => { for (const [ox, oy] of [[-4, -2], [4, -2], [-4, 2], [4, 2]]) if (tileSolid(x + ox, y + oy)) return true; return false; };

// ---- hero ----
let shieldIn = true; let frames = baker.bake(TEMPLAR);
const bakeHero = () => { frames = baker.bake(shieldIn ? TEMPLAR : { ...TEMPLAR, equipment: { ...TEMPLAR.equipment, offHand: null } }); };
const hero = new AnimatedSprite(CharacterBaker.slice(frames, 'idle'));
hero.anchor.set(0.5, FEET_Y / CELL); actors.addChild(hero);
let anim: AnimName = 'idle'; let busy = false; let facing = 1;
function play(a: AnimName) { const d = ANIMS.find(x => x.name === a)!; anim = a; hero.textures = CharacterBaker.slice(frames, a); hero.animationSpeed = d.fps / 60; hero.loop = d.loop; hero.gotoAndPlay(0); }
hero.onComplete = () => { busy = false; play('idle'); };
function setShield(inHand: boolean) {
  shieldIn = inHand; bakeHero(); const f = hero.currentFrame, playing = hero.playing; hero.textures = CharacterBaker.slice(frames, anim);
  if (playing) hero.gotoAndPlay(Math.min(f, hero.totalFrames - 1)); else hero.gotoAndStop(Math.min(f, hero.totalFrames - 1));
}

// ---- run state ----
const S: Stats = { ...BASE_STATS };
let kit: SpellDef[] = []; const cds: number[] = []; const picks = new Map<string, number>();
let time = 0, kills = 0, lvl = 1, xp = 0, iframes = 0, atkT = 0, spawnT = 0, paused = false, over = false, pendingLevels = 0;
const pending: { at: number; run: () => void }[] = [];
let objs: Objectives | undefined; let runGold = 0;
const horde = new Horde(160, actors, e => { if (e.def.tier === 'boss') { objs?.bossDied(e); bossBar(); } kills++; dropGem(e.x, e.y, Math.round(e.def.xp * (e.empowered ? 2.5 : 1))); onKill(e.x, e.y); maybeVial(e); });
const caster = { x: 0, y: 0, facing: 1 };
// Vengeful Aegis: catching the returning shield shaves time off Verdict.
const ctx: Ctx = { fx, targets: horde.list, caster, actors, setShield: (inHand: boolean) => {
  setShield(inHand); if (inHand && S.aegisCatch > 0) { const i = kit.findIndex(k => k.id === 'verdict'); if (i >= 0) cds[i] = Math.max(0, cds[i] - S.aegisCatch); }
} };

// ---- sustain (spec 9.1): Ember-Drops, lit braziers, flask ----
type Vial = { s: Sprite; x: number; y: number; on: boolean; pull: boolean; l?: import('./fx/lighting').Light };
const vials: Vial[] = Array.from({ length: 24 }, () => { const s = new Sprite(art('pickups/ember_vial').frames[0]); s.anchor.set(0.5, 1); s.visible = false; actors.addChild(s); return { s, x: 0, y: 0, on: false, pull: false }; });
function maybeVial(e: Enemy) {
  const heavy = e.def.mass >= 2 || e.empowered; if (Math.random() >= (heavy ? 0.1 : 0.04) + S.vialChance) return;
  const v = vials.find(v => !v.on); if (!v) return; Object.assign(v, { x: e.x, y: e.y, on: true, pull: false }); v.s.visible = true;
  v.l = light.add({ x: e.x, y: e.y - 6, color: 0xff4a3a, radius: 20, power: 0.9, flicker: 2 });
}
/** Flask (doc 01 6.1): 2 charges, each refills in 20 s one at a time (twice as fast inside a lit brazier),
 *  a sip heals 40% max HP over 1 s, 2 s lockout between sips. Charges and timings are data for the Hearth later. */
const FLASK = { refill: 20, lockout: 2, heal: 0.4, healTime: 1 };
const flask = { charges: 2, max: 2, cd: 0, refill: 0, hot: 0 };
let brazHeal = 0, brazCd = 0, healAcc = 0, calmT = 0, wasInGround = false, strideT = 0, inBrazier = false;
function heal(n: number) { const before = S.hp; S.hp = Math.min(S.maxHp, S.hp + n); const got = S.hp - before; if (got > 0) { healAcc += got; } return got; }
function resetSustain() {
  for (const v of vials) { v.on = false; v.s.visible = false; if (v.l) light.remove(v.l); v.l = undefined; }
  flask.charges = flask.max; flask.cd = flask.refill = flask.hot = 0; brazHeal = brazCd = healAcc = calmT = strideT = 0; wasInGround = false; flaskUI();
}
function flaskUI() {
  const b = document.getElementById('flask'); if (!b) return;
  b.classList.toggle('empty', flask.charges <= 0); b.classList.toggle('lock', flask.cd > 0); (b.querySelector('b') as HTMLElement).textContent = `${flask.charges}`;
  // radial sweep = the charge currently refilling
  const f = flask.charges < flask.max ? 1 - flask.refill / FLASK.refill : 0;
  (b.querySelector('.cd') as HTMLElement).style.background = f > 0 ? `conic-gradient(#0e1116cc ${f * 360}deg, transparent 0)` : '';
}
function drinkFlask() {
  if (paused || over || flask.charges <= 0 || flask.cd > 0 || S.hp >= S.maxHp) return;
  flask.charges--; flask.cd = FLASK.lockout; flask.hot = FLASK.healTime;
  fx.ring(hero.x, hero.y, 4, 24, 0.35, 0xff8a7a, 2); fx.burst(hero.x, hero.y - 20, 12, 50, { ramp: [0xffe0d0, 0xff6a5a, 0xa82828], vy: -30, life: 0.5, size: 2, size1: 1 }); flaskUI();
}
function stepFlask(dt: number) {
  if (flask.hot > 0) { const d = Math.min(dt, flask.hot); flask.hot -= d; heal(S.maxHp * FLASK.heal * d / FLASK.healTime); }
  flask.cd = Math.max(0, flask.cd - dt);
  if (flask.charges < flask.max) { flask.refill += dt * (inBrazier ? 2 : 1); if (flask.refill >= FLASK.refill) { flask.charges++; flask.refill = 0; fx.ring(hero.x, hero.y, 3, 14, 0.25, 0xff8a7a, 1); } }
  else flask.refill = 0;
}
document.getElementById('flask')!.onpointerdown = e => { e.preventDefault(); drinkFlask(); };
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'q') drinkFlask(); });

// ---- xp gems (pooled) ----
type Gem = { s: Sprite; x: number; y: number; v: number; on: boolean; pull: boolean };
const gems: Gem[] = Array.from({ length: 400 }, () => { const s = new Sprite(art('pickups/xp_gem').frames[0]); s.anchor.set(0.5, 1); s.visible = false; actors.addChild(s); return { s, x: 0, y: 0, v: 0, on: false, pull: false }; });
function dropGem(x: number, y: number, v: number) { const g = gems.find(g => !g.on) ?? gems[0]; Object.assign(g, { x, y, v, on: true, pull: false }); g.s.visible = true; g.s.scale.set(v >= 5 ? 1.6 : 1); }

// ---- player settings (device-local) ----
const settings = { numbers: true, shake: true, alwaysMax: true, ...(JSON.parse(localStorage.getItem('ae_settings') || '{}')) };
function saveSettings() { localStorage.setItem('ae_settings', JSON.stringify(settings)); }

// ---- input ----
/** Multi-touch taps: mobile browsers only turn a single-finger tap into a click, so a tap made while
 *  another finger holds the joystick never arrives. Every touch pointer is tracked by pointerId here;
 *  a short tap on anything with a click handler fires it directly, and the browser's own late click is dropped. */
{ const downs = new Map<number, { el: Element; x: number; y: number }>(); let fired: Element | null = null, firedAt = 0;
  const target = (t: EventTarget | null) => { for (let el = t as HTMLElement | null; el && el !== document.body; el = el.parentElement) if (el.onclick) return el; return null; };
  addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; const el = target(e.target); if (el) downs.set(e.pointerId, { el, x: e.clientX, y: e.clientY }); }, true);
  addEventListener('pointercancel', e => downs.delete(e.pointerId), true);
  addEventListener('pointerup', e => { const d = downs.get(e.pointerId); downs.delete(e.pointerId); if (!d) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14 || target(document.elementFromPoint(e.clientX, e.clientY)) !== d.el) return;
    fired = d.el; firedAt = performance.now(); (d.el as HTMLElement).click(); }, true);
  addEventListener('click', e => { if (e.isTrusted && fired && performance.now() - firedAt < 700 && target(e.target) === fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = null; } }, true);
}
const keys = new Set<string>();
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); const n = '1234'.indexOf(e.key); if (n >= 0) useSkill(n); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
const stick = document.getElementById('stick')!, knob = document.getElementById('knob')!;
const touch = { x: 0, y: 0, id: -1 };
function stickMove(e: PointerEvent) {
  const r = stick.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const m = Math.hypot(dx, dy), max = r.width / 2; if (m > max) { dx *= max / m; dy *= max / m; }
  touch.x = dx / max; touch.y = dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`;
}
stick.addEventListener('pointerdown', e => { stick.classList.add('held'); touch.id = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e); });
stick.addEventListener('pointermove', e => e.pointerId === touch.id && stickMove(e));
const release = () => { stick.classList.remove('held'); touch.id = -1; touch.x = touch.y = 0; knob.style.transform = ''; };
stick.addEventListener('pointerup', release); stick.addEventListener('pointercancel', release);

// ---- skills ----
const skillsEl = document.getElementById('skills')!;
/** Painted HD spell icons (UI_Pack_HD Batch_10); anything else falls back to the pixel icon. */
const HD_SPELL = new Set(['templar_strike', 'aegis_throw', 'verdict', 'hallowed_ground', 'hammerstorm', 'sunder_slam', 'sanctified_leap', 'spinning_maul', 'judged_earth', 'radiant_bolt', 'beacon_of_dawn', 'aegis_ward', 'starfall_prayer']);
function setKit(k: SpellDef[]) {
  kit = k; cds.length = 0; skillsEl.innerHTML = '';
  k.forEach((sp, i) => {
    cds[i] = 0; const b = document.createElement('button'); b.className = 'skill'; b.id = `sk${i}`;
    const hd = HD_SPELL.has(sp.id) ? `hd/spell_${sp.id}.webp` : iconURL(sp.icon, 3);
    b.innerHTML = `<img src="${hd}" alt=""><span class="cd"></span><em class="num"></em><small>${sp.name}</small>`;
    b.onpointerdown = e => { e.preventDefault(); useSkill(i); }; skillsEl.appendChild(b);
  });
}
const syncCaster = () => { caster.x = hero.x; caster.y = hero.y; caster.facing = facing; };
function useSkill(i: number) {
  const sp = kit[i]; if (!sp || busy || cds[i] > 0 || paused || over) return;
  aimAtNearest(); syncCaster(); if (!canCast(ctx, sp, shieldIn)) return;
  busy = true; cds[i] = sp.cooldown; play(sp.anim);
  pending.push({ at: sp.delay, run: () => { syncCaster(); castSpell(ctx, sp); } });
}
function nearestEnemy(range: number) { let b: Enemy | undefined, bd = range; for (const e of horde.list) if (e.on) { const d = Math.hypot(e.x - hero.x, (e.y - hero.y) * 1.25); if (d < bd) { bd = d; b = e; } } return b; }
function aimAtNearest() { const e = nearestEnemy(140); if (e && Math.abs(e.x - hero.x) > 2) facing = Math.sign(e.x - hero.x); }

// auto attack: holy sword arc on the nearest side
function autoAttack() {
  const e = nearestEnemy(34); if (!e) return false;
  facing = Math.sign(e.x - hero.x) || facing;
  if (!busy) { busy = true; play('melee'); }
  pending.push({ at: busy ? 0.12 : 0.2, run: () => {
    const X = hero.x + facing * 14, Y = hero.y - 12;
    for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.28; fx.emit({ x: hero.x + facing * Math.cos(a) * 18, y: Y + Math.sin(a) * 12, vx: facing * 20, life: 0.18, size: 2, size1: 1, ramp: [HOLY.white, HOLY.pale, HOLY.gold] }); }
    for (const t of horde.list) if (t.on && Math.abs(t.x - X) < 18 && Math.abs(t.y - hero.y) < 14) { const crit = Math.random() < 0.15; t.hit(fx, S.atkDmg * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1), crit, hero.x, hero.y, 2.5); }
  } });
  return true;
}

// ---- HUD ----
const $ = (id: string) => document.getElementById(id)!;
function hud() {
  $('hpf').style.width = `${(Math.max(0, S.hp) / S.maxHp) * 100}%`; $('hpt').textContent = `${Math.max(0, Math.ceil(S.hp))} / ${S.maxHp}`;
  $('xpf').style.width = `${(xp / xpNeed(lvl)) * 100}%`; $('lvl').textContent = `${lvl}`;
  objUI();
  const m = Math.floor(time / 60), s = Math.floor(time % 60); $('time').lastElementChild!.textContent = `${m}:${String(s).padStart(2, '0')}`; $('kills').lastElementChild!.textContent = `${kills}`;
}
/** Card frame by weight: synergy cards are epic, short-max cards rare, the rest common (cards carry no rarity in data yet). */
const cardRarity = (c: Card) => c.synergy ? 'epic' : c.max <= 2 ? 'rare' : 'common';
const CARD_ICON: Record<string, string> = Object.fromEntries(Object.entries({
  aegis_bounce: 'spell_aegis_throw', aegis_dmg: 'spell_aegis_throw', echo: 'spell_aegis_throw', vengeful: 'spell_aegis_throw',
  verdict_count: 'spell_verdict', verdict_cd: 'spell_verdict', judged_long: 'spell_verdict',
  ground_r: 'spell_hallowed_ground', ground_dmg: 'spell_hallowed_ground', pyre: 'spell_hallowed_ground', cstride: 'spell_hallowed_ground',
  storm_count: 'spell_hammerstorm', storm_dur: 'spell_hammerstorm', vigil_orbit: 'spell_hammerstorm',
  blade: 'spell_templar_strike', zeal: 'spellx_lightning_fist', fort: 'spellx_holy_armor', swift: 'spellx_winged_boot', strider: 'spellx_angel_wings',
  harvest: 'spellx_healing_hands', radiant: 'spell_radiant_bolt', spark: 'spellx_phoenix', magnet: 'spellx_ruby_amulet',
}).map(([k, v]) => [k, `hd/${v}.webp`]));
function offerCards() {
  paused = true; const pool = CARDS.filter(c => (picks.get(c.id) ?? 0) < c.max);
  const choice: Card[] = [];
  if (lvl % 3 === 0) { const syn = pool.filter(c => c.synergy); if (syn.length) { const c = syn[Math.floor(Math.random() * syn.length)]; choice.push(c); pool.splice(pool.indexOf(c), 1); } }
  while (choice.length < 3 && pool.length) choice.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  const box = $('cards'); box.innerHTML = `<h2 class="plq2 cz">Level ${lvl}</h2>`; box.style.display = 'flex';
  const row = document.createElement('div'); row.className = 'row3'; box.appendChild(row);
  for (const c of choice) {
    const b = document.createElement('button'); const n = picks.get(c.id) ?? 0;
    b.className = `card ${cardRarity(c)}`;
    const pips = Array.from({ length: c.max }, (_, k) => `<img src="hd/pip_${k < n ? 'full' : 'empty'}.webp" alt="">`).join('');
    b.innerHTML = `${c.synergy ? '<div class="syn">Synergy</div>' : ''}<img class="em" src="${CARD_ICON[c.id] ?? `ui/card_${c.id}.png`}" alt=""><div class="rk">${pips}</div><div class="nm">${c.name}</div><div class="tx">${c.text}</div>`;
    b.onclick = () => { c.apply(kit, S); picks.set(c.id, n + 1); box.style.display = 'none'; pendingLevels--; if (pendingLevels > 0) offerCards(); else paused = false; hud(); };
    row.appendChild(b);
  }
}
function gameOver() {
  over = true; const box = $('cards'); box.style.display = 'flex';
  const m = Math.floor(time / 60), s = Math.floor(time % 60);
  box.innerHTML = `<div class="banner def cz">You Fell</div><p class="num">Survived ${m}:${String(s).padStart(2, '0')} · ${kills} kills · Level ${lvl}</p>`;
  profile.runs++; profile.kills += kills; profile.best = Math.max(profile.best, Math.floor(time)); saveProfile(profile);
  const b = document.createElement('button'); b.className = 'hb2 pri'; b.textContent = 'Try again'; b.onclick = () => goTo(MAP_ID); box.appendChild(b);
  const home = document.createElement('button'); home.className = 'hb2'; home.textContent = 'Return to Emberhold'; home.onclick = () => goTo('town'); box.appendChild(home);
}
function reset() {
  horde.clear(); for (const g of gems) { g.on = false; g.s.visible = false; }
  Object.assign(S, BASE_STATS); JUDGE.amp = 1.1; resetSustain();
  time = kills = xp = atkT = spawnT = pendingLevels = 0; lvl = 1; iframes = 0; paused = over = false; picks.clear();
  setKit(structuredClone(TEMPLAR_SPELLS.map(s => ({ ...s, icon: s.icon }))) as SpellDef[]);
  hero.position.set(spawn.x, spawn.y); hero.alpha = 1; shieldIn = true; bakeHero(); busy = false; play('idle'); hud();
  hpx = hero.x; hpy = hero.y;
}

// ---- spawning ----
/** Horde director (spec): a threat budget per second that grows with time. Each enemy costs threat.
 *  Hard cap 75 alive; budget past the cap upgrades the next spawn into an Empowered mob. Anti-dead-air:
 *  fewer than 8 enemies on screen doubles the budget for 3 s. */
let budget = 0, surge = 0, overflow = 0;
const empCount = () => { let n = 0; for (const e of horde.list) if (e.on && e.empowered) n++; return n; };
function spawnTick(dt: number) {
  const m = time / 60, rate = 1.2 + 0.35 * m + 0.045 * m * m;
  const vw = rt.width, vh = rt.height; let onScreen = 0;
  for (const e of horde.list) if (e.on && Math.abs(e.x - hero.x) < vw / 2 && Math.abs(e.y - hero.y) < vh / 2) onScreen++;
  if (onScreen < 8 && surge <= 0 && time > 3) surge = 3;
  surge -= dt; budget += dt * rate * (surge > 0 ? 2 : 1) * (objs?.surge ? 2.2 : 1);
  const pool = ENEMIES.filter(e => time >= e.from), tot = pool.reduce((a, e) => a + e.weight, 0);
  for (let guard = 0; guard < 6; guard++) {
    let r = Math.random() * tot; let def = pool.find(e => (r -= e.weight) < 0) ?? pool[0];
    if (time > 180 && Math.random() < 0.04 && horde.list.filter(e => e.on && e.def.tier === 'elite').length < 3) def = eliteOf(def);
    if (budget < def.cost) break;
    budget -= def.cost;
    if (horde.count >= 75) { overflow += def.cost; continue; }
    const n = def.pack ?? (def.id === 'ghoul' && Math.random() < 0.3 ? 3 : 1); // small packs; hounds run in fours
    const a = Math.random() * Math.PI * 2, R = Math.hypot(vw, vh) / 2 + 16;
    for (let k = 0; k < n; k++) {
      const x = hero.x + Math.cos(a) * R + (Math.random() - 0.5) * 20, y = hero.y + Math.sin(a) * R * 0.9 + (Math.random() - 0.5) * 20;
      if (blocked(x, y) || x < TILE || y < TILE || x > zone.w * TILE - TILE || y > zone.h * TILE - TILE) continue;
      const e = horde.spawn(def, x, y, 1 + m * 0.32);
      if (e && overflow >= 4 && empCount() < 4) { overflow -= 4; e.empowered = true; e.max = e.hp = Math.round(e.hp * 1.6); e.body.tint = 0xffc890; }
    }
  }
}

// ---- enemy abilities: archers shoot, acolytes ring haste, bosses fight (spec Map 1) ----
const tele = new Graphics(); world.addChildAt(tele, 1);
type Tel = { x: number; y: number; r: number; t: number; dur: number; kind: 'circle' | 'beam'; x2?: number; y2?: number; dmg: number; hit?: boolean };
const tels: Tel[] = []; const arrows: { g: Graphics; x: number; y: number; vx: number; vy: number; t: number; dmg: number; on: boolean }[] = [];
for (let i = 0; i < 24; i++) { const g = new Graphics().moveTo(-4, 0).lineTo(3, 0).stroke({ color: 0xd8c8a0, width: 1 }).rect(3, -1, 2, 2).fill(0xe8e0c8); g.visible = false; actors.addChild(g); arrows.push({ g, x: 0, y: 0, vx: 0, vy: 0, t: 0, dmg: 0, on: false }); }
function hurt(d: number, x = hero.x) { if (over) return; S.hp -= d; calmT = 0; fx.number(hero.x, hero.y - 50, d, 0xff4a3a); fx.kick(Math.min(4, 1 + d / 15), 0); hero.tint = 0xff8080; if (S.hp <= 0) { hero.alpha = 0.4; gameOver(); } void x; }
const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)); return Math.hypot(px - ax - dx * t, py - ay - dy * t); };
function abilities(dt: number) {
  for (const e of horde.list) {
    if (!e.on) continue; const d = Math.hypot(hero.x - e.x, hero.y - e.y), id = e.def.id; e.aT -= dt;
    if (id === 'archer' && e.aT <= 0 && d < 150) { e.aT = 2.6 + Math.random(); e.play('attack', 0.6); e.hold = 0.6; e.body.scale.x = e.white.scale.x = hero.x < e.x ? -1 : 1;
      pending.push({ at: 0.35, run: () => { if (!e.on) return; const a = arrows.find(a => !a.on); if (!a) return; const dx = hero.x - e.x, dy = hero.y - 12 - (e.y - 18), m = Math.hypot(dx, dy) || 1;
        Object.assign(a, { x: e.x, y: e.y - 18, vx: (dx / m) * 170, vy: (dy / m) * 170, t: 1.3, dmg: Math.round(e.def.dmg * (1 + time / 600)), on: true }); a.g.visible = true; a.g.rotation = Math.atan2(dy, dx); } }); }
    if (id === 'acolyte' && e.aT <= 0 && d < 180) { e.aT = 5; e.play('attack', 0.6); e.hold = 0.6; fx.ring(e.x, e.y - 8, 4, 70, 0.5, 0xd8a84a, 2);
      for (const o of horde.list) if (o.on && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 70) o.buffT = 3; }
    if (id === 'vael') vaelAI(e, d); else if (id === 'bellringer') bellAI(e, d);
  }
  for (const a of arrows) { if (!a.on) continue; a.t -= dt; a.x += a.vx * dt; a.y += a.vy * dt; a.g.position.set(Math.round(a.x), Math.round(a.y)); a.g.zIndex = a.y + 18;
    if (Math.hypot(a.x - hero.x, a.y - (hero.y - 12)) < 8 && iframes <= 0) { hurt(a.dmg); iframes = 0.3; a.t = 0; }
    if (a.t <= 0 || tileSolid(a.x, a.y + 18)) { a.on = false; a.g.visible = false; } }
  tele.clear();
  for (let i = tels.length - 1; i >= 0; i--) { const t = tels[i]; t.t += dt; const f = Math.min(1, t.t / t.dur);
    if (t.kind === 'circle') { tele.ellipse(t.x, t.y, t.r, t.r * 0.55).fill({ color: 0xff3a2a, alpha: 0.12 + f * 0.12 }).ellipse(t.x, t.y, t.r * f, t.r * f * 0.55).stroke({ color: 0xff6a3a, width: 1, alpha: 0.9 }); }
    else { const w = f < 1 ? 1 + f * 3 : 10; tele.moveTo(t.x, t.y).lineTo(t.x2!, t.y2!).stroke({ color: f < 1 ? 0xff6a3a : 0x9ae8ff, width: w, alpha: f < 1 ? 0.5 : 0.9 }); }
    if (f >= 1 && !t.hit) { t.hit = true;
      if (t.kind === 'circle') { fx.ring(t.x, t.y, 4, t.r, 0.35, 0xff8a4a, 3); fx.burst(t.x, t.y - 4, 16, 90, { ramp: [0xfff0c0, 0xff9a3c, 0x7a2a14], add: true, life: 0.5, size: 2, size1: 1 }); fx.kick(3, 0);
        if (Math.hypot(hero.x - t.x, (hero.y - t.y) * 1.6) < t.r) hurt(t.dmg); }
      else { fx.kick(2, 0); if (segDist(hero.x, hero.y - 10, t.x, t.y, t.x2!, t.y2!) < 12) hurt(t.dmg); } }
    if (t.t > t.dur + (t.kind === 'beam' ? 0.3 : 0.05)) tels.splice(i, 1); }
}
function vaelAI(e: Enemy, d: number) {
  if (e.hold > 0) return; e.body.scale.x = e.white.scale.x = hero.x < e.x ? -1 : 1;
  if (e.phase === 1 && e.hp < e.max * 0.5) { e.phase = 2; e.play('phase2', 1.4); e.hold = 1.4; e.body.tint = 0xd8e8ff; toast("Vael's oath breaks", 'He fights without mercy'); fx.ring(e.x, e.y - 30, 6, 90, 0.6, 0x9ae8ff, 3); return; }
  if (e.aT > 0) return; const p2 = e.phase === 2; e.aT = p2 ? 2.1 : 3.1;
  if (d < 56) { e.play('sweep', 0.8); e.hold = 0.8; pending.push({ at: 0.45, run: () => { fx.ring(e.x + e.body.scale.x * 20, e.y - 10, 6, 44, 0.3, 0xe8e0d0, 2); if (e.on && Math.hypot(hero.x - e.x, hero.y - e.y) < 56) hurt(p2 ? 38 : 30); } }); }
  else if (Math.random() < 0.5) { e.play('slam', 0.9); e.hold = 0.9; tels.push({ x: hero.x, y: hero.y, r: p2 ? 42 : 34, t: 0, dur: 0.9, kind: 'circle', dmg: p2 ? 55 : 45 });
    if (p2) tels.push({ x: hero.x + (Math.random() - 0.5) * 90, y: hero.y + (Math.random() - 0.5) * 60, r: 30, t: 0, dur: 1.1, kind: 'circle', dmg: 40 }); }
  else { e.play('beam', 1.0); e.hold = 1.0; const a = Math.atan2(hero.y - (e.y - 24), hero.x - e.x); tels.push({ x: e.x, y: e.y - 24, x2: e.x + Math.cos(a) * 230, y2: e.y - 24 + Math.sin(a) * 230, r: 0, t: 0, dur: 0.6, kind: 'beam', dmg: p2 ? 42 : 34 }); }
}
function bellAI(e: Enemy, d: number) {
  if (e.hold > 0 || e.aT > 0) return; e.aT = 3.4; e.body.scale.x = e.white.scale.x = hero.x < e.x ? -1 : 1;
  if (d < 70) { e.play('attack', 0.8); e.hold = 0.8; tels.push({ x: e.x, y: e.y, r: 52, t: 0, dur: 0.8, kind: 'circle', dmg: 28 }); }
  else { e.play('summon', 0.7); e.hold = 0.7; fx.ring(e.x, e.y - 20, 4, 60, 0.5, 0xd8a84a, 2); pending.push({ at: 0.6, run: () => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; horde.spawn(ENEMIES[0], e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 22, 1 + time / 200); } } }); }
}
function bossBar() {
  const b = horde.list.find(e => e.on && e.def.tier === 'boss'), el = document.getElementById('bossbar'); if (!el) return;
  if (!b) { el.style.display = 'none'; return; } el.style.display = 'block'; el.querySelector('b')!.textContent = b.def.name; (el.querySelector('i') as HTMLElement).style.width = `${(Math.max(0, b.hp) / b.max) * 100}%`;
}
function objUI() {
  bossBar(); const el = document.getElementById('obj'); if (!el || !objs) return;
  el.innerHTML = objs.lines().map(l => `<div class="${l.done ? 'd' : ''}">${l.done ? '✓' : '•'} ${l.t}</div>`).join('');
}
function victory() {
  over = true; const box = $('cards'); box.style.display = 'flex'; const m = Math.floor(time / 60), s2 = Math.floor(time % 60);
  profile.runs++; profile.kills += kills; profile.best = Math.max(profile.best, Math.floor(time)); profile.gold += runGold; profile.quests.vigil = 'done'; saveProfile(profile);
  box.innerHTML = `<div class="banner vic cz">Vigil Rekindled</div><p class="num">Warden Vael has fallen · ${m}:${String(s2).padStart(2, '0')} · ${kills} kills · Level ${lvl} · ${runGold} gold</p>`;
  const home = document.createElement('button'); home.className = 'hb2 pri'; home.textContent = 'Return to Emberhold'; home.onclick = () => goTo('town'); box.appendChild(home);
}

// ---- movement speed (spec 10.1) ----
/** Base x terrain x Road Stride x Vigil Wind x Brazier's Grace x Consecrated Stride, soft-capped at 135 px/s. */
let speedFx = { road: false, wind: false };
function moveSpeed() {
  const road = map.roadAt(hero.x, hero.y), wind = calmT >= 3;
  let inBrazier = false; for (const b of map.braziers) if (Math.hypot(hero.x - b.x, (hero.y - b.y) * 1.3) < b.r0 * 0.7 * (1 + S.spark)) inBrazier = true;
  let mul = (map.slowAt(hero.x, hero.y) ? 0.7 : 1) * (road ? 1.18 : 1) * (wind ? 1.25 : 1) * (inBrazier ? 1.1 : 1);
  if (strideT > 0) mul *= 1 + 0.22 + 0.11 * (S.stride - 1);
  speedFx = { road, wind }; return Math.min(135, S.speed * mul);
}
function stepMoveBuffs(dt: number, moving: boolean) {
  let threat = false; for (const e of horde.list) if (e.on && Math.abs(e.x - hero.x) < 180 && Math.hypot(e.x - hero.x, e.y - hero.y) < 180) { threat = true; break; }
  calmT = threat ? 0 : calmT + dt;
  let inGround = false; for (const z of liveZones) if (Math.hypot(hero.x - z.x, (hero.y - z.y) * 2) <= z.r) inGround = true;
  if (wasInGround && !inGround && S.stride > 0) strideT = 2.5 + (S.stride - 1);
  wasInGround = inGround; strideT -= dt;
  // golden speed dust while a speed boon is running
  if (moving && (speedFx.road || speedFx.wind || strideT > 0) && Math.random() < (speedFx.wind || strideT > 0 ? 0.5 : 0.22))
    fx.emit({ x: hero.x + (Math.random() - 0.5) * 10, y: hero.y - 1, vx: (Math.random() - 0.5) * 8, vy: -10 - Math.random() * 10, life: 0.4, size: 1, size1: 1, ramp: [0xfff4c0, 0xffd060, 0xc89030], drag: 2 });
}

// ---- simulation ----
let camX = 0, camY = 0, mmT = 0;
const STEP = 1000 / 60; let acc = 0, frozen = false, hpx = 0, hpy = 0;
function step() {
  const dt = 1 / 60;
  hpx = hero.x; hpy = hero.y;
  if (paused || over) { if (hero.playing) hero.stop(); frozen = true; return; }
  if (!fx.step(dt)) { if (hero.playing) { hero.stop(); frozen = true; } return; }
  if (frozen) { frozen = false; if (!hero.loop && hero.currentFrame >= hero.totalFrames - 1) hero.onComplete?.(); else hero.play(); }
  time += dt; kickBudget -= dt; iframes -= dt;
  for (let i = pending.length - 1; i >= 0; i--) { pending[i].at -= dt; if (pending[i].at <= 0) pending.splice(i, 1)[0].run(); }
  syncCaster(); stepSpells(dt); if (!TOWN) spawnTick(dt);
  if (TOWN) talkTarget(npcs.step(dt, time, hero.x, hero.y, blocked));
  stepFlames(fx, map.flames, camX, camY, rt.width, rt.height); minimap.reveal(hero.x, hero.y);
  horde.step(dt, hero.x, hero.y, blocked); if (!TOWN) { abilities(dt); objs?.step(dt); }
  if (!TOWN && (atkT -= dt) <= 0) atkT = autoAttack() ? S.atkEvery : 0.1;
  // contact damage
  // Every enemy in reach swings on its own cooldown, and hits grow with time: standing in a crowd kills you.
  const dmgMul = 1 + (time / 60) * 0.1; let took = 0;
  for (const e of horde.list) {
    if (!e.on) continue; e.atkCd -= dt;
    if (iframes > 0) break;
    if (e.def.tier === 'boss' || e.def.id === 'archer' || e.atkCd > 0 || Math.abs(e.x - hero.x) > e.def.r + 5 || Math.abs(e.y - hero.y) > 7) continue;
    e.atkCd = 1.2; e.play('attack', 0.45); iframes = Math.max(0.35, 0.8 - (time / 60) * 0.05); const d = Math.round(e.def.dmg * dmgMul * (e.empowered ? 1.4 : 1)); S.hp -= d; took += d; calmT = 0;
  }
  if (took > 0) { fx.number(hero.x, hero.y - 50, took, 0xff4a3a); fx.kick(Math.min(3, 1 + took / 20), 0); hero.tint = 0xff8080; if (S.hp <= 0) { hero.alpha = 0.4; gameOver(); } }
  if (false) for (const e of horde.list) if (e.on && Math.abs(e.x - hero.x) < e.def.r + 4 && Math.abs(e.y - hero.y) < 5) {
    S.hp -= e.def.dmg; iframes = 0.5; calmT = 0; fx.number(hero.x, hero.y - 50, e.def.dmg, 0xff4a3a); fx.kick(2, 0); hero.tint = 0xff8080;
    if (S.hp <= 0) { hero.alpha = 0.4; gameOver(); } break;
  }
  if (iframes < 0.35) hero.tint = 0xffffff;
  // gems
  for (const g of gems) {
    if (!g.on) continue; const dx = hero.x - g.x, dy = hero.y - 8 - g.y, d = Math.hypot(dx, dy);
    if (d < S.magnet) g.pull = true;
    if (g.pull) { const v = Math.min(d, 160 * dt + (S.magnet - Math.min(d, S.magnet)) * 0.05); g.x += (dx / (d || 1)) * v; g.y += (dy / (d || 1)) * v; }
    if (d < 5) { g.on = false; g.s.visible = false; xp += g.v; while (xp >= xpNeed(lvl)) { xp -= xpNeed(lvl); lvl++; pendingLevels++; } }
    g.s.position.set(Math.round(g.x), Math.round(g.y + Math.sin(time * 4 + g.x) * 1)); g.s.zIndex = g.y - 1;
  }
  // vials: vacuum inside 160 px (x1.15 per Brazier's Spark)
  const vac = 160 * (1 + S.spark * 0.5);
  for (const v of vials) {
    if (!v.on) continue; const dx = hero.x - v.x, dy = hero.y - 8 - v.y, d = Math.hypot(dx, dy);
    if (d < vac) v.pull = true;
    if (v.pull) { const sp = Math.min(d, 220 * dt); v.x += (dx / (d || 1)) * sp; v.y += (dy / (d || 1)) * sp; }
    if (d < 6) { v.on = false; v.s.visible = false; if (v.l) light.remove(v.l); v.l = undefined; heal(S.maxHp * 0.18 * (1 + S.vialHeal)); fx.ring(hero.x, hero.y, 3, 18, 0.3, 0xff7a6a, 1); }
    v.s.position.set(Math.round(v.x), Math.round(v.y + Math.sin(time * 5 + v.x) * 1.5)); v.s.zIndex = v.y; if (v.l) { v.l.x = v.x; v.l.y = v.y - 6; }
  }
  // lit braziers: +4% max HP/s inside the light; 15 s recharge after healing 25% max HP
  inBrazier = false;
  for (const b of map.braziers) { b.light.radius = b.r0 * (1 + S.spark); if (Math.hypot(hero.x - b.x, (hero.y - b.y) * 1.3) < b.r0 * 0.7 * (1 + S.spark)) inBrazier = true; }
  brazCd -= dt;
  if (inBrazier && brazCd <= 0 && S.hp < S.maxHp) { brazHeal += heal(S.maxHp * 0.04 * dt); if (brazHeal >= S.maxHp * 0.25) { brazHeal = 0; brazCd = 15; } if (Math.random() < 0.3) fx.emit({ x: hero.x + (Math.random() - 0.5) * 14, y: hero.y - Math.random() * 30, vy: -22, life: 0.5, size: 2, size1: 1, ramp: [0xfff0c0, 0xffb060, 0xd8701e] }); }
  if (healAcc >= 4) { fx.number(hero.x, hero.y - 52, Math.round(healAcc), 0x7aff8a); healAcc = 0; }
  stepFlask(dt); if (flask.cd > 0 || flask.charges < flask.max || flask.hot > 0 || (time * 60) % 10 < 1) flaskUI();
  if (pendingLevels > 0 && !paused) { fx.ring(hero.x, hero.y, 4, 30, 0.4, HOLY.pale, 2); offerCards(); }
  kit.forEach((sp, i) => { if (cds[i] > 0) cds[i] = Math.max(0, cds[i] - dt); const el = document.querySelector<HTMLElement>(`#sk${i} .cd`); if (el) el.style.background = cds[i] > 0 ? `conic-gradient(#0e1116cc ${(cds[i] / sp.cooldown) * 360}deg, #0e111655 0)` : 'transparent';
    const n = document.querySelector<HTMLElement>(`#sk${i} em`); if (n) { const t = cds[i] > 0 ? (cds[i] < 1 ? cds[i].toFixed(1) : `${Math.ceil(cds[i])}`) : ''; if (n.textContent !== t) n.textContent = t; } });
  // movement: never locked by attacks or casts (survivor rule)
  let mx = touch.x, my = touch.y;
  if (keys.has('a') || keys.has('arrowleft')) mx = -1; if (keys.has('d') || keys.has('arrowright')) mx = 1;
  if (keys.has('w') || keys.has('arrowup')) my = -1; if (keys.has('s') || keys.has('arrowdown')) my = 1;
  const m = Math.hypot(mx, my), moving = m > (settings.alwaysMax ? 0.12 : 0.2);
  if (moving) {
    const v = (moveSpeed() / 60) * (settings.alwaysMax ? 1 : Math.min(1, m)) / m, nx = hero.x + mx * v, ny = hero.y + my * v * 0.8;
    if (!blocked(nx, hero.y)) hero.x = nx; if (!blocked(hero.x, ny)) hero.y = ny;
    if (!busy && Math.abs(mx) > 0.15) facing = Math.sign(mx);
  }
  stepMoveBuffs(dt, moving);
  if (!busy) { if (moving && anim !== 'run') play('run'); if (!moving && anim !== 'idle') play('idle'); }
  hero.scale.set(facing * HERO_SCALE, HERO_SCALE); hero.zIndex = hero.y;
  if (!TOWN && Math.floor(time * 10) !== Math.floor((time - dt) * 10)) hud();
}
reset(); paused = true;
// Settings (gear in the minimap rim)
{ const box = $('settings'); let was = false;
  const lab = (id: string, on: boolean) => { $(id).querySelector('b')!.textContent = on ? 'On' : 'Off'; $(id).classList.toggle('on', on); };
  $('b-set').onclick = () => { if (box.style.display === 'flex') return; was = paused; paused = true; box.style.display = 'flex'; };
  $('s-resume').onclick = () => { box.style.display = 'none'; paused = was; };
  fx.opts.numbers = settings.numbers; fx.opts.shake = settings.shake;
  lab('s-num', settings.numbers); lab('s-shake', settings.shake); lab('s-max', settings.alwaysMax);
  $('s-num').onclick = () => { fx.opts.numbers = settings.numbers = !settings.numbers; lab('s-num', settings.numbers); saveSettings(); };
  $('s-shake').onclick = () => { fx.opts.shake = settings.shake = !settings.shake; lab('s-shake', settings.shake); saveSettings(); };
  $('s-max').onclick = () => { settings.alwaysMax = !settings.alwaysMax; lab('s-max', settings.alwaysMax); saveSettings(); };
  $('s-restart').onclick = () => goTo(MAP_ID);
  $('s-town').onclick = () => goTo('town');
  $('t-set').onclick = () => { was = true; paused = true; box.style.display = 'flex'; };
  if (TOWN) { ($('s-restart') as HTMLElement).style.display = 'none'; ($('s-town') as HTMLElement).style.display = 'none'; }
}
document.getElementById('begin')!.onclick = () => { document.getElementById('title')!.style.display = 'none'; paused = false; sessionStorage.setItem('ae_in', '1'); toast(map.def.name, TOWN ? 'The last lit town' : 'A timeline of the past'); };
// Launch -> title -> Play -> town. Coming back from a run (or entering a run) skips the title.
if (!TOWN || sessionStorage.getItem('ae_in')) { document.getElementById('title')!.style.display = 'none'; paused = false; setTimeout(() => toast(map.def.name, TOWN ? 'The last lit town' : 'A timeline of the past'), 400); }
function toast(t: string, sub = '') { const el = $('toast'); el.innerHTML = `${t}<small>${sub}</small>`; el.style.opacity = '1'; setTimeout(() => (el.style.opacity = '0'), 2600); }
// ---- Emberhold: talk to NPCs, step through the Chronolith ----
let talkNpc: Npc | undefined, talkPortal = false; const talkBtn = $('talk') as HTMLButtonElement, dlg = $('dialog');
const chrono = map.byId.get('chronolith');
function talkTarget(n: Npc | undefined) {
  if (!dlg.style.display || dlg.style.display === 'none') {
    const nearPortal = !!chrono && Math.hypot(hero.x - chrono.x, (hero.y - chrono.y) * 1.4) < 46;
    if (n !== talkNpc || nearPortal !== talkPortal) { talkNpc = n; talkPortal = nearPortal && !n;
      if (talkNpc) { talkBtn.classList.remove('touch'); talkBtn.innerHTML = `Talk<small>${talkNpc.def.name}</small>`; talkBtn.style.display = 'block'; }
      else if (talkPortal) { talkBtn.classList.add('touch'); talkBtn.innerHTML = `Touch<small>The Chronolith</small>`; talkBtn.style.display = 'block'; }
      else talkBtn.style.display = 'none'; }
  }
}
const SERVICE: Record<string, string> = { forge: 'Forge and salvage', train: 'Train talents', shop: 'Browse wares', stash: 'Open stash' };
function timelines() {
  dlg.innerHTML = `<div class="hd"><img src="ui/portrait_vesper.png" alt=""><div><b>The Chronolith</b><i>Choose a timeline</i></div></div><p>The ring hums. Eras drift past inside it like embers on water.</p><div class="acts"></div>`;
  const acts = dlg.querySelector('.acts')!;
  const go = document.createElement('button'); go.innerHTML = 'Ashen Vigil<small>The Past · Map 1</small>'; go.onclick = () => goTo('vigil'); acts.append(go);
  const sealed = document.createElement('button'); sealed.disabled = true; sealed.innerHTML = 'An unknown era<small>Sealed</small>'; acts.append(sealed);
  const close = document.createElement('button'); close.textContent = 'Step back'; close.onclick = closeDlg; acts.append(close);
}
function closeDlg() { dlg.style.display = 'none'; paused = false; talkNpc = undefined; talkPortal = false; }
function openDlg(n: Npc) {
  const d = n.def; let i = 0; paused = true; dlg.style.display = 'block'; talkBtn.style.display = 'none';
  const render = () => {
    dlg.innerHTML = `<div class="hd"><img src="ui/portrait_${d.id}.png" alt=""><div><b>${d.name}</b><i>${d.title ?? ''}</i></div></div><p>${d.lines![i]}</p><div class="acts"></div>`;
    const acts = dlg.querySelector('.acts')!;
    if (i < d.lines!.length - 1) { const nx = document.createElement('button'); nx.textContent = 'Continue'; nx.onclick = () => { i++; render(); }; acts.append(nx); }
    if (d.action === 'timeline') { const t = document.createElement('button'); t.innerHTML = 'Open the Chronolith<small>Choose a timeline</small>'; t.onclick = timelines; acts.append(t); if (d.id === 'vesper') { profile.quests.speak_vesper = 'done'; saveProfile(profile); } }
    else if (d.action && SERVICE[d.action]) { const b = document.createElement('button'); b.disabled = true; b.innerHTML = `${SERVICE[d.action]}<small>Opens with the gear update</small>`; acts.append(b); }
    const bye = document.createElement('button'); bye.textContent = 'Farewell'; bye.onclick = closeDlg; acts.append(bye);
  };
  render();
}
talkBtn.onclick = () => { if (talkNpc) openDlg(talkNpc); else if (talkPortal) { paused = true; dlg.style.display = 'block'; talkBtn.style.display = 'none'; timelines(); } };
if (TOWN) { minimap.revealAll?.(); $('time').lastElementChild!.textContent = profile.best ? `${Math.floor(profile.best / 60)}:${String(profile.best % 60).padStart(2, '0')}` : '-'; $('kills').lastElementChild!.textContent = `${profile.kills}`; }
const pipTex = await Assets.load<Texture>('ui/pip.png'); pipTex.source.scaleMode = 'nearest';
const POI_SPRITES = map.def.objectives.flatMap(o => o.at.map(id => { const p = map.byId.get(id)!; const s = map.spriteById.get(id); return { obj: o.id, s, x: p.x, top: s ? s.y - s.height : p.y - 10 }; }));
const pips = POI_SPRITES.map(() => { const s = new Sprite(pipTex); s.anchor.set(0.5, 1); const k = 12 / Math.max(1, pipTex.height); s.scale.set(k); s.tint = 0xffe0a0; pipLayer.addChild(s); return s; });
const POIS = TOWN ? [] : map.def.objectives.map(o => map.byId.get(o.at[0])).filter(Boolean).map(p => ({ x: p!.x, y: p!.y }));
if (!TOWN) {
  objs = new Objectives({ hero, fx, light, map, actors, overlay: pipLayer,
    spawnAdds: (x, y, n) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; horde.spawn(ENEMIES[0], x + Math.cos(a) * 30, y + Math.sin(a) * 20, 1 + time / 200); } },
    spawnBoss: (k, x, y) => { const e = horde.spawn(BOSSES[k], x, y, 1 + time / 900); if (e) { e.hold = 1.5; e.aT = 2.5; fx.ring(x, y - 20, 8, 80, 0.7, 0xff5a3a, 3); fx.kick(4, 0); } bossBar(); return e; },
    reward: (x, y, n) => { for (let i = 0; i < n * 5; i++) dropGem(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 24, 8 * n); const g = n * 15; runGold += g; fx.number(x, y - 30, g, 0xffd060, true); heal(S.maxHp * 0.15 * n); },
    toast: (t, s2) => toast(t, s2), complete: id => minimap.done.add(id), victory });
  await objs.init();
}
(window as any).__game = { offerCards, victory, get objs() { return objs; }, BOSSES, get over() { return over; }, get zoom() { return camZ; }, S, hero, torches: map.flames, map, get time() { return time; }, set time(v: number) { time = v; }, horde, get lvl() { return lvl; }, flask, settings };
{ const ld = document.getElementById('loading'); clearInterval((window as any).__ld); const bar = document.getElementById('ld-bar'); if (bar) bar.style.width = '70.8%';
  if (ld) setTimeout(() => { ld.style.transition = 'opacity .35s'; ld.style.opacity = '0'; setTimeout(() => ld.remove(), 380); }, 250); }
app.ticker.add(t => {
  acc += t.deltaMS; if (acc > 250) acc = 250; while (acc >= STEP) { step(); acc -= STEP; }
  // Render between the last two sim steps, so 90/120 Hz screens and uneven frames stay smooth.
  const a = paused || over ? 1 : acc / STEP, rx = hero.x, ry = hero.y;
  const lx = Math.round(hpx + (rx - hpx) * a), ly = Math.round(hpy + (ry - hpy) * a);
  hero.position.set(lx, ly); horde.lerp(a);
  const vw = rt.width, vh = rt.height;
  // Camera: centred on the hero's drawn pixel. Points of interest (objectives, heavies/elites) nearby ease the
  // zoom out a touch and pull the view a little toward the strongest one, then it settles back on the hero.
  let wt = 0, tx = 0, ty = 0;
  const poi = (x: number, y: number, R: number) => { const d = Math.hypot(x - rx, y - ry); if (d >= R) return; const w = 1 - d / R, s2 = w * w * (3 - 2 * w); if (s2 > wt) { wt = s2; tx = x - rx; ty = y - ry; } };
  for (const p of POIS) poi(p.x, p.y, CAM.objR);
  for (const e of horde.list) if (e.on && (e.def.mass >= 2 || e.empowered)) poi(e.x, e.y, CAM.eliteR);
  const pm = Math.hypot(tx, ty) || 1, pl = Math.min(CAM.pullMax, pm * CAM.pullFrac) * wt, ke = Math.min(1, (t.deltaMS / 1000) * CAM.ease);
  pullX += ((tx / pm) * pl - pullX) * ke; pullY += ((ty / pm) * pl - pullY) * ke; camZ += ((1 - (1 - CAM.poiZoom) * wt) - camZ) * ke;
  zoom = BASE * camZ; view.scale.set(zoom);
  const visW = app.screen.width / zoom, visH = app.screen.height / zoom, mapW = zone.w * TILE, mapH = zone.h * TILE;
  const ccx = Math.max(visW / 2, Math.min(mapW - visW / 2, lx + pullX)), ccy = Math.max(visH / 2, Math.min(mapH - visH / 2, ly - 20 + pullY));
  const cx = Math.round(ccx - vw / 2), cy = Math.round(ccy - vh / 2);
  view.position.set(Math.round(app.screen.width / 2 - (ccx - cx) * zoom), Math.round(app.screen.height / 2 - (ccy - cy) * zoom));
  world.position.set(-cx + fx.shakeX, -cy + fx.shakeY); camX = cx; camY = cy;
  if ((mmT += t.deltaMS) > 66) { mmT = 0; minimap.draw(rx, ry, time, horde.list.filter(e => e.on).map(e => ({ x: e.x, y: e.y, elite: e.def.mass >= 2 }))); }
  heroLight.x = lx; heroLight.y = ly - 14; footGlow.position.set(lx, ly);
  // unlit outlines: hero always; empowered amber, elites cyan, bosses crimson; objective props pulse
  heroLine.begin(); heroLine.add(hero.texture, lx, ly, hero.anchor.x, hero.anchor.y, hero.scale.x, hero.scale.y); heroLine.end();
  for (const l of Object.values(eliteLine)) l.begin();
  for (const e of horde.list) { if (!e.on) continue; const L = e.def.tier === 'boss' ? eliteLine.boss : e.def.tier === 'elite' ? eliteLine.elite : e.empowered ? eliteLine.emp : null;
    if (L) L.add(e.body.texture, e.view.x, e.view.y + e.body.y, 0.5, 1, e.body.scale.x); }
  for (const l of Object.values(eliteLine)) l.end();
  const pulse = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(time * 3)); poiLine.setColor(0xd8b070, pulse); poiLine.begin();
  POI_SPRITES.forEach((p, i) => { const s = p.s, done = minimap.done.has(p.obj); if (s && !done) poiLine.add(s.texture, s.x, s.y, 0.5, 1, s.scale.x, s.scale.y);
    const pip = pips[i]; pip.visible = !done; pip.position.set(p.x, Math.round(p.top - 6 + Math.sin(time * 2.2 + i) * 2.5)); });
  poiLine.end();
  light.update(app.renderer, vw, vh, cx, cy, t.deltaMS / 1000);
  app.renderer.render({ container: world, target: rt, clear: true });
  hero.position.set(rx, ry);
  // edge chevrons
  { const W = app.screen.width, H = app.screen.height, inset = 22, cand: { e: Enemy; d: number }[] = [];
    for (const e of horde.list) { if (!e.on || !(e.def.mass >= 2 || e.empowered)) continue; const sx = view.x + (e.x - cx) * zoom, sy = view.y + (e.y - 20 - cy) * zoom;
      if (sx > 0 && sx < W && sy > 0 && sy < H) continue; const d = Math.hypot(e.x - rx, e.y - ry); if (d < visW * 1.6) cand.push({ e, d }); }
    cand.sort((a, b) => a.d - b.d);
    pointers.forEach((p, i) => { const c = cand[i]; p.visible = !!c; if (!c) return;
      const hx = view.x + (rx - cx) * zoom, hy = view.y + (ry - 20 - cy) * zoom, ang = Math.atan2(c.e.y - ry, c.e.x - rx);
      const ux = Math.cos(ang), uy = Math.sin(ang), tx = ux > 0 ? (W - inset - hx) / ux : ux < 0 ? (inset - hx) / ux : 1e9, ty = uy > 0 ? (H - 230 - hy) / uy : uy < 0 ? (150 - hy) / uy : 1e9, tt = Math.min(tx, ty);
      p.position.set(Math.round(hx + ux * tt), Math.round(hy + uy * tt)); p.rotation = ang;
      const near = 1 - Math.min(1, c.d / (visW * 1.6)); p.scale.set(1.6 + near * 1.2 + (near > 0.6 ? Math.sin(time * 14) * 0.2 : 0)); p.tint = c.e.empowered ? 0xffb050 : 0xff5040; p.alpha = 0.55 + near * 0.45; });
  }
  flashLayer.clear(); if (fx.flash > 0.03) flashLayer.rect(0, 0, app.screen.width, app.screen.height).fill({ color: 0xfff0c0, alpha: fx.flash * 0.35 });
});
