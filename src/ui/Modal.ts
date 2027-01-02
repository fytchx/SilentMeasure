// Graybox modals for T-07 (Timeline Picker, Run Results). Final designs are T-10 / T-08 wireframe tickets.
// A modal covers the whole UI layer, so no touch reaches the joystick or buttons underneath.

export function showModal(host: HTMLElement, title: string, bodyHtml: string, actions: { label: string; onTap: () => void }[]): () => void {
  const scrim = document.createElement('div');
  scrim.style.cssText = 'position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(11,12,16,0.72);touch-action:none;';
  const card = document.createElement('div');
  card.style.cssText = 'width:min(320px,calc(100% - 32px));padding:16px;background:var(--surface-obsidian);border:1px solid var(--border-gold);border-radius:var(--radius-md);color:var(--text-bone);font:400 13px var(--font-ui);';
  card.innerHTML = `<div style="font:700 16px var(--font-display);color:var(--accent-holy);letter-spacing:0.06em;margin-bottom:10px">${esc(title)}</div>${bodyHtml}`;
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;margin-top:14px;';
  const close = () => scrim.remove();
  for (const a of actions) {
    const b = document.createElement('button');
    b.textContent = a.label;
    b.style.cssText = 'flex:1;min-height:44px;border:1px solid var(--border-gold);border-radius:var(--radius-sm);background:var(--surface-iron);color:var(--accent-holy);font:700 13px var(--font-ui);letter-spacing:0.06em;';
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); close(); a.onTap(); }, { once: true });
    row.appendChild(b);
  }
  card.appendChild(row);
  scrim.appendChild(card);
  scrim.addEventListener('pointerdown', (e) => e.stopPropagation());
  host.appendChild(scrim);
  return close;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
