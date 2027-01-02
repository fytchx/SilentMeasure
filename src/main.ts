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
import { SpellBehaviorRunner } from './systems/SpellBehaviorRunner';
import { SpellBar } from './ui/SpellBar';
import { RunDirector, type RunOutcome } from './systems/RunDirector';
import { bankRun, loadProfile, type RunLedger } from './systems/Progression';
import { esc, showModal } from './ui/Modal';
import { BootOverlay } from './ui/BootOverlay';
import type { ClassDef, EnemyDef, ItemDef, SpecDef, SpellDef, TimelineDef } from './types/schemas';

const HUB = 'emberhold_hub';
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
  // vfx holds world-space effects (swing, bolts, hammers), so it must follow the camera too
  const worldLayers = [groundLayer, renderer.layers.decalAndTelegraphLayer, ySortWorldLayer, renderer.layers.vfxAdditiveLayer];
  const overlay = new BootOverlay(uiRoot);

  const [cls, spec, spellCatalog, timelines, gearTemplates] = await Promise.all([
    loadData<ClassDef>('classes/paladin.json'),
    loadData<SpecDef>('specs/paladin_templar.json'),
    loadData<SpellDef[]>('spells/spells_registry.json'),
    loadData<TimelineDef[]>('timelines.json'),
    loadData<ItemDef[]>('items/gear_templates.json'),
  ]);
  const profile = loadProfile();
  const dataOk = cls.id === 'paladin' && spec.id === 'paladin_templar' && spec.classId === cls.id;
  overlay.setData(dataOk, dataOk ? '' : '(id mismatch)');
  const FOOT_R = cls.baseStats.footRadius;
  const SPEED = cls.baseStats.speed;
  const combat = new CombatEngine(cls, spec, renderer.layers.vfxAdditiveLayer);
  let enemies: EnemySystem | null = null;
  const kit = spec.spells.map((id) => {
    const s = spellCatalog.find((c) => c.id === id);
    if (!s) throw new Error(`spell "${id}" missing from spells_registry.json`);
    return s;
  });
  const spells = new SpellBehaviorRunner(kit, spec, renderer.layers.vfxAdditiveLayer, () => renderer.layers.decalAndTelegraphLayer);
  // Smoothed hero velocity (art px/s): eases toward the stick so starts and stops feel fluid
  const vel = { x: 0, y: 0 };

  // Graybox hero: 48px silhouette, feet at (x, y).
  const hero = new Container({ label: 'debug_hero' });
  const hg = new Graphics();
  hg.ellipse(0, 0, 9, 3).fill({ color: 0x000000, alpha: 0.35 });
  hg.rect(-HERO_W / 2, -HERO_H, HERO_W, HERO_H).fill(0x1e222d);
  hg.rect(-HERO_W / 2, -HERO_H, HERO_W, HERO_H).stroke({ width: 1, color: 0xb89146, alignment: 1 });
  hg.rect(-HERO_W / 2 + 4, -HERO_H + 6, HERO_W - 8, 10).fill(0xb89146);
  hero.addChild(hg);

  let map: LoadedMap | null = null;
  let run: RunDirector | null = null;
  let runTimeline: TimelineDef | null = null;
  let paused = false; // a modal is open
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

  let loadSeq = 0; // only the newest load request may touch the scene
  const showMap = async (id: string, timeline: TimelineDef | null = null) => {
    const seq = ++loadSeq;
    overlay.setMap(`loading ${id}...`);
    try {
      const m = await loadMap(id);
      const defs = m.def.spawner ? await loadData<EnemyDef[]>(m.def.spawner.enemyFile) : null;
      if (seq !== loadSeq) return; // superseded while loading
      for (const c of groundLayer.removeChildren()) c.destroy({ children: true });
      for (const c of ySortWorldLayer.removeChildren()) if (c !== hero) c.destroy({ children: true });
      const decal = renderer.layers.decalAndTelegraphLayer;
      run?.destroy(); // before the decal layer is torn down (slam telegraph lives there)
      run = null;
      runTimeline = null;
      spells.reset(); // before the decal layer is torn down (strike/zone graphics live there)
      vel.x = vel.y = 0;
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
      objects.onAction = (action) => { if (action === 'open_modal:timeline_picker') openTimelinePicker(); };
      if (m.def.run && enemies && defs && timeline) {
        const bossDef = defs.find((d) => d.id === m.def.run!.boss.enemyId);
        if (!bossDef) throw new Error(`boss "${m.def.run.boss.enemyId}" missing from ${m.def.spawner!.enemyFile}`);
        run = new RunDirector(m.def.run, bossDef, gearTemplates, enemies, objects, decal,
          (msg) => overlay.setLog(msg), (o, ledger) => endRun(o, ledger));
        runTimeline = timeline;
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

  const profileLine = () => `XP ${profile.classXp[cls.id] ?? 0} | Gold ${profile.gold} | Shards ${profile.shards} | Embers ${profile.embers} | Items ${profile.stash.length}`;

  // Graybox Timeline Picker (styled in T-10). Mastery is a placeholder: 25% per clear.
  function openTimelinePicker(): void {
    if (paused) return;
    paused = true;
    const t = timelines[0];
    const mastery = Math.min(100, (profile.clears[t.id] ?? 0) * 25);
    showModal(uiRoot, 'THE CHRONOLITH',
      `<div style="font-weight:700">${esc(t.name)}</div>
       <div style="margin:8px 0 4px;color:var(--text-ash)">Zone Mastery ${mastery}%</div>
       <div style="height:6px;background:var(--surface-iron);border:1px solid var(--border-slate)"><div style="height:100%;width:${mastery}%;background:var(--accent-ember)"></div></div>
       <div style="margin-top:10px;color:var(--text-ash);font-style:italic">${esc(t.hook)}</div>`,
      [
        { label: 'STAY', onTap: () => { paused = false; } },
        { label: 'STEP THROUGH', onTap: () => { paused = false; void showMap(t.mapId, t); } },
      ]);
  }

  function endRun(o: RunOutcome, ledger: RunLedger): void {
    const extracted = o !== 'fallen';
    bankRun(profile, cls.id, runTimeline?.id ?? 'unknown', ledger, extracted);
    overlay.setMap(profileLine());
    paused = true;
    const title = o === 'extracted' ? 'EXTRACTED' : o === 'timeout' ? 'TIME UP: EXTRACTED' : 'FALLEN';
    const items = ledger.items.map((i) => `${esc(i.name)} (${i.rarity})`).join(', ') || 'none';
    const lost = extracted ? '' : '<div style="margin-top:8px;color:var(--danger-crimson)">Loot and currency lost. Class XP kept.</div>';
    showModal(uiRoot, title,
      `<div>Class XP +${ledger.classXp}</div><div>Gold +${ledger.gold}</div><div>Shards +${ledger.shards}</div><div>Ashen Embers +${ledger.embers}</div><div>Items: ${items}</div>${lost}`,
      [{ label: 'RETURN TO EMBERHOLD', onTap: () => { paused = false; void showMap(HUB); } }]);
  }

  renderer.app.renderer.on('resize', layout);
  layout();
  await showMap(HUB);

  window.addEventListener('pointerdown', (e) => overlay.touch(e.pointerId));

  const bar = new SpellBar(uiRoot, kit.map((s) => s.name),
    (i) => { if (spells.cast(i, hero.x, hero.y, enemies)) overlay.setLog(`CAST ${kit[i].name}`); },
    () => { const h = spells.drink(combat.hp, combat.maxHp); if (h > 0) { combat.hp += h; overlay.setLog(`FLASK +${Math.round(h)}`); } });
  let barTimer = 0;
  const loop = new GameLoop(renderer.app.ticker);
  let fpsTimer = 0;
  loop.add((dt) => {
    if (paused) { input.move.x = input.move.y = 0; vel.x = vel.y = 0; ySort(ySortWorldLayer); camera(); return; }
    if (map) {
      // Analog speed past the deadzone, then exponential ease (accel vs decel time constants)
      const mag = Math.hypot(input.move.x, input.move.y);
      const mv = cls.movement;
      const speed = mag > 0 ? SPEED * (mv.minAnalog + (1 - mv.minAnalog) * mag) / mag : 0;
      const tx = input.move.x * speed, ty = input.move.y * speed;
      const tau = mag > 0 ? mv.accelSec : mv.decelSec;
      const k = 1 - Math.exp(-dt / tau);
      vel.x += (tx - vel.x) * k;
      vel.y += (ty - vel.y) * k;
      if (Math.abs(vel.x) < 0.5 && Math.abs(vel.y) < 0.5 && mag === 0) vel.x = vel.y = 0;
      if (vel.x || vel.y) {
        // Axis-separated move + circle push-out = smooth wall-sliding (DEC-018)
        let p = map.collision.resolveCircle(hero.x + vel.x * dt, hero.y, FOOT_R);
        p = map.collision.resolveCircle(p.x, p.y + vel.y * dt, FOOT_R);
        // Kill velocity into walls so sliding doesn't build up stored speed
        if (Math.abs(p.x - hero.x) < Math.abs(vel.x * dt) * 0.5) vel.x *= 0.5;
        if (Math.abs(p.y - hero.y) < Math.abs(vel.y * dt) * 0.5) vel.y *= 0.5;
        hero.position.set(p.x, p.y);
      }
    }
    objects?.update(dt, hero.x, hero.y);
    let died = !!map && combat.update(dt, hero.x, hero.y, enemies, objects);
    if (run && !died) {
      combat.hp -= run.update(dt, hero.x, hero.y, FOOT_R);
      if (combat.hp <= 0) { combat.hp = combat.maxHp; died = true; }
    }
    if (died) {
      if (run) run.fall(); // results modal -> Emberhold
      else if (map) { hero.position.set(map.spawn.x, map.spawn.y); vel.x = vel.y = 0; }
    }
    if (paused) return; // a run just ended this frame
    spells.update(dt, hero.x, hero.y, enemies);
    barTimer += dt;
    if (barTimer >= 0.1) { barTimer = 0; bar.update(spells.cooldowns, spells.flaskCharges); }
    ySort(ySortWorldLayer);
    camera();
    fpsTimer += dt;
    if (fpsTimer >= 0.25) { fpsTimer = 0; const t = run ? ` | ${Math.floor(run.remaining / 60)}:${String(Math.floor(run.remaining % 60)).padStart(2, '0')} | Braziers ${run.braziersLit}/${run.brazierTotal}${run.boss?.active ? ` | Vael ${Math.max(0, Math.ceil(run.boss.hp))}` : ''}` : '';
      overlay.setFps(loop.fps, `HP ${Math.ceil(combat.hp)} | ${enemies?.alive ?? 0} foes${t}`); }
  });
}

void boot();
