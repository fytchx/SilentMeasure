// Ash & Ember UI test page: every approved UI part at game size (1 art px = 2 CSS px on a 412-wide phone).
// Not the game: a sandbox for checking art, text fit and touch feel before the cleanup batch.
import { CARDS } from '../game/data';

const W = 206;
const cv = document.getElementById('c') as HTMLCanvasElement;
const ctx = cv.getContext('2d')!;
let H = 457;
function resize() { H = Math.round(innerHeight * W / innerWidth); cv.width = W; cv.height = H; cv.style.height = innerHeight + 'px'; ctx.imageSmoothingEnabled = false; }
addEventListener('resize', resize); resize();

// ---------- assets ----------
const IMG: Record<string, HTMLImageElement> = {};
function load(key: string, url: string) { return new Promise<void>(r => { const i = new Image(); i.onload = () => { IMG[key] = i; r(); }; i.onerror = () => r(); i.src = url; }); }
const U2 = (k: string) => load(k, `./ui2/${k}.png`);
const names = `b37a_panel b37a_primary_disabled b37a_primary_normal b37a_primary_pressed b37a_secondary_normal b37a_secondary_pressed b37a_tab_active b37a_tab_disabled b37a_tab_normal b37a_title_banner b37a_window b37b_close b37b_divider b37b_dropdown b37b_handle b37b_icon_cancel b37b_icon_drag b37b_icon_reset b37b_icon_save b37b_scroll_thumb b37b_scroll_track b37b_slider_knob b37b_slider_track b37b_toggle_off b37b_toggle_on b37b_tooltip hearth_backdrop hud_A hud_B hud_C hud_D hud_E hud_F hud_G1 hud_H hud_I1 hud_I2 hud_I3 hud_J1 hud_J2 title_back title_btn1 title_btn2 title_btn3 title_front title_gate title_vortex u02_lore_plaque u02_progress_bar u02_timeline_card u02_timeline_emberhold u02_timeline_vigil u04_badge u04_flask_empty u04_flask_full u04_g_open u04_g_talk u04_g_touch u04_interact u04_joy_held u04_joy_idle u04_joy_max u04_knob u04_stud u05_boss_bar u05_boss_crest u05_level_hex u05_phase_notch u05_xp_bar u06_card_back u06_card_common u06_card_epic u06_card_legendary u06_card_rare u06_icon_banish u06_icon_reroll u06_icon_skip u06_tag_pill u07_ember_icon u07_node_available u07_node_locked u07_node_maxed u07_node_ranked u07_pip_empty u07_pip_full`.split(' ');
const PINS = ['player', 'ally', 'objective', 'elite', 'boss', 'portal', 'vendor', 'chest', 'quest'];
const STATUS = ['judged', 'crushed', 'illuminated', 'burning', 'chilled', 'slowed', 'stunned', 'blessed', 'shielded', 'regen', 'haste', 'empowered', 'marked', 'rended', 'frenzied', 'scorched', 'unstable', 'charged'];
const HEARTH = ['Flask charges', 'Flask cooldown', 'Flask potency', 'Move speed', 'Luck', 'Max health', 'Armor', 'Might', 'Haste', 'Pickup radius', 'Wisdom', 'Greed', 'Rerolls', 'Banish', 'Skip', 'Revival', 'Starting card'];
const HEARTH_TXT = ['+1 flask charge', '-2 s flask refill', '+10% flask healing', '+3% move speed', '+5% luck', '+20 max health', '+2 armor', '+5% damage', '+4% haste', '+10% pickup radius', '+5% experience', '+8% gold', '+1 reroll per run', '+1 banish per run', '+1 skip per run', 'Revive once per run', 'Start with a card'];

// ---------- pixel text: true-grid bitmap fonts (Micro 5 = M, Pixelify Sans on its 90-unit grid = N), built by tools from the TTFs ----------
type F = 'N' | 'M';
const TXT = '#f6e8c4', DIM = '#b0a692', INK = '#0a0c10', GREEN = '#96dc8c';
type BM = { asc: number; desc: number; cap: number; capTop: number; h: number; g: Record<string, { a: number; r: string[] }> };
let BMF: Record<F, BM>;
const gcache = new Map<string, HTMLCanvasElement>();
function glyph(f: F, c: string, col: string) {
  const k = f + c + col; let cv2 = gcache.get(k); if (cv2) return cv2;
  const g = BMF[f].g[c] ?? BMF[f].g['?']; cv2 = document.createElement('canvas'); cv2.width = g.r[0]?.length || 1; cv2.height = BMF[f].h;
  const x2 = cv2.getContext('2d')!; x2.fillStyle = col;
  g.r.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '1') x2.fillRect(i, j, 1, 1); });
  gcache.set(k, cv2); return cv2;
}
function tw(f: F, t: string) { let w = 0; for (const c of t) w += (BMF[f].g[c] ?? BMF[f].g['?']).a; return w; }
function run(x: number, y: number, t: string, f: F, col: string) { for (const c of t) { ctx.drawImage(glyph(f, c, col), x - 1, y); x += (BMF[f].g[c] ?? BMF[f].g['?']).a; } }
/** y is the top of the capitals. */
function text(x: number, y: number, t: string, f: F, col = TXT, outline = true) {
  x = Math.round(x); y = Math.round(y) - BMF[f].capTop;
  if (outline) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) run(x + ox, y + oy, t, f, INK);
  run(x, y, t, f, col);
}
const ctext = (cx: number, y: number, t: string, f: F, col = TXT, o = true) => text(cx - tw(f, t) / 2, y, t, f, col, o);
function fit(f: F, t: string, w: number) { if (tw(f, t) <= w) return t; while (t && tw(f, t + '...') > w) t = t.slice(0, -1); return t.trimEnd() + '...'; }
function wrap(f: F, t: string, w: number, max: number) {
  const L: string[] = []; let cur = '';
  for (const word of t.split(' ')) { const n = (cur + ' ' + word).trim(); if (tw(f, n) <= w) cur = n; else { L.push(cur); cur = word; } }
  L.push(cur);
  return L.length > max ? [...L.slice(0, max - 1), fit(f, L.slice(max - 1).join(' '), w)] : L;
}

