import type { Ticker } from 'pixi.js';

export type UpdateFn = (dtSec: number, elapsedSec: number) => void;

export class GameLoop {
  private fns: UpdateFn[] = [];
  private elapsed = 0;
  private frames = 0;
  private fpsWindow = 0;
  fps = 0;

  constructor(ticker: Ticker) {
    ticker.add((t) => this.tick(t.deltaMS / 1000));
  }

  add(fn: UpdateFn): void {
    this.fns.push(fn);
  }

  private tick(dt: number): void {
    this.elapsed += dt;
    this.frames++;
    this.fpsWindow += dt;
    if (this.fpsWindow >= 0.5) {
      this.fps = Math.round(this.frames / this.fpsWindow);
      this.frames = 0;
      this.fpsWindow = 0;
    }
    for (const fn of this.fns) fn(dt, this.elapsed);
  }
}
