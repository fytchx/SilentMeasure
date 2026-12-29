import { Texture } from 'pixi.js';

/** Hand-placed pixel sprites (stand-ins until Gemini weapon art lands). One char = one pixel. */
export const PAL: Record<string, number> = {
  o: 0x180e14, G: 0xffe08a, g: 0xe8b34a, d: 0x9a6a24, w: 0xfff4d6, h: 0xffffff,
  r: 0xa82828, R: 0x6e1a1e, s: 0xc9ced6, S: 0x7a808c, b: 0x5a3a22, B: 0x3a2416,
  y: 0xd8c08a, Y: 0xb89a52, k: 0x2a2026,
  z: 0x6f7d5c, Z: 0x46523e, e: 0xff5a3a, n: 0xdcd4bc, N: 0x9a927c, m: 0x8a3a44, M: 0x52202c, c: 0x7ad8ff, C: 0x2a7ad0,
};

export const SHIELD = [
  '.ooooooooooo.',
  'oGGGGGGGGGGGo',
  'oGrrrrgrrrrdo',
  'oGrrrrgrrrrdo',
  'oGrrrgGgrrrdo',
  'oGrggGwGggrdo',
  'oGrrrgGgrrrdo',
  'oGrrrrgrrrRdo',
  'oGrrrrgrrRRdo',
  '.oGrrrgrRRdo.',
  '.oGrrrgRRRdo.',
  '..oGrrgRRdo..',
  '...oGrgRdo...',
  '....oGgdo....',
  '.....ooo.....',
];

// Blade up; grip pixel marked by row GRIP.
export const SWORD = [
  '....o....',
  '...oho...',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '...ohso..',
  '.ooooooo.',
  'oGgGgGgdo',
  '.ooobooo.',
  '...obo...',
  '...obo...',
  '...oGo...',
  '....o....',
];
export const SWORD_GRIP = { x: 4, y: 17 };

// Summoned holy hammer, head DOWN (it smashes into the ground).
export const HAMMER = [
  '..........ooo..........',
  '.........oGGGo.........',
  '.........oGhGo.........',
  '.........oGgdo.........',
  '.........ooooo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........oGgGd.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........oGgGd.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '.........obBbo.........',
  '........ooooooo........',
  'ooooooooooooooooooooooo',
  'oGGGGGGGGGGGGGGGGGGGGGo',
  'oGwwwwwwwGGGGGwwwwwwwdo',
  'oGwwwwwwGGhhhGGwwwwwwdo',
  'oGwwwwwGGhhhhhGGwwwwwdo',
  'oGwwwwwwGGhhhGGwwwwwwdo',
  'oGwwwwwwwGGGGGwwwwwwwdo',
  'oGgggggggggggggggggggdo',
  'oGgggggggggggggggggggdo',
  'odddddddddddddddddddddo',
  '.ooooooooooooooooooooo.',
];

// Small spinning hammer for the storm (head up).
export const MINI_HAMMER = [
  '.ooooooooooo.',
  'oGGGGGGGGGGdo',
  'oGwwGhhGwwGdo',
  'oGwwGhhGwwGdo',
  'oggggggggggdo',
  '.ooooooooooo.',
  '.....obo.....',
  '.....oGo.....',
  '.....obo.....',
  '.....obo.....',
  '.....obo.....',
  '.....oGo.....',
  '......o......',
];

// Ice spike, point down.
export const ICICLE = [
  '..ooooo..',
  '.ohhwwdo.',
  'ohwwwwddo',
  '.ohwwwdo.',
  '.ohwwwdo.',
  '..ohwdo..',
  '..ohwdo..',
  '..ohwdo..',
  '...owo...',
  '...owo...',
  '...oho...',
  '....o....',
];

export const DUMMY = [
  '.....ooooo.....',
  '....oyyyyYo....',
  '....oyykyYo....',
  '....oyyyyYo....',
  '.....oYYYo.....',
  '......obo......',
  'ooooooooooooooo',
  'oBbbbbbbbbbbbBo',
  'ooooooyyyoooooo',
  '.....oyyyyo....',
  '....oyyYyyYo...',
  '....oyYyyyYo...',
  '....oyyyYyYo...',
  '....oYyyyyYo...',
  '....oyyYyyYo...',
  '....oyyyyYYo...',
  '....okkkkkko...',
  '.....oYyyYo....',
  '......obo......',
  '......obo......',
  '......obo......',
  '......obo......',
  '......obo......',
  '......obo......',
  '.....oBbBo.....',
  '...ooBBBBBoo...',
];

