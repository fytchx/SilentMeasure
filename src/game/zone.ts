/** First survivor map: a large ruined field. Hand-tuned layout seeded by a fixed hash (same map every run).
 *  Replace with a hand-built map or Tiled export later; anything that returns string rows works. */
function h(x: number, y: number, s = 0) { let v = x * 374761393 + y * 668265263 + s * 982451653; v = (v ^ (v >> 13)) * 1274126177; return ((v ^ (v >> 16)) >>> 0) / 4294967295; }
export function makeField(W = 90, H = 70): string[] {
  const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '#' : '.') as string));
  const blob = (cx: number, cy: number, rx: number, ry: number, ch: string, s: number) => {
    for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
      if (x < 1 || y < 1 || x > W - 2 || y > H - 2) continue;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d < 1 - h(x, y, s) * 0.35) g[y][x] = ch;
    }
  };
  for (let i = 0; i < 40; i++) blob(Math.floor(h(i, 1) * W), Math.floor(h(i, 2) * H), 3 + Math.floor(h(i, 3) * 5), 2 + Math.floor(h(i, 4) * 3), ',', i);
  for (let i = 0; i < 6; i++) blob(Math.floor(h(i, 5) * W), Math.floor(h(i, 6) * H), 3 + Math.floor(h(i, 7) * 3), 2 + Math.floor(h(i, 8) * 2), '~', i + 50);
  // ruins: short broken wall pieces
  for (let i = 0; i < 26; i++) {
    const x0 = 3 + Math.floor(h(i, 9) * (W - 10)), y0 = 3 + Math.floor(h(i, 10) * (H - 8)), horiz = h(i, 11) > 0.5, len = 3 + Math.floor(h(i, 12) * 5);
    for (let k = 0; k < len; k++) { const x = horiz ? x0 + k : x0, y = horiz ? y0 : y0 + k; if (h(x, y, 7) > 0.18) g[y][x] = k === 0 && h(i, 13) > 0.4 ? 'T' : '#'; }
  }
  const cx = W >> 1, cy = H >> 1; // clear the start
  for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 6; x <= cx + 6; x++) g[y][x] = '.';
  g[cy][cx] = 'S';
  // torches flanking the start, so the first screen shows the lighting
  for (const [dx, dy] of [[-3, -3], [3, -3]]) g[cy + dy][cx + dx] = 'T';
  return g.map(r => r.join(''));
}
