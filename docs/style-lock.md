# Silent Measure character style lock (2026-12-28)

Reference: art/style_reference_poses.png (6 approved key poses) and art/body_poses6.png (game-size).

- Side view facing right, slight 3/4 turn of the torso. Humans only.
- ~57 pixels tall standing (Gemini draws on an ~8 px grid at 2048 wide; we read its native grid, never resize).
- Chunky pixels: every detail (emblems, buckles, trim) at the character's own pixel size. No thin lines.
- One dark outline color (24,14,20). 1 px. No anti-aliasing, no blur, no glow in base art.
- <= 16 colors per sprite, light from upper left, warm skin and cloth.
- Flat magenta #FF00FF background for every Gemini output.
- Weapons are never drawn on the body: fists closed for grip poses, open palm for casting.
- Chest art covers everything below the neck; helms/hoods replace the head; crowns sit on it.
- Processing: tools/grid_sample.py (detect grid, median-sample cell centers, shared palette, single outline).
