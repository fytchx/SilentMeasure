# Silent Measure

Solo-dev mobile ARPG in an Emberhilt-style pixel look with WoW-style gear.
Stack: Vite + TypeScript + PixiJS (WebGL). React-free game loop.

## Step 1: character layer system (placeholder art)
- `src/character/rules.ts` — Zane's rules: chest = everything below the neck; helm/hood replace the head; crown sits on the head; hair short/long + color; beard none/short/long.
- `src/character/anims.ts` — the shared 28-frame set (idle 4, run 6, melee 5, cast 5, hit 2, death 6) and per-frame weapon hand anchors.
- `src/character/baker.ts` — merges all layers into one texture per frame; re-bakes only when the look changes.
- `src/character/placeholder.ts` — programmer art. Real Gemini sprites replace this, one layer at a time.
- Stress test button: 200 baked heroes on screen with an fps counter.

## Run on your phone (Termux)
```
npm install
npm run dev
```
Then open http://localhost:5173 in your phone browser.

## Tests
```
npm test
```

See `docs/character-gear-visuals.md` for the visual spec.
