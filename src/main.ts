import './ui/tokens.css';
import './ui/base.css';
import { Container, Graphics } from 'pixi.js';
import { Renderer } from './engine/Renderer';
import { GameLoop } from './engine/GameLoop';
import { loadData } from './engine/AssetLoader';
import { ySort } from './engine/YSort';
import { loadMap, type LoadedMap } from './systems/MapLoader';
import { BootOverlay } from './ui/BootOverlay';
import type { ClassDef, SpecDef } from './types/schemas';

const MAPS = ['emberhold_hub', 'map01_ashen_vigil'];
const HERO_H = 48; // DEC-012 adult human height (art px)
const HERO_W = 20;
const FOOT_R = 7; // debug marker foot collider radius (art px)
const DEBUG_SPEED = 90; // art px/sec

async function boot(): Promise<void> {
  const gameRoot = document.getElementById('game-root')!;
  const uiRoot = document.getElementById('ui-dom-layer')!;

  const block = (e: Event) => e.preventDefault();
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('gesturestart', block);
  document.addEventListener('contextmenu', block);
  document.addEventListener('dblclick', block);

  const renderer = new Renderer();
  await renderer.init(gameRoot);
  const { groundLayer, ySortWorldLayer } = renderer.layers;
  const worldLayers = [groundLayer, renderer.layers.decalAndTelegraphLayer, ySortWorldLayer];
  const overlay = new BootOverlay(uiRoot);

  // DEBUG (T-03 only, removed in T-04): 48px silhouette moved by tap-to-move.
  const hero = new Container({ label: 'debug_hero' });
  const hg = new Graphics();
  hg.ellipse(0, 0, 9, 3).fill({ color: 0x000000, alpha: 0.35 });
  hg.rect(-HERO_W / 2, -HERO_H, HERO_W, HERO_H).fill(0x1e222d);
  hg.rect(-HERO_W / 2, -HERO_H, HERO_W, HERO_H).stroke({ width: 1, color: 0xb89146, alignment: 1 });
  hg.rect(-HERO_W / 2 + 4, -HERO_H + 6, HERO_W - 8, 10).fill(0xb89146);
  hero.addChild(hg);
  const target = new Graphics().circle(0, 0, 4).stroke({ width: 1, color: 0xf5c451 });
  target.visible = false;

  let map: LoadedMap | null = null;
  let mapIdx = 0;
  let scale = 2;
  let goal: { x: number; y: number } | null = null;

  const camera = () => {
    // DEBUG view: centered on the marker, integer pixels. Clamped follow cam is T-04.
    const ox = Math.round(renderer.width / 2 - hero.x * scale);
    const oy = Math.round(renderer.height / 2 - (hero.y - HERO_H / 2) * scale);
    for (const l of worldLayers) { l.scale.set(scale); l.position.set(ox, oy); }
  };

  const layout = () => {
    scale = Math.max(1, Math.min(4, Math.floor(renderer.width / 160)));
    camera();
    overlay.setViewport(renderer.width, renderer.height, renderer.app.renderer.resolution);
  };

  const showMap = async (i: number) => {
    const id = MAPS[i];
    overlay.setMap(`loading ${id}...`);
    try {
      const m = await loadMap(id);
      groundLayer.removeChildren();
      ySortWorldLayer.removeChildren();
      groundLayer.addChild(m.ground, target);
      ySortWorldLayer.addChild(...m.props, hero);
      hero.position.set(m.spawn.x, m.spawn.y);
      goal = null;
      target.visible = false;
      map = m;
      overlay.setMap(`${m.def.name} ${m.def.width}x${m.def.height} | ${m.props.length} props | ${m.collision.colliders.length} colliders`);
      layout();
    } catch (err) {
      overlay.setMap(`FAIL ${err instanceof Error ? err.message : ''}`, false);
    }
  };

  overlay.onToggleMap = () => { mapIdx = (mapIdx + 1) % MAPS.length; void showMap(mapIdx); };
  renderer.app.renderer.on('resize', layout);
  layout();
  await showMap(0);

  // Tap-to-move (debug)
  gameRoot.addEventListener('pointerdown', (e) => {
    overlay.touch(e.pointerId);
    if (!map) return;
    const l = groundLayer;
    const r = gameRoot.getBoundingClientRect();
    goal = { x: (e.clientX - r.left - l.x) / scale, y: (e.clientY - r.top - l.y) / scale };
    target.position.set(Math.round(goal.x), Math.round(goal.y));
    target.visible = true;
  });

  const loop = new GameLoop(renderer.app.ticker);
  let fpsTimer = 0;
  loop.add((dt) => {
    if (map && goal) {
      const dx = goal.x - hero.x, dy = goal.y - hero.y;
      const d = Math.hypot(dx, dy);
      const step = DEBUG_SPEED * dt;
      let nx = d <= step ? goal.x : hero.x + (dx / d) * step;
      let ny = d <= step ? goal.y : hero.y + (dy / d) * step;
      const p = map.collision.resolveCircle(nx, ny, FOOT_R);
      nx = p.x; ny = p.y;
      const progressed = Math.hypot(nx - hero.x, ny - hero.y);
      hero.position.set(nx, ny);
      if (d <= step || progressed < step * 0.1) { goal = null; target.visible = false; }
    }
    ySort(ySortWorldLayer);
    camera();
    fpsTimer += dt;
    if (fpsTimer >= 0.25) { fpsTimer = 0; overlay.setFps(loop.fps); }
  });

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
