/** Weapon stances: per-stance attack frames from Flow, with hand and head anchors. Generated from tools/stance_*.py output. */
export interface StanceFrame { main?: { x: number; y: number; angle: number }; off?: { x: number; y: number; r: number } }
export interface Stance { melee: StanceFrame[]; head: [number, number, number, number][] }
export const STANCES: Record<string, Stance> = {
  '1h_shield': {"melee": [{"main": {"x": 29, "y": 35, "angle": 117}, "off": {"x": 44.2, "y": 27.6, "r": 7.2}}, {"main": {"x": 21, "y": 18, "angle": -41}, "off": {"x": 43.7, "y": 26.2, "r": 7.4}}, {"main": {"x": 21, "y": 16, "angle": -95}, "off": {"x": 43.5, "y": 28.4, "r": 7.3}}, {"main": {"x": 52, "y": 37, "angle": 122}, "off": {"x": 19.9, "y": 29.0, "r": 6.5}}, {"main": {"x": 46, "y": 34, "angle": 71}, "off": {"x": 37.6, "y": 36.6, "r": 2.3}}], "head": [[31.5, 11.5, 5, 0], [27.5, 12.5, 6, 0], [29.0, 13.5, 7, 0], [33.0, 18.5, 12, 0], [33.5, 16.5, 10, 0]]},
  '2h': {"melee": [{"main": {"x": 42, "y": 34, "angle": 62}}, {"main": {"x": 41, "y": 18, "angle": -9}}, {"main": {"x": 25, "y": 9, "angle": -78}}, {"main": {"x": 51, "y": 42, "angle": 127}}, {"main": {"x": 43, "y": 34, "angle": 59}}], "head": [[31.5, 10.5, 4, 0], [30.5, 12.5, 6, 0], [32.5, 12.5, 6, 0], [42.0, 20.5, 14, 0], [31.0, 12.5, 6, 0]]},
};