// ---------- drawing helpers ----------
const img = (k: string, x: number, y: number) => { const i = IMG[k]; if (i) ctx.drawImage(i, Math.round(x), Math.round(y)); };
function stretch(k: string, cap: number, x: number, y: number, w: number) {
  const i = IMG[k]; if (!i) return; const h = i.height; x = Math.round(x); y = Math.round(y);
  ctx.drawImage(i, 0, 0, cap, h, x, y, cap, h);
  ctx.drawImage(i, Math.floor(i.width / 2), 0, 1, h, x + cap, y, w - 2 * cap, h);
  ctx.drawImage(i, i.width - cap, 0, cap, h, x + w - cap, y, cap, h);
}
function nine(k: string, b: number, x: number, y: number, w: number, h: number, m = 0) {
  // Corners as painted; edges and centre are tiled (never scaled) so the stone texture keeps its pixel size.
  const i = IMG[k]; if (!i) return; const iw = i.width, ih = i.height; x = Math.round(x); y = Math.round(y);
  const tile = (sx0: number, sy0: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => {
    for (let ty = 0; ty < dh; ty += sh) for (let tx = 0; tx < dw; tx += sw) {
      const cw = Math.min(sw, dw - tx), ch = Math.min(sh, dh - ty); ctx.drawImage(i, sx0, sy0, cw, ch, x + dx + tx, y + dy + ty, cw, ch);
    }
  };
  // m trims the source so the tile repeats only the calm middle of the plate (no seams from the painted inner bevel).
  const cw = iw - 2 * b - 2 * m, chh = ih - 2 * b - 2 * m;
  tile(b + m, b + m, cw, chh, b, b, w - 2 * b, h - 2 * b);
  tile(b + m, 0, cw, b, b, 0, w - 2 * b, b); tile(b + m, ih - b, cw, b, b, h - b, w - 2 * b, b);
  tile(0, b + m, b, chh, 0, b, b, h - 2 * b); tile(iw - b, b + m, b, chh, w - b, b, b, h - 2 * b);
  ctx.drawImage(i, 0, 0, b, b, x, y, b, b); ctx.drawImage(i, iw - b, 0, b, b, x + w - b, y, b, b);
  ctx.drawImage(i, 0, ih - b, b, b, x, y + h - b, b, b); ctx.drawImage(i, iw - b, ih - b, b, b, x + w - b, y + h - b, b, b);
}
function ring(cx: number, cy: number, r0: number, r1: number, col: string, frac = 1, onlyDark = false) {
  const x0 = Math.floor(cx - r1 - 1), y0 = Math.floor(cy - r1 - 1), n = Math.ceil(2 * r1 + 3);
  const d = ctx.getImageData(x0, y0, n, n); const p = d.data;
  const c = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16), col.length > 7 ? parseInt(col.slice(7, 9), 16) : 255];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = x0 + i + 0.5 - cx, dy = y0 + j + 0.5 - cy, dd = Math.hypot(dx, dy);
    if (dd < r0 || dd >= r1) continue;
    if (((Math.atan2(dx, -dy) / (2 * Math.PI)) + 1) % 1 > frac) continue;
    const o = (j * n + i) * 4;
    if (onlyDark && !(p[o + 3] && p[o] + p[o + 1] + p[o + 2] < 150)) continue;
    const a = c[3] / 255; p[o] = p[o] * (1 - a) + c[0] * a; p[o + 1] = p[o + 1] * (1 - a) + c[1] * a; p[o + 2] = p[o + 2] * (1 - a) + c[2] * a; p[o + 3] = 255;
  }
  ctx.putImageData(d, x0, y0);
}
function circleImg(k: string, cx: number, cy: number, r: number) {
  const i = IMG[k]; if (!i) return; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.drawImage(i, cx - r, cy - r, 2 * r, 2 * r); ctx.imageSmoothingEnabled = false; ctx.restore();
}
function rect(x: number, y: number, w: number, h: number, c: string) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function hourglassIcon(x: number, y: number) {
  rect(x, y, 5, 1, '#eccc78'); rect(x, y + 8, 5, 1, '#eccc78');
  [[1, 3], [1, 3], [2, 2], [2, 2], [2, 2], [1, 3], [1, 3]].forEach(([a, b], i) => rect(x + a, y + 1 + i, b - a + 1, 1, i >= 5 ? '#fae2a0' : '#968259'));
}
function skullIcon(x: number, y: number) {
  const B = '#e6dec8'; rect(x + 1, y, 5, 5, B); rect(x, y + 1, 7, 2, B); rect(x + 2, y + 2, 1, 1, INK); rect(x + 4, y + 2, 1, 1, INK); rect(x + 2, y + 5, 3, 2, B); rect(x + 3, y + 5, 1, 1, INK);
}

