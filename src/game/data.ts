/** Game content as data. Sprite keys map to public/sprites/<key>.png (see assets.ts). */
export interface EnemyDef { id: string; name: string; sprite: string; frames?: number; hp: number; speed: number; dmg: number; xp: number; r: number; mass: number; from: number; weight: number; /** horde director threat cost */ cost: number; /** atlas animation set */ anim?: string; /** spawns in packs of this size */ pack?: number; /** unlit outline: elite cyan, boss crimson */ tier?: 'elite' | 'boss'; }

export const ENEMIES: EnemyDef[] = [
  // `anim` = id in the packed enemy atlas (idle/walk/attack/hit/death). `from` = seconds into the run before it joins the pool.
  { id: 'ghoul', name: 'Ghoul', sprite: 'enemies/ghoul', anim: 'ghoul', hp: 40, speed: 33, dmg: 8, xp: 5, r: 7, mass: 1, from: 0, weight: 10, cost: 1 },
  { id: 'hound', name: 'Corpse Hound', sprite: 'enemies/ghoul', anim: 'corpse_hound', hp: 24, speed: 64, dmg: 6, xp: 4, r: 7, mass: 0.7, from: 30, weight: 5, cost: 0.9, pack: 4 },
  { id: 'skeleton', name: 'Bonewalker', sprite: 'enemies/skeleton', anim: 'bonewalker', hp: 30, speed: 50, dmg: 7, xp: 4, r: 7, mass: 0.8, from: 45, weight: 6, cost: 0.8 },
  { id: 'archer', name: 'Ashen Archer', sprite: 'enemies/skeleton', anim: 'ashen_archer', hp: 28, speed: 38, dmg: 10, xp: 6, r: 7, mass: 0.8, from: 75, weight: 3, cost: 1.4 },
  { id: 'brute', name: 'Gravebrute', sprite: 'enemies/brute', anim: 'gravebrute', hp: 260, speed: 23, dmg: 18, xp: 20, r: 13, mass: 4, from: 100, weight: 1.5, cost: 4 },
  { id: 'acolyte', name: 'Bell Acolyte', sprite: 'enemies/ghoul', anim: 'bell_acolyte', hp: 70, speed: 28, dmg: 8, xp: 10, r: 7, mass: 1, from: 130, weight: 1.6, cost: 2 },
  { id: 'wisp', name: 'Ash Wisp', sprite: 'enemies/wisp', anim: 'ash_wisp', hp: 55, speed: 40, dmg: 9, xp: 8, r: 6, mass: 0.6, from: 150, weight: 4, cost: 1.6 },
  { id: 'lurker', name: 'Mire Lurker', sprite: 'enemies/brute', anim: 'mire_lurker', hp: 340, speed: 20, dmg: 22, xp: 26, r: 13, mass: 4, from: 200, weight: 1, cost: 4.5 },
];
/** Elite version of any roster enemy (cyan rune art, outline, 4x health). Rolled by the director after 3 minutes. */
export const eliteOf = (d: EnemyDef): EnemyDef => ({ ...d, name: `Elite ${d.name}`, anim: `elite_${d.anim}`, hp: d.hp * 4, dmg: Math.round(d.dmg * 1.5), xp: d.xp * 4, r: d.r + 1, mass: d.mass * 1.6, cost: d.cost * 4, tier: 'elite', pack: 1 });
export const BOSSES: Record<string, EnemyDef> = {
  vael: { id: 'vael', name: 'Warden Vael', sprite: 'enemies/vael', anim: 'warden_vael', hp: 4200, speed: 26, dmg: 30, xp: 300, r: 16, mass: 30, from: 0, weight: 0, cost: 0, tier: 'boss' },
  bellringer: { id: 'bellringer', name: 'Hollow Bellringer', sprite: 'enemies/vael', anim: 'hollow_bellringer', hp: 1400, speed: 24, dmg: 24, xp: 120, r: 13, mass: 12, from: 0, weight: 0, cost: 0, tier: 'boss' },
};

