/** Game content as data. Sprite keys map to public/sprites/<key>.png (see assets.ts). */
export interface EnemyDef { id: string; name: string; sprite: string; frames?: number; hp: number; speed: number; dmg: number; xp: number; r: number; mass: number; from: number; weight: number; /** horde director threat cost */ cost: number; }

export const ENEMIES: EnemyDef[] = [
  { id: 'ghoul', name: 'Ghoul', sprite: 'enemies/ghoul', hp: 40, speed: 33, dmg: 8, xp: 5, r: 7, mass: 1, from: 0, weight: 10, cost: 1 },
  { id: 'skeleton', name: 'Bonewalker', sprite: 'enemies/skeleton', hp: 30, speed: 50, dmg: 7, xp: 4, r: 7, mass: 0.8, from: 45, weight: 6, cost: 0.8 },
  { id: 'brute', name: 'Gravebrute', sprite: 'enemies/brute', hp: 260, speed: 23, dmg: 18, xp: 20, r: 13, mass: 4, from: 100, weight: 1.5, cost: 4 },
  // Ash Wisp: floating chaser for now; its shadow bolt (spec: 3.5 s cd, 12 dmg) comes with ranged enemies.
  { id: 'wisp', name: 'Ash Wisp', sprite: 'enemies/wisp', hp: 55, speed: 40, dmg: 9, xp: 8, r: 6, mass: 0.6, from: 150, weight: 4, cost: 1.6 },
];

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

export const ART_SLOTS = [
  { key: 'enemies/ghoul', frames: 4, fallback: GHOUL }, { key: 'enemies/skeleton', frames: 4, fallback: SKELETON }, { key: 'enemies/brute', frames: 4, fallback: BRUTE },
  { key: 'enemies/wisp', frames: 4, fallback: GHOUL }, { key: 'enemies/vael', frames: 4, fallback: BRUTE },
  { key: 'pickups/xp_gem', fallback: GEM },
];

/** Level-up cards: each mutates the run's copy of the kit or the hero stats. */
export interface Stats { maxHp: number; hp: number; speed: number; atkDmg: number; atkEvery: number; magnet: number; }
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
  { id: 'swift', name: 'Swiftness', text: '+10% move speed', max: 3, apply: (_, s) => { s.speed *= 1.1; } },
  { id: 'magnet', name: 'Reliquary Pull', text: '+50% pickup range', max: 3, apply: (_, s) => { s.magnet *= 1.5; } },
];
/** In-run XP to the next level (spec: 35 + 22L + 6L^1.65; L1->2 = 63, about 12 ghouls). */
export const xpNeed = (lvl: number) => Math.round(35 + 22 * lvl + 6 * Math.pow(lvl, 1.65));