/** 3x5 digits for damage numbers. */
const DIGITS: Record<string, string[]> = {
  '0': ['hhh', 'h.h', 'h.h', 'h.h', 'hhh'], '1': ['.h.', 'hh.', '.h.', '.h.', 'hhh'],
  '2': ['hhh', '..h', 'hhh', 'h..', 'hhh'], '3': ['hhh', '..h', '.hh', '..h', 'hhh'],
  '4': ['h.h', 'h.h', 'hhh', '..h', '..h'], '5': ['hhh', 'h..', 'hhh', '..h', 'hhh'],
  '6': ['hhh', 'h..', 'hhh', 'h.h', 'hhh'], '7': ['hhh', '..h', '.h.', '.h.', '.h.'],
  '8': ['hhh', 'h.h', 'hhh', 'h.h', 'hhh'], '9': ['hhh', 'h.h', 'hhh', '..h', 'hhh'],
  '!': ['h', 'h', 'h', '.', 'h'],
};

function canvasOf(rows: string[], color?: (ch: string) => number | undefined, pad = 0) {
  const w = Math.max(...rows.map(r => r.length)) + pad * 2, h = rows.length + pad * 2;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!; const img = ctx.createImageData(w, h);
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const v = color ? color(ch) : PAL[ch]; if (v === undefined) return;
    const i = ((y + pad) * w + x + pad) * 4; img.data[i] = v >> 16; img.data[i + 1] = (v >> 8) & 255; img.data[i + 2] = v & 255; img.data[i + 3] = 255;
  }));
  ctx.putImageData(img, 0, 0); return c;
}
const cache = new Map<string, Texture>();
export function tex(rows: string[], key: string): Texture {
  let t = cache.get(key); if (!t) { t = Texture.from(canvasOf(rows)); t.source.scaleMode = 'nearest'; cache.set(key, t); } return t;
}
/** Solid white silhouette (hit flash / afterimages). */
export function whiteTex(rows: string[], key: string): Texture {
  return cachedCanvas(`${key}#w`, () => canvasOf(rows, ch => (PAL[ch] !== undefined ? 0xffffff : undefined)));
}
function cachedCanvas(key: string, make: () => HTMLCanvasElement) {
  let t = cache.get(key); if (!t) { t = Texture.from(make()); t.source.scaleMode = 'nearest'; cache.set(key, t); } return t;
}
/** Digit with a 1px dark outline, drawn white so it can be tinted. */
export function digitTex(ch: string): Texture {
  return cachedCanvas(`digit${ch}`, () => {
    const g = DIGITS[ch]; const w = g[0].length + 2, h = 7;
    const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
      const on = (yy: number, xx: number) => g[yy - 1]?.[xx - 1] === 'h';
      if (on(y, x)) return 'h';
      for (const [dy, dx] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) if (on(y + dy, x + dx)) return 'o';
      return '.';
    }).join(''));
    return canvasOf(rows);
  });
}
/** Posterized radial glow (4 hard bands) so light stays pixel-art. */
export function glowTex(): Texture {
  return cachedCanvas('glow', () => {
    const n = 33, c = document.createElement('canvas'); c.width = c.height = n;
    const ctx = c.getContext('2d')!, img = ctx.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - 16, y - 16) / 16; const a = d < 0.3 ? 0.55 : d < 0.55 ? 0.32 : d < 0.8 ? 0.16 : d < 1 ? 0.07 : 0;
      const i = (y * n + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
    }
    ctx.putImageData(img, 0, 0); return c;
  });
}
/** Data URL of a sprite at a scale, for HTML skill icons. */
export function iconURL(rows: string[], scale: number, tint?: number): string {
  const src = canvasOf(rows, tint === undefined ? undefined : ch => (ch === '.' ? undefined : ch === 'o' ? PAL.o : tint), 1); const c = document.createElement('canvas'); c.width = src.width * scale; c.height = src.height * scale;
  const ctx = c.getContext('2d')!; ctx.imageSmoothingEnabled = false; ctx.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL();
}
