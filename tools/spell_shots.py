"""Headless capture of each Templar spell at key moments -> /tmp/spells.png"""
import asyncio, sys
from playwright.async_api import async_playwright
from PIL import Image
PLAN = [('1', [150, 350, 600, 900, 1300]), ('2', [250, 480, 560, 640, 900]), ('3', [300, 900, 1800, 3000, 5000]), ('4', [200, 500, 900, 1300, 1700])]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 412, 'height': 800})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto('http://127.0.0.1:4173/map.html'); await pg.wait_for_timeout(2500)
        rows = []
        for key, times in PLAN:
            shots = []; t0 = 0
            await pg.keyboard.press(key)
            for t in times:
                await pg.wait_for_timeout(t - t0); t0 = t
                f = f'/tmp/sp_{key}_{t}.png'; await pg.screenshot(path=f); shots.append(f)
            await pg.wait_for_timeout(int(sys.argv[1]) if len(sys.argv) > 1 else 2500)
            rows.append(shots)
        print('errors:', errs[:5])
        await b.close()
    W, H = 412, 330
    out = Image.new('RGB', (W * 5, H * len(rows)))
    for r, shots in enumerate(rows):
        for c, f in enumerate(shots): out.paste(Image.open(f).crop((0, 110, W, 110 + H)), (c * W, r * H))
    out.save('/tmp/spells.png')
asyncio.run(main())
