import './ui/tokens.css';
import './ui/base.css';
import { Graphics } from 'pixi.js';
import { Renderer } from './engine/Renderer';
import { GameLoop } from './engine/GameLoop';
import { loadData } from './engine/AssetLoader';
import { BootOverlay } from './ui/BootOverlay';
import type { ClassDef, SpecDef } from './types/schemas';

const TILE = 32; // DEC-012 world tile (art px)
const HERO_H = 48; // DEC-012 adult human height (art px)
const HERO_W = 20;

async function boot(): Promise<void> {
  const gameRoot = document.getElementById('game-root')!;
  const uiRoot = document.getElementById('ui-dom-layer')!;

  // Block browser gestures (pull-to-refresh, pinch, double-tap zoom, long-press menu)
  const block = (e: Event) => e.preventDefault();
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('gesturestart', block);
  document.addEventListener('contextmenu', block);
  document.addEventListener('dblclick', block);

  const renderer = new Renderer();
  await renderer.init(gameRoot);
  const { groundLayer, ySortWorldLayer } = renderer.layers;

  const overlay = new BootOverlay(uiRoot);

  // Calibration grid + test silhouette, redrawn at integer scale on resize
  const grid = new Graphics();
  groundLayer.addChild(grid);
  const hero = new Graphics();
  ySortWorldLayer.addChild(hero);

  let scale = 2;
  let heroBaseY = 0;

  const layout = () => {
    const w = renderer.width;
    const h = renderer.height;
    scale = Math.max(1, Math.min(4, Math.floor(w / 160)));
    groundLayer.scale.set(scale);
    ySortWorldLayer.scale.set(scale);

    const cols = Math.ceil(w / scale / TILE) + 1;
    const rows = Math.ceil(h / scale / TILE) + 1;
    grid.clear();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        grid.rect(x * TILE, y * TILE, TILE, TILE)
          .fill((x + y) % 2 === 0 ? 0x14161d : 0x1e222d);
      }
    }
    for (let x = 0; x <= cols; x++) grid.rect(x * TILE, 0, 1, rows * TILE).fill(0x2e3445);
    for (let y = 0; y <= rows; y++) grid.rect(0, y * TILE, cols * TILE, 1).fill(0x2e3445);

    // 48px silhouette: iron body, gold trim, feet on a tile line near screen center
    const cx = Math.floor(w / scale / 2);
    const footY = Math.floor(h / scale / 2 / TILE) * TILE + TILE;
    hero.clear();
    hero.rect(0, 0, HERO_W, HERO_H).fill(0x1e222d);
    hero.rect(0, 0, HERO_W, HERO_H).stroke({ width: 1, color: 0xb89146, alignment: 1 });
    hero.rect(4, 6, HERO_W - 8, 10).fill(0xb89146); // head/visor block
    hero.rect(2, 20, HERO_W - 4, 2).fill(0xf5c451); // belt line
    hero.pivot.set(HERO_W / 2, HERO_H);
    hero.x = cx;
    heroBaseY = footY;
    hero.y = heroBaseY;

    overlay.setViewport(w, h, renderer.app.renderer.resolution);
  };
  layout();
  renderer.app.renderer.on('resize', layout);

  // Live animation: gentle whole-pixel bob
  const loop = new GameLoop(renderer.app.ticker);
  let fpsTimer = 0;
  loop.add((dt, t) => {
    hero.y = heroBaseY - Math.round((Math.sin(t * 2.4) + 1) * 1.5);
    fpsTimer += dt;
    if (fpsTimer >= 0.25) {
      fpsTimer = 0;
      overlay.setFps(loop.fps);
    }
  });

  // Touch test
  window.addEventListener('pointerdown', (e) => overlay.touch(e.pointerId));

  // Data registry check
  try {
    const [cls, spec] = await Promise.all([
      loadData<ClassDef>('classes/paladin.json'),
      loadData<SpecDef>('specs/paladin_templar.json'),
    ]);
    const ok = cls.id === 'paladin' && spec.id === 'paladin_templar' && spec.classId === cls.id;
    overlay.setData(ok, ok ? '' : '(id mismatch)');
  } catch (err) {
    overlay.setData(false, err instanceof Error ? err.message : '');
  }
}

void boot();
