export class BootOverlay {
  private readonly el: HTMLDivElement;
  private readonly fpsEl: HTMLSpanElement;
  private readonly viewEl: HTMLSpanElement;
  private readonly dataEl: HTMLSpanElement;
  private readonly touchEl: HTMLSpanElement;
  private readonly mapEl: HTMLSpanElement;
  private touches = 0;

  constructor(host: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'boot-card';
    this.el.innerHTML = `
      <div class="boot-title">ASH &amp; EMBER</div>
      <div class="boot-row"><span class="boot-label">Build</span><span>V1.0 | T-03 MAP LOADER (DEBUG)</span></div>
      <div class="boot-row"><span class="boot-label">FPS</span><span data-k="fps">--</span></div>
      <div class="boot-row"><span class="boot-label">Viewport</span><span data-k="view">--</span></div>
      <div class="boot-row"><span class="boot-label">Data</span><span data-k="data">DATA SCHEMAS: ...</span></div>
      <div class="boot-row"><span class="boot-label">Map</span><span data-k="map">--</span></div>
      <div class="boot-row"><span class="boot-label">Debug</span><button data-k="toggle" class="boot-badge" style="pointer-events:auto;font:inherit;color:inherit;background:none;cursor:pointer">Switch map</button></div>
      <div class="boot-row"><span class="boot-label">Touch</span><span data-k="touch" class="boot-badge">Tap anywhere</span></div>
    `;
    host.appendChild(this.el);
    const q = (k: string) => this.el.querySelector<HTMLSpanElement>(`[data-k="${k}"]`)!;
    this.fpsEl = q('fps');
    this.viewEl = q('view');
    this.dataEl = q('data');
    this.touchEl = q('touch');
    this.mapEl = q('map');
    this.el.querySelector('[data-k="toggle"]')!.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.onToggleMap?.();
    });
  }

  /** Debug-only map toggle (T-03). Removed in T-04. */
  onToggleMap: (() => void) | null = null;

  setMap(text: string, ok = true): void {
    this.mapEl.textContent = text;
    this.mapEl.classList.toggle('ok', ok);
    this.mapEl.classList.toggle('fail', !ok);
  }

  setFps(fps: number): void {
    this.fpsEl.textContent = String(fps);
  }

  setViewport(w: number, h: number, dpr: number): void {
    this.viewEl.textContent = `${Math.round(w)}x${Math.round(h)} | DPR ${dpr}`;
  }

  setData(ok: boolean, detail = ''): void {
    this.dataEl.textContent = ok ? 'DATA SCHEMAS: OK' : `DATA SCHEMAS: FAIL ${detail}`;
    this.dataEl.classList.toggle('ok', ok);
    this.dataEl.classList.toggle('fail', !ok);
  }

  touch(pointerId: number): void {
    this.touches++;
    this.touchEl.textContent = `Touch OK (${pointerId}) x${this.touches}`;
    this.touchEl.classList.add('ok');
  }
}