// --- pixel stand-ins (replaced by PNGs when they exist) ---
export const GHOUL = [
  '....oooo....', '...ozzzzo...', '..ozezzezo..', '..ozzzzzZo..', '...oZkkZo...', '..ozzzzzzo..', '.ozzZzzzZzo.',
  'ozZozzzzoZzo', 'oZo.ozzZo.Zo', '.o..oZZZo.o.', '....oZoZo...', '...ozo.ozo..', '...oZo.oZo..', '..ooo...ooo.',
];
export const SKELETON = [
  '...ooooo...', '..onnnnno..', '..onkknko..', '..onnnnNo..', '...onknNo..', '....ooo....', '..onnnnno..', '.on.nnn.no.',
  'on..oNo..no', 'o...nnn...o', '....oNo....', '...onono...', '...on.no...', '..onN.Nno..', '..oo...oo..',
];
export const BRUTE = [
  '.....oooooo.......', '....ommmmmmo......', '...ommemmemmo.....', '...ommmmmmmMo.....', '..oommkkkkmMoo....', '.ommmmmmmmmmmmo...',
  'ommMmmmmmmmmMmmo..', 'ommMommmmmmoMmmo..', 'oMMooommmmMooMMo..', '.oo.ommmmmMo.oo...', '....oMmmmMMo......', '....oMMoMMMo......',
  '...ommo.oMmmo.....', '...oMMo..oMMo.....', '..oooo....oooo....',
];
export const GEM = ['..o..', '.oco.', 'ochCo', '.oCo.', '..o..'];
/** Ember-Drop / blood vial (spec 9.1), ~12 px; public/sprites/pickups/ember_vial.png replaces it. */
export const VIAL = ['...oooo...', '...obbo...', '...oyyo...', '..oossoo..', '.oswerrro.', 'osweerrrRo', 'oweerrrrRo', 'oeerrrrRRo', '.orrrrRRo.', '..oRRRRo..', '...oooo...'];

export const ART_SLOTS = [
  { key: 'enemies/ghoul', frames: 4, fallback: GHOUL }, { key: 'enemies/skeleton', frames: 4, fallback: SKELETON }, { key: 'enemies/brute', frames: 4, fallback: BRUTE },
  { key: 'enemies/wisp', frames: 4, fallback: GHOUL }, { key: 'enemies/vael', frames: 4, fallback: BRUTE },
  { key: 'pickups/xp_gem', fallback: GEM }, { key: 'pickups/ember_vial', fallback: VIAL },
];

/** Level-up cards: each mutates the run's copy of the kit or the hero stats. */
export interface Stats { maxHp: number; hp: number; speed: number; atkDmg: number; atkEvery: number; magnet: number;
  /** 9.1/10.5 extras */ vialChance: number; vialHeal: number; stride: number; aegisCatch: number; spark: number; }