// ---------- test values ----------
const V = {
  name: 'Zane', spec: 'Templar', cls: 'Paladin', lvl: 14, hp: 72, xp: 62, party: 2, longQuests: false, boss: true, mapR: 25,
  runLvl: 7, runXp: 45, time: '8:42', kills: '142',
};
const SPECS = ['Templar', 'Lightbringer', 'Crusader', 'Juggernaut', 'Fury', 'Bloodthirsty', 'Pyromancer', 'Arcanist', 'Stormcaller'];
const CLASS_OF: Record<string, string> = { Templar: 'Paladin', Lightbringer: 'Paladin', Crusader: 'Paladin', Juggernaut: 'Warrior', Fury: 'Warrior', Bloodthirsty: 'Warrior', Pyromancer: 'Mage', Arcanist: 'Mage', Stormcaller: 'Mage' };

// ---------- state ----------
type Scr = 'title' | 'loading' | 'hud' | 'levelup' | 'hearth' | 'settings' | 'icons';
let scr: Scr = 'title';
const st = {
  joy: { on: false, id: -1, ox: 0, oy: 0 }, cd: [0, 0, 0, 0], flask: 2, flaskT: 0, glyph: 0,
  load: 0, cardsAt: 0, pick: -1, rer: 2, ban: 1, skip: 1,
  nodes: [3, 1, 1, -1, -1, 2, -1, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0], sel: 0, embers: 1240, upPress: 0,
  tab: 0, tog: [true, false, true], slider: 0.5, quality: 2, press: '' as string, toast: '', toastT: 0,
};
function setScr(s: Scr) { scr = s; (document.getElementById('scr') as HTMLSelectElement).value = s; if (s === 'loading') st.load = 0; }

