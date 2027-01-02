// T-07: permanent profile saved on the device (localStorage) + the current run's unsecured ledger.
import type { ItemDef } from '../types/schemas';

const KEY = 'ae.profile.v1';

export interface OwnedItem { templateId: string; name: string; slot: ItemDef['slot']; rarity: ItemDef['rarity'] }

export interface Profile {
  version: 1;
  classXp: Record<string, number>;
  gold: number;
  shards: number;
  embers: number;
  stash: OwnedItem[];
  clears: Record<string, number>; // per timeline id
}

export interface RunLedger { classXp: number; gold: number; shards: number; embers: number; items: OwnedItem[] }

export const emptyLedger = (): RunLedger => ({ classXp: 0, gold: 0, shards: 0, embers: 0, items: [] });

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Profile;
      if (p && p.version === 1) return p;
    }
  } catch { /* corrupt or blocked storage: start fresh */ }
  return { version: 1, classXp: {}, gold: 0, shards: 0, embers: 0, stash: [], clears: {} };
}

export function saveProfile(p: Profile): void {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage full/blocked: keep in memory */ }
}

/**
 * Bank a finished run. Extracted = everything is secured. Fallen = only Class XP is kept (DEC-006).
 */
export function bankRun(p: Profile, classId: string, timelineId: string, run: RunLedger, extracted: boolean): void {
  p.classXp[classId] = (p.classXp[classId] ?? 0) + run.classXp;
  if (extracted) {
    p.gold += run.gold;
    p.shards += run.shards;
    p.embers += run.embers;
    p.stash.push(...run.items);
    p.clears[timelineId] = (p.clears[timelineId] ?? 0) + 1;
  }
  saveProfile(p);
}
