// Virtual thumb joystick (T-04). Floating: appears where the thumb lands in the
// bottom half. Strict pointerId isolation: only the pointer that opened the stick
// drives it; every other pointer is ignored. Graybox look; final styling is T-08.
// T-06b feel pass: dynamic base (ring follows the thumb past its edge); smoothing lives in main's movement.

const RADIUS = 48; // CSS px travel radius
const DEADZONE = 0.1;

export class InputManager {
  /** Movement vector, magnitude 0..1 (deadzone applied). */
  readonly move = { x: 0, y: 0 };
  private pointerId: number | null = null;
  private ox = 0;
  private oy = 0;
  private readonly zone: HTMLDivElement;
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;

  constructor(host: HTMLElement) {
    this.zone = el('div', 'position:absolute;left:0;right:0;bottom:0;height:50%;touch-action:none;');
    this.base = el('div', `position:absolute;width:${RADIUS * 2}px;height:${RADIUS * 2}px;margin:-${RADIUS}px 0 0 -${RADIUS}px;border-radius:50%;border:1px solid var(--border-slate);background:rgba(20,22,29,0.45);display:none;pointer-events:none;`);
    this.knob = el('div', 'position:absolute;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;border:1px solid var(--border-gold);background:rgba(30,34,45,0.85);display:none;pointer-events:none;');
    this.zone.append(this.base, this.knob);
    host.appendChild(this.zone);

    this.zone.addEventListener('pointerdown', (e) => this.down(e));
    this.zone.addEventListener('pointermove', (e) => this.moveTo(e));
    this.zone.addEventListener('pointerup', (e) => this.up(e));
    this.zone.addEventListener('pointercancel', (e) => this.up(e));
    this.zone.addEventListener('lostpointercapture', (e) => this.up(e));
    window.addEventListener('blur', () => this.release());
  }

  private down(e: PointerEvent): void {
    if (this.pointerId !== null) return; // stick already owned by another finger
    this.pointerId = e.pointerId;
    this.zone.setPointerCapture(e.pointerId);
    const r = this.zone.getBoundingClientRect();
    this.ox = e.clientX - r.left;
    this.oy = e.clientY - r.top;
    place(this.base, this.ox, this.oy);
    place(this.knob, this.ox, this.oy);
    this.base.style.display = this.knob.style.display = 'block';
    this.move.x = this.move.y = 0;
  }

  private moveTo(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    const r = this.zone.getBoundingClientRect();
    let dx = e.clientX - r.left - this.ox;
    let dy = e.clientY - r.top - this.oy;
    let d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      // Dynamic base: the ring trails the thumb, so reversing direction is instant (no dead travel back)
      this.ox += dx * (1 - RADIUS / d);
      this.oy += dy * (1 - RADIUS / d);
      place(this.base, this.ox, this.oy);
      dx *= RADIUS / d; dy *= RADIUS / d;
      d = RADIUS;
    }
    place(this.knob, this.ox + dx, this.oy + dy);
    const m = Math.min(1, d / RADIUS);
    if (m < DEADZONE) { this.move.x = this.move.y = 0; return; }
    const k = (m - DEADZONE) / (1 - DEADZONE) / (d || 1);
    this.move.x = dx * k;
    this.move.y = dy * k;
    const mag = Math.hypot(this.move.x, this.move.y);
    if (mag > 1) { this.move.x /= mag; this.move.y /= mag; }
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.pointerId) this.release();
  }

  private release(): void {
    this.pointerId = null;
    this.move.x = this.move.y = 0;
    this.base.style.display = this.knob.style.display = 'none';
  }
}

function el(tag: 'div', css: string): HTMLDivElement {
  const d = document.createElement(tag);
  d.style.cssText = css;
  return d;
}

function place(d: HTMLElement, x: number, y: number): void {
  d.style.left = `${x}px`;
  d.style.top = `${y}px`;
}
