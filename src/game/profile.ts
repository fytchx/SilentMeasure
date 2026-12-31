/** Persistent character profile (localStorage) shared by every instance: town and timed runs.
 *  Grows into gear, stash, currencies and quest state; versioned so saves can migrate. */
export interface Profile { v: 1; runs: number; best: number; kills: number; gold: number; quests: Record<string, 'open' | 'done'> }
const KEY = 'ae_profile';
export function loadProfile(): Profile {
  try { const p = JSON.parse(localStorage.getItem(KEY) ?? ''); if (p?.v === 1) return p; } catch { /* fresh */ }
  return { v: 1, runs: 0, best: 0, kills: 0, gold: 0, quests: {} };
}
export function saveProfile(p: Profile) { localStorage.setItem(KEY, JSON.stringify(p)); }
/** Instances are separate pages: each loads only its own art, so memory resets between town and runs. */
export function goTo(map: string) { location.href = `game.html?map=${map}`; }
