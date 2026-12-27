/** One shared animation set. Every body/chest/hair/head sheet must have all 28 frames in this order. */
export const CELL = 64; // px per frame
export const FEET_Y = 60;

export type AnimName = 'idle' | 'run' | 'melee' | 'cast' | 'hit' | 'death';
export const ANIMS: { name: AnimName; frames: number; fps: number; loop: boolean }[] = [
  { name: 'idle', frames: 4, fps: 5, loop: true },
  { name: 'run', frames: 6, fps: 10, loop: true },
  { name: 'melee', frames: 5, fps: 12, loop: false },
  { name: 'cast', frames: 5, fps: 10, loop: false },
  { name: 'hit', frames: 2, fps: 8, loop: false },
  { name: 'death', frames: 6, fps: 8, loop: false },
];
export const TOTAL_FRAMES = ANIMS.reduce((n, a) => n + a.frames, 0); // 28

export function animStart(name: AnimName): number {
  let i = 0;
  for (const a of ANIMS) { if (a.name === name) return i; i += a.frames; }
  throw new Error(`unknown anim ${name}`);
}

/** Per-frame pose data. Weapons are single sprites attached to these anchors, never animated per frame. */
export interface FramePose {
  bob: number;   // body y offset
  lean: number;  // body x offset
  main: { x: number; y: number; angle: number }; // main-hand grip, degrees (0 = blade up)
  off: { x: number; y: number; angle: number };
  fallen?: number; // death rotation in degrees
}

const P = (bob: number, lean: number, mx: number, my: number, ma: number, ox = 25, oy = 40, oa = 0, fallen = 0): FramePose =>
  ({ bob, lean, main: { x: mx, y: my, angle: ma }, off: { x: ox, y: oy, angle: oa }, fallen });

/** Placeholder poses (character faces right). Replace with real anchors once art lands. */
export const POSES: FramePose[] = [
  // idle 4
  P(0, 0, 38, 41, 20), P(1, 0, 38, 42, 20), P(1, 0, 38, 42, 20), P(0, 0, 38, 41, 20),
  // run 6
  P(0, 1, 39, 40, 35), P(-1, 1, 37, 41, 40), P(-2, 1, 36, 41, 45), P(0, 1, 39, 40, 35), P(-1, 1, 41, 40, 30), P(-2, 1, 40, 40, 30),
  // melee 5: wind-up, raise, strike, follow, recover
  P(0, -1, 32, 34, -40), P(-1, -1, 33, 30, -70), P(0, 2, 44, 38, 80), P(1, 2, 44, 44, 120), P(0, 0, 38, 41, 30),
  // cast 5
  P(0, 0, 38, 41, 10), P(-1, 0, 39, 36, 0), P(-2, 0, 40, 33, -10), P(-2, 0, 40, 33, -10), P(0, 0, 38, 40, 15),
  // hit 2
  P(0, -3, 35, 42, 40), P(0, -1, 37, 41, 30),
  // death 6
  P(0, -2, 36, 42, 50), P(2, -3, 34, 46, 70), P(5, -4, 33, 50, 90, 25, 45, 0, 20),
  P(9, -5, 32, 54, 100, 24, 50, 0, 50), P(12, -6, 30, 57, 100, 22, 55, 0, 80), P(12, -6, 30, 57, 100, 22, 55, 0, 90),
];
