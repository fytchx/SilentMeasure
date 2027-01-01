import type { LoadedMap } from '../world/vigilMap';

/** Minimap (top right) + large see-through overlay. Tap the minimap to toggle the overlay.
 *  Lives in the round socket of the HUD art; rim buttons toggle the overlay and zoom.
 *  Fog of war: only explored tiles are drawn. Frame/icon art can replace the CSS later (classes mm-*). */
type Mode = 'mini' | 'none' | 'both';
/** HD map pins (UI_Pack_HD Batch_03): bosses and elites get their own pins, every other objective the objective pin. */
const ICON_FILE: Record<string, string> = { brazier: 'pin_objective', flag: 'pin_quest', root: 'pin_objective', discovery: 'pin_chest', boss: 'pin_boss', elite: 'pin_elite', oath: 'pin_quest', waystone: 'pin_portal' };
const ICONS: Record<string, HTMLImageElement> = {};
for (const [k, f] of Object.entries(ICON_FILE)) { const im = new Image(); im.src = `hd/${f}.webp`; ICONS[k] = im; }
export class Minimap {
  mode: Mode = 'mini';
  /** tiles shown across the minimap (zoom buttons change it) */
  view = 60;
  private base: HTMLCanvasElement; private fog: HTMLCanvasElement; private seen: Uint8Array;
  private mini = document.createElement('canvas'); private big = document.createElement('canvas');
  private wrapMini: HTMLDivElement; private wrapBig = document.createElement('div');
  private label: HTMLDivElement;
  done = new Set<string>();
  constructor(private map: LoadedMap, img: HTMLImageElement) {
    const { w, h } = map.def;
    this.base = document.createElement('canvas'); this.base.width = w; this.base.height = h; this.base.getContext('2d')!.drawImage(img, 0, 0);
    this.fog = document.createElement('canvas'); this.fog.width = w; this.fog.height = h; this.seen = new Uint8Array(w * h);
    // HUD hosts: #mm (round socket in the HUD art), #region (name plaque), rim buttons #b-map / #b-zin / #b-zout.
    this.wrapMini = document.getElementById('mm') as HTMLDivElement; this.label = document.getElementById('region') as HTMLDivElement;
    this.wrapBig.className = 'mm-big'; this.mini.width = this.mini.height = 120; this.big.width = this.big.height = 400;
    this.wrapMini.append(this.mini); this.wrapBig.append(this.big);
    const title = document.createElement('div'); title.className = 'mm-title'; title.textContent = map.def.name; this.wrapBig.append(title);
    document.body.append(this.wrapBig);
    const toggle = () => { this.mode = this.mode === 'both' ? 'mini' : 'both'; this.apply(); };
    this.wrapMini.onclick = toggle; this.wrapBig.onclick = toggle; document.getElementById('b-map')!.onclick = toggle;
    document.getElementById('b-zin')!.onclick = () => { this.view = Math.max(30, this.view - 15); };
    document.getElementById('b-zout')!.onclick = () => { this.view = Math.min(105, this.view + 15); };
    this.apply();
  }
  private apply() {
    this.wrapBig.style.display = this.mode === 'both' ? 'flex' : 'none';
  }
  reveal(px: number, py: number, r = 16) {
    const T = this.map.def.tile, cx = Math.floor(px / T), cy = Math.floor(py / T), { w, h } = this.map.def; let changed = false;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h || (x - cx) ** 2 + (y - cy) ** 2 > r * r || this.seen[y * w + x]) continue;
      this.seen[y * w + x] = 1; changed = true;
    }
    if (changed) { const g = this.fog.getContext('2d')!; g.globalCompositeOperation = 'source-over'; g.drawImage(this.base, 0, 0);
      const im = g.getImageData(0, 0, w, h); for (let i = 0; i < w * h; i++) if (!this.seen[i]) im.data[i * 4 + 3] = 0; g.putImageData(im, 0, 0); }
  }
  /** Hub instances are fully known: no fog. */
  revealAll() { this.seen.fill(1); const g = this.fog.getContext('2d')!; g.drawImage(this.base, 0, 0); }
  regionAt(px: number, py: number) {
    const T = this.map.def.tile; let best = '', bd = 1e9;
    for (const r of Object.values(this.map.def.regions)) { const d = Math.hypot(r.c[0] - px / T, r.c[1] - py / T); if (d < bd) { bd = d; best = r.name; } }
    return bd < 30 ? best : 'The Ashen Wilds';
  }
  draw(px: number, py: number, t: number, foes: { x: number; y: number; elite?: boolean }[] = []) {
    if (this.mode === 'none') return;
    const T = this.map.def.tile, { w, h } = this.map.def;
    this.label.textContent = this.regionAt(px, py);
    // minimap: 60x60 tiles around the hero, 2x zoom
    const g = this.mini.getContext('2d')!; g.imageSmoothingEnabled = false; const V = this.view, s = this.mini.width / V;
    g.fillStyle = '#07080b'; g.fillRect(0, 0, 120, 120);
    const ox = px / T - V / 2, oy = py / T - V / 2; g.drawImage(this.fog, -ox * s, -oy * s, w * s, h * s);
    this.marks(g, (x, y) => [(x / T - ox) * s, (y / T - oy) * s], Math.min(1.4, Math.max(0.7, 60 / V)), t, foes);
    this.dot(g, 60, 60, t);
    if (this.mode === 'both') {
      const b = this.big.getContext('2d')!; b.imageSmoothingEnabled = false; const k = this.big.width / w;
      b.clearRect(0, 0, 400, 400); b.drawImage(this.fog, 0, 0, w * k, h * k);
      this.marks(b, (x, y) => [(x / T) * k, (y / T) * k], 1.4, t, []);
      b.font = 'bold 10px Georgia'; b.textAlign = 'center'; b.fillStyle = '#d8c79a';
      for (const r of Object.values(this.map.def.regions)) { const i = r.c[1] * w + r.c[0]; if (this.seen[i]) b.fillText(r.name, r.c[0] * k, r.c[1] * k - 14); }
      this.dot(b, (px / T) * k, (py / T) * k, t);
    }
  }
  private marks(g: CanvasRenderingContext2D, at: (x: number, y: number) => number[], z: number, t: number, foes: { x: number; y: number; elite?: boolean }[]) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const f of foes) { const [x, y] = at(f.x, f.y); g.fillStyle = f.elite ? '#ff5a3a' : '#a33'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, f.elite ? 3 : 2, f.elite ? 3 : 2); }
    const T = this.map.def.tile, { w } = this.map.def;
    for (const o of this.map.def.objectives) {
      const p = this.map.byId.get(o.at[0]); if (!p) continue;
      const known = this.seen[Math.floor(p.y / T) * w + Math.floor(p.x / T)];
      const [x, y] = at(p.x, p.y); const im = ICONS[o.icon];
      if (known && im?.complete && im.naturalWidth) {
        const h = Math.round(13 * z), w = Math.round(h * im.naturalWidth / im.naturalHeight);
        g.globalAlpha = this.done.has(o.id) ? 0.4 : 1; g.imageSmoothingEnabled = true; g.drawImage(im, Math.round(x - w / 2), Math.round(y - h / 2), w, h); g.imageSmoothingEnabled = false; g.globalAlpha = 1;
      } else { g.font = `bold ${Math.round(9 * z)}px Georgia`; g.fillStyle = '#8a7a5a'; g.fillText('?', x, y); }
    }
  }
  private dot(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
    const r = 3 + Math.sin(t * 5) * 0.8; g.fillStyle = 'rgba(255,217,138,0.35)'; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.fill();
    g.fillStyle = '#ffe9b0'; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4); g.fillStyle = '#3a2a14'; g.strokeStyle = '#3a2a14'; g.lineWidth = 1; g.strokeRect(Math.round(x) - 2.5, Math.round(y) - 2.5, 5, 5);
  }
}
