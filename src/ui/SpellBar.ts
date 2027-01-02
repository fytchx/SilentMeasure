// Graybox cast buttons (4 spells + Flask) on the right thumb side. Final HUD is T-08.
// Each button is its own DOM element, a sibling of the joystick zone, so a spell tap never
// moves the stick and the stick's finger never casts (pointerId isolation).

const SLOTS = [
  { right: 16, bottom: 24, size: 64 },  // spell 1
  { right: 88, bottom: 28, size: 56 },  // spell 2
  { right: 20, bottom: 100, size: 56 }, // spell 3
  { right: 86, bottom: 96, size: 52 },  // spell 4
];
const FLASK = { right: 26, bottom: 168, size: 46 };

export class SpellBar {
  private readonly btns: HTMLButtonElement[] = [];
  private readonly flask: HTMLButtonElement;

  constructor(host: HTMLElement, names: string[], onCast: (i: number) => void, onFlask: () => void) {
    names.forEach((n, i) => {
      const b = button(SLOTS[i], 'var(--border-gold)');
      b.dataset.name = abbrev(n);
      b.textContent = b.dataset.name;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onCast(i); });
      host.appendChild(b);
      this.btns.push(b);
    });
    this.flask = button(FLASK, 'var(--danger-crimson)');
    this.flask.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); onFlask(); });
    host.appendChild(this.flask);
  }

  update(cooldowns: number[], flaskCharges: number): void {
    this.btns.forEach((b, i) => {
      const cd = cooldowns[i];
      const text = cd > 0 ? String(Math.ceil(cd)) : b.dataset.name!;
      if (b.textContent !== text) b.textContent = text;
      b.style.opacity = cd > 0 ? '0.5' : '1';
    });
    const f = `F${flaskCharges}`;
    if (this.flask.textContent !== f) this.flask.textContent = f;
    this.flask.style.opacity = flaskCharges > 0 ? '1' : '0.5';
  }
}

function abbrev(name: string): string {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase();
}

function button(p: { right: number; bottom: number; size: number }, border: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.style.cssText = `position:absolute;right:${p.right}px;bottom:calc(env(safe-area-inset-bottom,0px) + ${p.bottom}px);width:${p.size}px;height:${p.size}px;border-radius:50%;border:1px solid ${border};background:var(--surface-obsidian);color:var(--text-bone);font:700 13px var(--font-ui);touch-action:none;user-select:none;`;
  return b;
}