// ---------- screens ----------
let t = 0;
let showLogo = false;
// The logo is painted art, not pixel art: it sits over the canvas at the phone's full resolution instead of being squashed into art pixels.
const logoEl = document.createElement('img'); logoEl.src = './ui/logo.png';
Object.assign(logoEl.style, { position: 'fixed', left: '50%', transform: 'translateX(-50%)', top: '0', pointerEvents: 'none', zIndex: '1', display: 'none' });
document.body.appendChild(logoEl);
function drawTitle() {
  rect(0, 0, W, H, '#0a0c12');
  const y0 = Math.max(0, H - 446);
  img('title_back', 0, y0); img('title_gate', 0, y0);
  ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 2); img('title_vortex', 0, y0); ctx.globalAlpha = 1;
  img('title_front', 0, y0);
  showLogo = scr === 'title';
  const by = H - 119;
  const btn = (k: string, w: number, y: number, label: string, f: F, id: string) => {
    if (st.press === id) ctx.filter = 'brightness(0.75)'; img(k, (W - w) / 2, y); ctx.filter = 'none';
    ctext(W / 2, y + (f === 'N' ? 14 : 9) + (st.press === id ? 1 : 0), label, f); hits.push({ x: (W - w) / 2, y, w, h: 38, id });
  };
  btn('title_btn1', 147, by, 'Begin Vigil', 'N', 'begin'); btn('title_btn2', 115, by + 40, 'The Hearth', 'N', 'hearth'); btn('title_btn3', 92, by + 80, 'Settings', 'M', 'settings');
}
const LORE = ['Emberhold once stood where the ash now falls. Its bells still ring at dusk.', 'The Chronolith remembers every vigil that failed.', 'Light a brazier and the dead will hesitate.'];
function drawLoading() {
  rect(0, 0, W, H, '#121418');
  const cy = Math.round(H / 2 - 120);
  img(st.load < 0.5 ? 'u02_timeline_emberhold' : 'u02_timeline_vigil', 43, cy); img('u02_timeline_card', 43, cy);
  stretch('u02_lore_plaque', 8, 28, cy + 180, 150);
  wrap('M', LORE[Math.floor(t / 4) % LORE.length], 130, 2).forEach((l, k) => ctext(W / 2, cy + 184 + k * 7, l, 'M', DIM, false));
  stretch('u02_progress_bar', 8, 28, cy + 210, 150); rect(36, cy + 213, 134 * Math.min(1, st.load), 3, '#e8a23c');
  img('u02_hourglass_' + (Math.floor(t * 6) % 6), 97, cy + 226);
}
function world() {
  const ox = -180, oy = -300;
  for (let i = 3; i <= 4; i++) for (let j = 3; j <= 5; j++) { const k = `g_${i}_${j}`; if (IMG[k]) ctx.drawImage(IMG[k], ox + (i - 3) * 512, oy + (j - 3) * 512); }
  const gh = IMG.ghoul; if (gh) for (const [x, y] of [[40, 200], [150, 170], [160, 280], [30, 300], [120, 130], [70, 120]]) ctx.drawImage(gh, 0, 0, 24, 33, x, y + Math.round(Math.sin(t * 3 + x) * 1), 24, 33);
  const hero = IMG.hero; if (hero) ctx.drawImage(hero, 0, 0, 64, 64, 71, Math.round(H / 2 - 30), 64, 64);
}
const EMB = ['card_zeal', 'card_blade', 'card_fort'];
function drawHUD(dim = false) {
  world();
  // run strip, banner, portrait ring, level badge
  img('hud_H', 0, 39);
    rect(50, 40, 5, 9, '#404c58'); rect(87, 40, 9, 9, '#404c58');
  hourglassIcon(50, 40); text(58, 42, V.time, 'M'); const kx = Math.max(88, 58 + tw('M', V.time) + 6); skullIcon(kx, 41); text(kx + 10, 42, V.kills, 'M');
  img('hud_A', 0, 0);
  ring(23, 23, 0, 15, '#403a38'); circleImg('portrait_templar', 23, 23, 15);
  img('hud_B', 0, 0); ring(23, 23, 16.6, 19.4, '#4a92ff', V.xp / 100, true);
  img('hud_C', 32, 31); ctext(39.5, 36, String(V.lvl), 'M');
  const nm = V.name.slice(0, 12); const nw = Math.max(tw('M', nm) + 12, 24); stretch('hud_D', 6, 44, 3, nw); text(50, 7, nm, 'M');
  img('hud_E', 46, 16); text(51, 18, V.spec, 'M'); text(53 + tw('M', V.spec + ' '), 18, V.cls, 'M', DIM);
  img('hud_F', 42, 27); const mx = 1800, hp = Math.round(mx * V.hp / 100);
  rect(45, 29, 86 * V.hp / 100, 7, '#aa2422'); rect(45, 29, 86 * V.hp / 100, 1, '#e45848');
  const ht = `${hp.toLocaleString()} / ${mx.toLocaleString()}`; text(42 + (92 - tw('M', ht)) / 2, 30, ht, 'M');
  img('hud_G1', 132, 15);
  // party
  const party = [['Hark', 40, 80], ['Lyra', 70, 50], ['WWWWWWWWWWWW', 20, 30]].slice(0, V.party);
  party.forEach(([n, l, h], i) => {
    const y = 56 + i * 24; ring(12, y + 11, 0, 8, '#282c36'); circleImg(EMB[i], 12, y + 11, 6);
    img('hud_I1', 1, y); ring(11, y + 11, 7.6, 9.4, '#4a92ff', (l as number) / 100, true);
    const pw = Math.max(tw('M', n as string) + 10, 18); stretch('hud_I2', 4, 22, y + 3, pw); text(27, y + 4, n as string, 'M');
    img('hud_I3', 22, y + 12); rect(24, y + 13, 48 * (h as number) / 100, 3, '#aa2422');
  });
  // minimap (engine ring, resizable)
  const r = V.mapR, cx = W - r - 1, cy = r + 1;
  ring(cx, cy, 0, r - 3, '#242a24'); ring(cx, cy, r - 3, r, '#b0843e'); ring(cx, cy, r - 1, r, '#ecc878'); ring(cx, cy, r - 4, r - 3, '#14161a');
  const pin = (k: string, dx: number, dy: number) => { if (Math.hypot(dx, dy) < r - 7) img('u05_pin_' + k, cx + dx - 3, cy + dy - 3); };
  pin('player', 0, 0); pin('objective', r * 0.4, -r * 0.3); pin('boss', -r * 0.5, r * 0.2); pin('ally', 5, 4); pin('portal', r * 0.1, r * 0.55);
  img('hud_J1', cx - 7, 0); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) img('hud_J2', Math.round(cx + dx * r) - 2, Math.round(cy + dy * r) - 2);
  // quests: outlined text only, wraps to 2 lines then ellipsis
  const Q: [string, string, boolean][] = V.longQuests
    ? [['Rekindle the Vigil', '0/3', false], ['Slay the Hollow Bellringer before the fourth chime', '0/1', false], ['Purge the Bough', '3/3', true]]
    : [['Rekindle the Vigil', '1/3', false], ['Hold the Ford', '0/20s', false], ['Purge the Bough', '3/3', true]];
  let yy = Math.max(56, 2 * r + 6); const qw = 63, qx = W - 66;
  for (const [q, p, done] of Q) {
    const col = done ? GREEN : TXT; const lines = wrap('M', q, qw - tw('M', p) - 4, 2);
    lines.forEach((l, i) => { text(qx, yy, l, 'M', col); if (i === lines.length - 1) text(qx + qw - tw('M', p), yy, p, 'M', col); yy += 8; });
    yy += 3;
  }
  if (V.boss) {
    const x = (W - 150) / 2, y = Math.max(yy, 100) + 6; stretch('u05_boss_bar', 8, x, y, 150); rect(x + 8, y + 3, 134 * 0.68, 3, '#aa2422');
    img('u05_boss_crest', W / 2 - 8, y - 6); for (const f of [0.33, 0.66]) img('u05_phase_notch', x + 8 + 134 * f, y);
    ctext(W / 2, y + 11, 'Hollow Bellringer', 'M');
  }
  if (dim) { rect(0, 0, W, H, '#000000aa'); return; }
  // xp bar + level
  stretch('u05_xp_bar', 6, 0, H - 7, W); rect(6, H - 5, 194 * V.runXp / 100, 3, '#4a92ff');
  img('u05_level_hex', W / 2 - 6, H - 14); ctext(W / 2, H - 11, String(V.runLvl), 'M', TXT, false);
  // joystick
  const jx = 40, jy = H - 52; const jd = Math.hypot(st.joy.ox, st.joy.oy);
  img(!st.joy.on ? 'u04_joy_idle' : jd >= 15 ? 'u04_joy_max' : 'u04_joy_held', jx - 30, jy - 30); img('u04_knob', jx - 11 + st.joy.ox, jy - 11 + st.joy.oy);
  hits.push({ x: 0, y: H - 110, w: 90, h: 110, id: 'joy' });
  // spells
  const SP: [number, number, number, string][] = [[W - 30, H - 40, 17, 'card_verdict_count'], [W - 62, H - 30, 13, 'card_storm_count'], [W - 56, H - 64, 13, 'card_aegis_bounce'], [W - 24, H - 76, 13, 'card_ground_r']];
  SP.forEach(([x, y, rr, k], i) => spell(x, y, rr, k, st.cd[i], 'spell' + i));
  // flask
  const fx = W - 92, fy = H - 24; img(st.flask ? 'u04_flask_full' : 'u04_flask_empty', fx - 10, fy - 10);
  if (st.flask < 2) { ring(fx, fy, 0, 11, '#00000088', 1 - st.flaskT / 20); }
  img('u04_badge', fx + 4, fy + 2); ctext(fx + 8.5, fy + 4, String(st.flask), 'M', TXT, false); hits.push({ x: fx - 11, y: fy - 11, w: 22, h: 22, id: 'flask' });
  // interact
  const G = [['u04_g_talk', 'Talk'], ['u04_g_touch', 'Touch'], ['u04_g_open', 'Open']][st.glyph];
  const iw = tw('N', G[1]) + 30; stretch('u04_interact', 6, W / 2 - iw / 2, H - 100, iw); img(G[0], W / 2 - iw / 2 + 4, H - 98); text(W / 2 - iw / 2 + 17, H - 97, G[1], 'N');
  hits.push({ x: W / 2 - iw / 2, y: H - 100, w: iw, h: 14, id: 'interact' });
}
function spell(cx: number, cy: number, r: number, k: string, cd: number, id: string) {
  ring(cx, cy, 0, r - 2, '#18161a'); circleImg(k, cx, cy, r - 3);
  if (cd > 0) ring(cx, cy, 0, r - 2, '#000000a0', cd);
  ring(cx, cy, r - 2, r, '#b0843e'); ring(cx, cy, r - 1, r, '#ecc878'); ring(cx, cy, r - 3, r - 2, '#14161a');
  for (const a of [0, 90, 180, 270]) img('u04_stud', cx + Math.round(Math.sin(a * Math.PI / 180) * r) - 3, cy - Math.round(Math.cos(a * Math.PI / 180) * r) - 3);
  hits.push({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, id });
}
const RAR = ['common', 'rare', 'epic', 'legendary'];
function drawLevelup() {
  drawHUD(true);
  const top = Math.round(H / 2 - 110);
  ctext(W / 2, top, `Level ${V.runLvl + 1}`, 'N'); ctext(W / 2, top + 12, 'Choose a blessing', 'M', DIM);
  for (let i = 0; i < 3; i++) {
    const c = CARDS[(st.cardsAt + i) % CARDS.length]; const x = 4 + i * 67, y = top + 30 - (st.pick === i ? 4 : 0);
    img('u06_card_' + RAR[(st.cardsAt + i) % 4], x, y);
    if (IMG['card_' + c.id]) { ctx.imageSmoothingEnabled = true; ctx.drawImage(IMG['card_' + c.id], x + 14, y + 16, 32, 32); ctx.imageSmoothingEnabled = false; }
    ctext(x + 30, y + 53, fit('M', c.name, 46), 'M', TXT, false);
    wrap('M', c.text, 46, 2).forEach((l, k) => ctext(x + 30, y + 64 + k * 8, l, 'M', DIM, false));
    hits.push({ x, y, w: 60, h: 88, id: 'card' + i });
  }
  const by = top + 130;
  ([['u06_icon_reroll', 'Reroll', st.rer, 'reroll'], ['u06_icon_banish', 'Banish', st.ban, 'banish'], ['u06_icon_skip', 'Skip', st.skip, 'skip']] as [string, string, number, string][]).forEach(([k, lab, n, id], i) => {
    const x = 30 + i * 56; if (!n) ctx.globalAlpha = 0.4; img(k, x, by); text(x + 15, by + 2, `${lab} ${n}`, 'M'); ctx.globalAlpha = 1; hits.push({ x: x - 2, y: by - 2, w: 50, h: 16, id });
  });
  text(6, by + 24, `Cards ${st.cardsAt + 1}-${st.cardsAt + 3} of ${CARDS.length}. Reroll steps through every card.`, 'M', DIM);
}
function drawHearth() {
  rect(0, 0, W, H, '#0c0c0e'); img('hearth_backdrop', 0, H - 515);
  const top = Math.max(60, Math.round(H / 2 - 190));
  nine('b37a_window', 18, 5, top + 8, 196, 340, 4); stretch('b37a_title_banner', 10, (W - 110) / 2, top, 110); ctext(W / 2, top + 5, 'The Hearth', 'N');
  img('u07_ember_icon', 150, top + 28); text(162, top + 29, st.embers.toLocaleString(), 'N');
  const ST = ['u07_node_available', 'u07_node_ranked', 'u07_node_ranked', 'u07_node_maxed'];
  for (let i = 0; i < 17; i++) {
    const x = 18 + (i % 5) * 36, y = top + 44 + Math.floor(i / 5) * 40; const n = st.nodes[i];
    img(n < 0 ? 'u07_node_locked' : ST[n], x, y); if (n < 0) ctx.globalAlpha = 0.45; img(`u07_h${String(i).padStart(2, '0')}`, x + 4, y + 4); ctx.globalAlpha = 1;
    for (let p = 0; p < 3; p++) img(p < Math.max(0, n) ? 'u07_pip_full' : 'u07_pip_empty', x + 5 + p * 5, y + 26);
    if (st.sel === i) { ctx.strokeStyle = '#ecc878'; ctx.lineWidth = 1; ctx.strokeRect(x - 1.5, y - 1.5, 27, 27); }
    hits.push({ x, y, w: 24, h: 24, id: 'node' + i });
  }
  const iy = top + 44 + 4 * 40 + 4; img('b37b_divider', 24, iy); img('b37b_divider', 122, iy);
  text(18, iy + 8, HEARTH[st.sel], 'N'); text(18, iy + 20, HEARTH_TXT[st.sel], 'M', DIM);
  const n = st.nodes[st.sel]; text(18, iy + 30, n < 0 ? 'Locked. Rank the node before it.' : n >= 3 ? 'Maxed' : `Rank ${n} of 3   Cost 120`, 'M', n >= 3 ? GREEN : TXT);
  const bk = n < 0 || n >= 3 ? 'b37a_primary_disabled' : st.press === 'upgrade' ? 'b37a_primary_pressed' : 'b37a_primary_normal';
  img(bk, (W - 60) / 2, top + 314); ctext(W / 2, top + 319 + (st.press === 'upgrade' ? 1 : 0), 'Upgrade', 'N', bk.includes('disabled') ? DIM : TXT);
  hits.push({ x: (W - 60) / 2, y: top + 314, w: 60, h: 16, id: 'upgrade' });
  img('b37b_close', 180, top + 14); hits.push({ x: 176, y: top + 10, w: 22, h: 22, id: 'close' });
}
function drawSettings() {
  drawTitle(); hits.length = 0; rect(0, 0, W, H, '#00000096');
  const top = Math.round(H / 2 - 100);
  nine('b37a_window', 18, 8, top + 8, 190, 196, 4); stretch('b37a_title_banner', 10, (W - 100) / 2, top, 100); ctext(W / 2, top + 5, 'Settings', 'N');
  img('b37b_close', 180, top + 12); hits.push({ x: 176, y: top + 8, w: 22, h: 22, id: 'close' });
  ['Game', 'Video', 'Audio'].forEach((tn, k) => { img(st.tab === k ? 'b37a_tab_active' : 'b37a_tab_normal', 22 + k * 56, top + 30); ctext(42 + k * 56, top + 33, tn, 'M', st.tab === k ? TXT : DIM, false); hits.push({ x: 22 + k * 56, y: top + 30, w: 40, h: 14, id: 'tab' + k }); });
  let y = top + 54;
  const labels = [['Auto attack', 'Screen shake', 'Damage numbers'], ['Post grade', 'Ambience', 'Show FPS'], ['Music', 'Effects', 'Bells']][st.tab];
  labels.forEach((lab, k) => { text(24, y + 2, lab, 'M'); img(st.tog[k] ? 'b37b_toggle_on' : 'b37b_toggle_off', 160, y); hits.push({ x: 150, y: y - 3, w: 40, h: 18, id: 'tog' + k }); y += 18; });
  text(24, y + 2, st.tab === 2 ? 'Volume' : 'Joystick size', 'M'); stretch('b37b_slider_track', 4, 110, y + 3, 70); img('b37b_slider_knob', 110 + st.slider * 60, y); hits.push({ x: 104, y: y - 4, w: 82, h: 20, id: 'slider' }); y += 20;
  text(24, y + 3, 'Quality', 'M'); stretch('b37b_dropdown', 5, 110, y, 70); text(116, y + 3, ['Low', 'Medium', 'High'][st.quality], 'M'); hits.push({ x: 110, y, w: 70, h: 14, id: 'drop' }); y += 22;
  img('b37b_divider', 24, y); img('b37b_divider', 122, y); y += 10;
  img(st.press === 'custom' ? 'b37a_secondary_pressed' : 'b37a_secondary_normal', 24, y); ctext(54, y + 4, 'Customize HUD', 'M', TXT, false); hits.push({ x: 24, y, w: 60, h: 16, id: 'custom' });
  img(st.press === 'done' ? 'b37a_primary_pressed' : 'b37a_primary_normal', 122, y); ctext(152, y + 4, 'Done', 'N'); hits.push({ x: 122, y, w: 60, h: 16, id: 'done' });
}
function drawIcons() {
  rect(0, 0, W, H, '#1a1d22'); ctext(W / 2, 10, 'Status icons (B46), game size', 'N');
  STATUS.forEach((s, i) => { const x = 6 + (i % 2) * 100, y = 28 + Math.floor(i / 2) * 16; img('b46_' + s, x, y); text(x + 14, y + 1, s[0].toUpperCase() + s.slice(1), 'M'); });
  const y0 = 28 + 9 * 16 + 10; ctext(W / 2, y0, 'Minimap pins (U05)', 'N');
  PINS.forEach((p, i) => { const x = 6 + (i % 3) * 66, y = y0 + 16 + Math.floor(i / 3) * 14; img('u05_pin_' + p, x, y); text(x + 11, y, p[0].toUpperCase() + p.slice(1), 'M'); });
  const y1 = y0 + 70; ctext(W / 2, y1, 'Hearth icons (U07)', 'N');
  for (let i = 0; i < 17; i++) img(`u07_h${String(i).padStart(2, '0')}`, 6 + (i % 9) * 22, y1 + 14 + Math.floor(i / 9) * 20);
  const y2 = y1 + 62; ctext(W / 2, y2, 'Customize icons and tooltip (B37b)', 'N');
  ['save', 'reset', 'cancel', 'drag'].forEach((k, i) => img('b37b_icon_' + k, 20 + i * 20, y2 + 14)); img('b37b_handle', 110, y2 + 16);
  nine('b37b_tooltip', 4, 20, y2 + 32, 166, 30); wrap('M', 'Judged: takes 15% more damage from Verdict and Aegis Throw for 4 s.', 154, 3).forEach((l, k) => text(26, y2 + 37 + k * 8, l, 'M'));
  const y3 = y2 + 72; ['u06_tag_pill'].forEach(k => { stretch(k, 3, 20, y3, 40); text(25, y3, 'Synergy', 'M'); });
  img('b37b_scroll_track', 190, 40); img('b37b_scroll_thumb', 190, 50);
}

