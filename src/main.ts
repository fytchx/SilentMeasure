import './ui/tokens.css';
import './ui/base.css';
import { Container, Graphics } from 'pixi.js';
import { Renderer } from './engine/Renderer';
import { GameLoop } from './engine/GameLoop';
import { loadData } from './engine/AssetLoader';
import { ySort } from './engine/YSort';
import { InputManager } from './engine/InputManager';
import { followClamped } from './engine/Camera';
import { loadMap, type LoadedMap } from './systems/MapLoader';
import { WorldObjects } from './systems/WorldObjects';
import { EnemySystem } from './systems/EnemySystem';
import { CombatEngine } from './systems/CombatEngine';
import { BootOverlay } from './ui/BootOverlay';
import type { ClassDef, EnemyDef, SpecDef } from './types/schemas';

const MAPS = ['emberhold_hub', 'map01_ashen_vigil'];
const HERO_H = 48; // DEC-012 adult human height (art px)
const HERO_W = 20;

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

  const [cls, spec] = await Promise.all([
    loadData<ClassDef>('classes/paladin.json'),
    loadData<SpecDef>('specs/paladin_templar.json'),
  ]);
  const dataOk = cls.id === 'paladin' && spec.id === 'paladin_templar' && spec.classId === cls.id;
  overlay.setData(dataOk, dataOk ? '' : '(id mismatch)');
  const FOOT_R = cls.baseStats.footRadius;
  const SPEED = cls.baseStats.speed;
  const combat = new CombatEngine(cls, spec, renderer.layers.vfxAdditiveLayer);
  let enemies: EnemySystem | null = null;

  // Graybox hero: 48px silhouette, feet at (x, y).
  const hero = new Container({ label: 'debug_hero' });
  const hg = new Graphics();
  hg.ellipse(0, 0, 9, 3).fill({ color: 0x000000, alpha: 0.35 });
  hg.rect(-HERO_W / 2, -HERO_H, HERO_W, HERO_H).fill(0x1e222d);
  hg.rect(-HERO_W / 2, -HERO_H, HERO_W, HERO_H).stroke({ width: 1, color: 0xb89146, alignment: 1 });
  hg.rect(-HERO_W / 2 + 4, -HERO_H + 6, HERO_W - 8, 10).fill(0xb89146);
  hero.addChild(hg);

  let map: LoadedMap | null = null;
  let mapIdx = 0;
  let scale = 2;
  const input = new InputManager(uiRoot);
  let objects: WorldObjects | null = null;

  const camera = () => {
    if (!map) return;
    followClamped(worldLayers, scale, renderer.width, renderer.height,
      hero.x, hero.y - HERO_H / 2, map.widthPx, map.heightPx);
  };

  const layout = () => {
    scale = Math.max(1, Math.min(4, Math.floor(renderer.width / 160)));
    camera();
    overlay.setViewport(renderer.width, renderer.height, renderer.app.renderer.resolution);
  };

  let loadSeq = 0; // rapid Switch taps: only the newest request may touch the scene
  const showMap = async (i: number) => {
    const id = MAPS[i];
    const seq = ++loadSeq;
    overlay.setMap(`loading ${id}...`);
    try {
      const m = await loadMap(id);
      const defs = m.def.spawner ? await loadData<EnemyDef[]>(m.def.spawner.enemyFile) : null;
      if (seq !== loadSeq) return; // superseded while loading
      for (const c of groundLayer.removeChildren()) c.destroy({ children: true });
      for (const c of ySortWorldLayer.removeChildren()) if (c !== hero) c.destroy({ children: true });
      const decal = renderer.layers.decalAndTelegraphLayer;
      objects?.destroy();
      for (const c of decal.removeChildren()) c.destroy({ children: true });
      groundLayer.addChild(m.ground);
      if (m.flats.length) decal.addChild(...m.flats); // Pixi addChild() with no args throws
      objects = new WorldObjects(m.placed, decal, uiRoot, (msg) => overlay.setLog(msg));
      ySortWorldLayer.addChild(...m.props, hero);
      enemies = null;
      if (m.def.spawner && defs) {
        enemies = new EnemySystem(defs, m.def.spawner, m.collision, m.widthPx, m.heightPx, ySortWorldLayer);
      }
      combat.hp = combat.maxHp;
      const s = m.collision.resolveCircle(m.spawn.x, m.spawn.y, FOOT_R);
      hero.position.set(s.x, s.y);
      map = m;
      overlay.setMap(`${m.def.name} ${m.def.width}x${m.def.height} | ${m.props.length} props | ${m.collision.colliders.length} colliders`);
      layout();
    } catch (err) {
      if (seq !== loadSeq) return;
      overlay.setMap(`FAIL ${err instanceof Error ? err.message : ''}`, false);
    }
  };

  // DEBUG map switch: stays until T-07 wires real travel.
  overlay.onToggleMap = () => { mapIdx = (mapIdx + 1) % MAPS.length; void showMap(mapIdx); };
  renderer.app.renderer.on('resize', layout);
  layout();
  await showMap(0);

  window.addEventListener('pointerdown', (e) => overlay.touch(e.pointerId));

  const loop = new GameLoop(renderer.app.ticker);
  let fpsTimer = 0;
  loop.add((dt) => {
    if (map && (input.move.x || input.move.y)) {
      // Axis-separated move + circle push-out = smooth wall-sliding (DEC-018)
      let p = map.collision.resolveCircle(hero.x + input.move.x * SPEED * dt, hero.y, FOOT_R);
      p = map.collision.resolveCircle(p.x, p.y + input.move.y * SPEED * dt, FOOT_R);
      hero.position.set(p.x, p.y);
    }
    objects?.update(dt, hero.x, hero.y);
    if (map && combat.update(dt, hero.x, hero.y, enemies, objects)) {
      // Death placeholder until T-07: respawn at full HP, wave resets
      enemies?.reset();
      hero.position.set(map.spawn.x, map.spawn.y);
      overlay.setLog('DIED: respawned');
    }
    ySort(ySortWorldLayer);
    camera();
    fpsTimer += dt;
    if (fpsTimer >= 0.25) { fpsTimer = 0; overlay.setFps(loop.fps, `HP ${Math.ceil(combat.hp)} | ${enemies?.alive ?? 0} foes | ${enemies?.kills ?? 0} kills`); }
  });
}

void boot();