export const BASE_STATS: Stats = { maxHp: 180, hp: 180, speed: 78, atkDmg: 22, atkEvery: 0.85, magnet: 26, vialChance: 0, vialHeal: 0, stride: 0, aegisCatch: 0, spark: 0 };
import { JUDGE } from '../combat/targets';
import type { SpellDef } from '../combat/spells';
export interface Card { id: string; name: string; text: string; max: number; synergy?: boolean; apply: (kit: SpellDef[], s: Stats) => void; }
const sp = (kit: SpellDef[], id: string) => kit.find(k => k.id === id)!.b as any;
export const CARDS: Card[] = [
  { id: 'aegis_bounce', name: 'Aegis Throw', text: '+1 bounce', max: 3, apply: k => { sp(k, 'aegis_throw').hits += 1; } },
  { id: 'aegis_dmg', name: 'Aegis Throw', text: '+30% damage', max: 3, apply: k => { sp(k, 'aegis_throw').dmg *= 1.3; } },
  { id: 'verdict_count', name: 'Verdict', text: '+1 hammer', max: 2, apply: k => { const b = sp(k, 'verdict'); b.count = (b.count ?? 1) + 1; } },
  { id: 'verdict_cd', name: 'Verdict', text: '-1s cooldown', max: 2, apply: k => { k.find(s => s.id === 'verdict')!.cooldown -= 1; } },
  { id: 'ground_r', name: 'Hallowed Ground', text: '+25% radius', max: 3, apply: k => { sp(k, 'hallowed_ground').radius *= 1.25; } },
  { id: 'ground_dmg', name: 'Hallowed Ground', text: '+40% damage', max: 3, apply: k => { sp(k, 'hallowed_ground').dmg *= 1.4; } },
  { id: 'storm_count', name: 'Hammerstorm', text: '+2 hammers, +15% radius', max: 3, apply: k => { const b = sp(k, 'hammerstorm'); b.count += 2; b.radius *= 1.15; } },
  { id: 'storm_dur', name: 'Hammerstorm', text: '+0.6s duration', max: 3, apply: k => { sp(k, 'hammerstorm').duration += 0.6; } },
  // Judged synergy cards (every 3rd level-up offers at least one)
  { id: 'judged_long', name: 'Weight of Judgment', text: 'Judged lasts 2 s longer', max: 3, synergy: true, apply: k => { sp(k, 'verdict').brand += 2; sp(k, 'hallowed_ground').deathBurst.brand += 2; } },
  { id: 'pyre', name: 'Consecrated Pyre', text: 'Hallowed death bursts +30% size, +40% damage', max: 3, synergy: true, apply: k => { const d = sp(k, 'hallowed_ground').deathBurst; d.radius *= 1.3; d.dmg *= 1.4; } },
  { id: 'echo', name: 'Echoing Judgment', text: 'Aegis bounces +1 more off Judged foes', max: 2, synergy: true, apply: k => { sp(k, 'aegis_throw').judgedBounce += 1; } },
  { id: 'vigil_orbit', name: 'Vigilant Orbit', text: 'Hammerstorm +10% damage per Judged foe nearby', max: 2, synergy: true, apply: k => { sp(k, 'hammerstorm').perJudged.dmg += 0.1; } },
  { id: 'blade', name: 'Blessed Blade', text: 'Auto attack +35% damage', max: 5, apply: (_, s) => { s.atkDmg *= 1.35; } },
  { id: 'zeal', name: 'Zeal', text: 'Auto attack 20% faster', max: 4, apply: (_, s) => { s.atkEvery *= 0.8; } },
  { id: 'fort', name: 'Fortitude', text: '+40 max health, heal 40', max: 5, apply: (_, s) => { s.maxHp += 40; s.hp = Math.min(s.maxHp, s.hp + 40); } },
  { id: 'swift', name: 'Swiftness', text: '+10% move speed', max: 4, apply: (_, s) => { s.speed *= 1.1; } },
  // 10.5 expansion
  { id: 'strider', name: "Strider's Grace", text: '+10% move speed, +5% haste', max: 3, apply: (k, s) => { s.speed *= 1.1; s.atkEvery *= 0.95; for (const x of k) x.cooldown *= 0.95; } },
  { id: 'harvest', name: 'Ember Harvest', text: '+4% Ember-Drop chance, +6% vial heal', max: 2, apply: (_, s) => { s.vialChance += 0.04; s.vialHeal += 0.06; } },
  { id: 'radiant', name: 'Radiant Brand', text: 'Judged foes take +10% more damage', max: 3, synergy: true, apply: () => { JUDGE.amp += 0.1; } },
  { id: 'cstride', name: 'Consecrated Stride', text: 'Leaving Hallowed Ground: +22% move speed for 2.5 s', max: 2, apply: (_, s) => { s.stride += 1; } },
  { id: 'vengeful', name: 'Vengeful Aegis', text: 'Catching Aegis Throw cuts 0.5 s off Verdict', max: 2, synergy: true, apply: (_, s) => { s.aegisCatch += 0.5; } },
  { id: 'spark', name: "Brazier's Spark", text: '+30% brazier light and heal radius, +15% pickup range', max: 2, apply: (_, s) => { s.spark += 0.3; s.magnet *= 1.15; } },
  { id: 'magnet', name: 'Reliquary Pull', text: '+50% pickup range', max: 3, apply: (_, s) => { s.magnet *= 1.5; } },
];
/** In-run XP to the next level (spec: 35 + 22L + 6L^1.65; L1->2 = 63, about 12 ghouls). */
export const xpNeed = (lvl: number) => Math.round(35 + 22 * lvl + 6 * Math.pow(lvl, 1.65));