// ---------- input ----------
type Hit = { x: number; y: number; w: number; h: number; id: string };
const hits: Hit[] = [];
const toArt = (e: PointerEvent) => ({ x: e.clientX * W / innerWidth, y: e.clientY * H / innerHeight });
function hitAt(x: number, y: number) { for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.id; } return ''; }
function toast(s: string) { st.toast = s; st.toastT = 2.5; }
cv.addEventListener('pointerdown', e => {
  const { x, y } = toArt(e); const id = hitAt(x, y);
  if (id === 'joy' && !st.joy.on) { st.joy.on = true; st.joy.id = e.pointerId; moveJoy(x, y); return; }
  if (id === 'slider') { st.press = 'slider'; st.slider = Math.max(0, Math.min(1, (x - 115) / 60)); return; }
  st.press = id;
});
function moveJoy(x: number, y: number) { let dx = x - 40, dy = y - (H - 52); const d = Math.hypot(dx, dy); if (d > 21) { dx *= 21 / d; dy *= 21 / d; } st.joy.ox = Math.round(dx); st.joy.oy = Math.round(dy); }
cv.addEventListener('pointermove', e => { const { x, y } = toArt(e); if (st.joy.on && e.pointerId === st.joy.id) moveJoy(x, y); else if (st.press === 'slider') st.slider = Math.max(0, Math.min(1, (x - 115) / 60)); });
const up = (e: PointerEvent) => {
  if (st.joy.on && e.pointerId === st.joy.id) { st.joy = { on: false, id: -1, ox: 0, oy: 0 }; return; }
  const { x, y } = toArt(e); const id = hitAt(x, y); const was = st.press; st.press = '';
  if (!id || id !== was) return; act(id);
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
function act(id: string) {
  if (id === 'begin') setScr('loading');
  else if (id === 'hearth') setScr('hearth');
  else if (id === 'settings') setScr('settings');
  else if (id === 'close' || id === 'done') setScr('title');
  else if (id.startsWith('spell')) { const i = +id[5]; if (!st.cd[i]) st.cd[i] = 1; }
  else if (id === 'flask') { if (st.flask > 0) { st.flask--; if (st.flask === 1) st.flaskT = 0; } }
  else if (id === 'interact') st.glyph = (st.glyph + 1) % 3;
  else if (id.startsWith('card')) { const i = +id[4]; if (st.pick === i) { st.pick = -1; V.runLvl++; setScr('hud'); } else st.pick = i; }
  else if (id === 'reroll' && st.rer) { st.rer--; st.cardsAt = (st.cardsAt + 3) % CARDS.length; st.pick = -1; if (!st.rer) st.rer = 2; }
  else if (id === 'banish' && st.ban) { st.ban--; st.cardsAt = (st.cardsAt + 1) % CARDS.length; }
  else if (id === 'skip' && st.skip) { st.skip--; setScr('hud'); }
  else if (id.startsWith('node')) { const i = +id.slice(4); if (st.sel === i && st.nodes[i] < 3) st.nodes[i]++; st.sel = i; }
  else if (id === 'upgrade') { const n = st.nodes[st.sel]; if (n >= 0 && n < 3) { st.nodes[st.sel]++; st.embers -= 120; } }
  else if (id.startsWith('tab')) st.tab = +id[3];
  else if (id.startsWith('tog')) st.tog[+id[3]] = !st.tog[+id[3]];
  else if (id === 'drop') st.quality = (st.quality + 1) % 3;
  else if (id === 'custom') toast('Customize mode comes with M2');
}

// ---------- test-values panel ----------
const SCR: [Scr, string][] = [['title', 'Title'], ['loading', 'Loading'], ['hud', 'In-game HUD'], ['levelup', 'Level up'], ['hearth', 'The Hearth'], ['settings', 'Settings'], ['icons', 'Icons']];
const panel = document.getElementById('panel')!;
const sel = document.getElementById('scr') as HTMLSelectElement;
SCR.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o); });
sel.onchange = () => { setScr(sel.value as Scr); panel.style.display = 'none'; };
document.getElementById('tv')!.onclick = () => { panel.style.display = panel.style.display === 'block' ? 'none' : 'block'; };
function field(label: string, html: string, bind: (el: HTMLInputElement | HTMLSelectElement) => void) {
  const l = document.createElement('label'); l.innerHTML = `<span>${label}</span>${html}`; panel.appendChild(l); bind(l.querySelector('input,select') as HTMLInputElement);
}
field('Name (max 12)', `<input type="text" maxlength="12" value="${V.name}">`, el => el.oninput = () => V.name = (el as HTMLInputElement).value);
field('Spec', `<select>${SPECS.map(s => `<option>${s}</option>`).join('')}</select>`, el => el.onchange = () => { V.spec = el.value; V.cls = CLASS_OF[el.value]; });
const num = (label: string, key: keyof typeof V, min: number, max: number) => field(label, `<input type="range" min="${min}" max="${max}" value="${V[key]}">`, el => el.oninput = () => (V as any)[key] = +el.value);
num('Account level', 'lvl', 1, 99); num('Health %', 'hp', 0, 100); num('Account XP %', 'xp', 0, 100); num('Party size', 'party', 0, 3);
num('Minimap radius', 'mapR', 18, 40); num('Run level', 'runLvl', 1, 99); num('Run XP %', 'runXp', 0, 100);
field('Time', `<input type="text" value="${V.time}">`, el => el.oninput = () => V.time = el.value);
field('Kills', `<input type="text" value="${V.kills}">`, el => el.oninput = () => V.kills = el.value);
field('Long quest names', `<input type="checkbox">`, el => el.onchange = () => V.longQuests = (el as HTMLInputElement).checked);
field('Boss bar', `<input type="checkbox" checked>`, el => el.onchange = () => V.boss = (el as HTMLInputElement).checked);

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  st.cd = st.cd.map(c => Math.max(0, c - dt / 3));
  if (st.flask < 2) { st.flaskT += dt * 2; if (st.flaskT >= 20) { st.flask++; st.flaskT = 0; } }
  if (scr === 'loading') { st.load += dt / 4; if (st.load >= 1.15) setScr('hud'); }
  hits.length = 0; ctx.clearRect(0, 0, W, H); showLogo = false;
  ({ title: drawTitle, loading: drawLoading, hud: () => drawHUD(), levelup: drawLevelup, hearth: drawHearth, settings: drawSettings, icons: drawIcons } as Record<Scr, () => void>)[scr]();
  const k = innerWidth / W; logoEl.style.display = showLogo ? 'block' : 'none'; logoEl.style.width = 150 * k + 'px'; logoEl.style.top = 14 * k + 'px'; logoEl.style.filter = scr === 'settings' ? 'brightness(0.4)' : 'none';
  if (st.toastT > 0) { st.toastT -= dt; const w = tw('M', st.toast) + 16; nine('b37b_tooltip', 4, (W - w) / 2, 40, w, 16); ctext(W / 2, 44, st.toast, 'M'); }
  requestAnimationFrame(frame);
}
(async () => {
  await Promise.all([
    ...names.map(U2), ...Array.from({ length: 6 }, (_, i) => U2('u02_hourglass_' + i)), ...PINS.map(p => U2('u05_pin_' + p)), ...STATUS.map(s => U2('b46_' + s)),
    ...Array.from({ length: 17 }, (_, i) => U2(`u07_h${String(i).padStart(2, '0')}`)), ...['save', 'reset', 'cancel', 'drag'].map(k => U2('b37b_icon_' + k)),
    ...CARDS.map(c => load('card_' + c.id, `./ui/card_${c.id}.png`)), load('portrait_templar', './ui/portrait_templar.png'), load('logo', './ui/logo.png'),
    load('hero', './sprites/stances/1h_shield_melee_judgment.png'), load('ghoul', './sprites/enemies/ghoul.png'),
    ...[3, 4].flatMap(i => [3, 4, 5].map(j => load(`g_${i}_${j}`, `./maps/vigil/g_${i}_${j}.png`))),
    fetch('./fonts/bm.json').then(r => r.json()).then(j => { BMF = j; }),
  ]);
  setScr('title'); requestAnimationFrame(frame);
})();
