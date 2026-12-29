import { Container, Graphics, Renderer, RenderTexture, Sprite, Texture } from 'pixi.js';

/** Test zone: one small hand-made area. Placeholder tiles until Gemini tilesets land. */
export const TILE = 16;
// # wall, . stone floor, , grass, ~ water, T torch wall, D training dummy spot, S spawn
export const TEST_ZONE = [
  '##########T##########T##########',
  '#..............................#',
  '#..,,,,..............,,,,,.....#',
  '#..,,,,,....D...D.....,,,,,....#',
  '#...,,,..............,,,,......#',
  '#..............................#',
  '#......####........####........#',
  '#......#..#........#..#....~~~.#',
  '#......#..#...S....#..#...~~~~.#',
  '#......####........####....~~~.#',
  '#..............................#',
  '#..D......,,,,,,,..........D...#',
  '#.........,,,,,,,,.............#',
  '#..........,,,,,,..............#',
  '#..............................#',
  '#....~~~~.............,,,,.....#',
  '#...~~~~~~...........,,,,,,....#',
  '#....~~~~.....####....,,,,.....#',
  '#.............#..#.............#',
  '#.............####.......D.....#',
  '#..............................#',
  '#..,,,,,,..............,,,.....#',
  '#.,,,,,,,,............,,,,,....#',
  '#..,,,,,,..............,,,.....#',
  '#..............................#',
  '#..............................#',
  '#..............................#',
  '################################',
];
export const solid = (ch: string) => ch === '#' || ch === 'T' || ch === '~';

function hash(x: number, y: number) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }

/** Bakes the whole floor + walls into one texture: one draw call for the map. */
export function bakeZone(renderer: Renderer, rows = TEST_ZONE) {
  const w = rows[0].length, h = rows.length;
  const g = new Graphics();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = rows[y][x], px = x * TILE, py = y * TILE, r = hash(x, y);
    if (c === '#' || c === 'T') {
      g.rect(px, py, TILE, TILE).fill(0x1b222c);
      for (let b = 0; b < 4; b++) g.rect(px + ((b % 2) * 8 + (y % 2) * 4) % 16, py + Math.floor(b / 2) * 8, 7, 7).fill(r > 0.5 ? 0x232b37 : 0x202834);
      g.rect(px, py + TILE - 3, TILE, 3).fill(0x10141b);
      if (c === 'T') { g.circle(px + 8, py + 9, 12).fill({ color: 0xff9a3c, alpha: 0.10 }); g.rect(px + 7, py + 7, 3, 6).fill(0x5a3a22); g.rect(px + 7, py + 3, 3, 4).fill(0xffb347); }
    } else if (c === '~') {
      g.rect(px, py, TILE, TILE).fill(0x0f2a3a); if (r > 0.6) g.rect(px + 3 + r * 6, py + 6, 4, 1).fill(0x2f6a80);
    } else if (c === ',') {
      g.rect(px, py, TILE, TILE).fill(r > 0.5 ? 0x24341f : 0x223020);
      for (let k = 0; k < 3; k++) g.rect(px + hash(x + k, y) * 14, py + hash(x, y + k) * 14, 1, 2).fill(0x3c5530);
    } else {
      g.rect(px, py, TILE, TILE).fill(r > 0.5 ? 0x2a2620 : 0x27231e);
      g.rect(px, py, TILE, 1).fill(0x221e19); g.rect(px, py, 1, TILE).fill(0x221e19);
      if (r > 0.85) g.rect(px + 5, py + 9, 3, 1).fill(0x1d1a16);
    }
  }
  const rt = RenderTexture.create({ width: w * TILE, height: h * TILE, scaleMode: 'nearest' });
  renderer.render({ container: g, target: rt }); g.destroy();
  return { texture: rt as Texture, w, h };
}

export function find(rows: string[], ch: string) {
  const out: { x: number; y: number }[] = [];
  rows.forEach((r, y) => [...r].forEach((c, x) => c === ch && out.push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 })));
  return out;
}

/** Simple training dummy: a post with a straw body. */
export function dummy(): Container {
  const c = new Container(); const g = new Graphics();
  g.ellipse(0, 0, 7, 2).fill({ color: 0x000000, alpha: 0.35 });
  g.rect(-1, -22, 3, 22).fill(0x5a3a22);
  g.rect(-6, -20, 13, 10).fill(0xb89a52); g.rect(-6, -20, 13, 1).fill(0x18100e);
  g.rect(-4, -27, 9, 7).fill(0xc8aa62); g.rect(-9, -18, 19, 2).fill(0x5a3a22);
  c.addChild(g); return c;
}
export { Sprite };
