import type { Container } from 'pixi.js';

/** Follow camera clamped to map bounds (DEC-018: never show black void). Integer pixels only. */
export function followClamped(
  layers: Container[], scale: number, viewW: number, viewH: number,
  focusX: number, focusY: number, mapW: number, mapH: number,
): void {
  const vw = viewW / scale, vh = viewH / scale; // view size in art px
  const cx = vw >= mapW ? mapW / 2 : Math.min(mapW - vw / 2, Math.max(vw / 2, focusX));
  const cy = vh >= mapH ? mapH / 2 : Math.min(mapH - vh / 2, Math.max(vh / 2, focusY));
  const ox = Math.round(viewW / 2 - cx * scale);
  const oy = Math.round(viewH / 2 - cy * scale);
  for (const l of layers) { l.scale.set(scale); l.position.set(ox, oy); }
}
