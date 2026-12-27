# Silent Measure — Character & Gear Visual System (v1, 2026-12-26)
Zane's rules: humans only; chest dictates everything below the neck; hair color + short/long; beard none/short/long; helms & hoods replace the head; crowns/diadems sit on the head; WoW-like armor looks and progression.

Layers (back→front): shadow, back-hand weapon, body base, chest (full body below neck), head base, beard, hair, crown/diadem OR helm/hood (replaces head+hair+beard), main-hand weapon, VFX.
Facing: one side view, flipped for the other (like Emberhilt).
Anim set: idle 4, run 6, melee 5, cast 5, hit 2, death 6 = 28 frames. Every chest/hair/helm needs all 28.
Weapons: one sprite each, attached via per-frame hand anchor (x, y, angle) — no per-frame weapon art.
Variety: few silhouettes × palette-swap shader (WoW-style recolors). ~4 chest silhouettes (robe, leather, mail, plate) + tier-set silhouettes.
Rarity: grey/white/green/blue/purple/orange; higher tiers add trims, glow, particles.
Perf: on equip change, bake the layered character to one texture per frame; combat draws a single sprite.
Slice scope: 1 hero, 2 chests × 3 palettes, 2 hair, 3 beards, 1 helm, 1 hood, 1 crown, 3 weapons, 2 spell VFX.
