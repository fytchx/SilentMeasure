"""Spell Lab contact sheet: each behaviour in several elements -> /tmp/lab.png"""
import asyncio, sys
from playwright.async_api import async_playwright
from PIL import Image
THEMES = sys.argv[1].split(',') if len(sys.argv) > 1 else ['Fire', 'Frost', 'Storm', 'Nature']
# (key, ms after cast to capture)
SHOTS = [('1', 420), ('2', 700), ('3', 330), ('4', 640), ('5', 1300), ('6', 700), ('7', 260), ('8', 420)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 412, 'height': 800})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://127.0.0.1:4173/map.html'); await pg.wait_for_timeout(2000)
        await pg.click('text=Spell Lab'); await pg.wait_for_timeout(400)
        rows = []
        for th in THEMES:
            await pg.click(f'#elems >> text={th}'); await pg.wait_for_timeout(300); row = []
            for k, ms in SHOTS:
                await pg.keyboard.press(k); await pg.wait_for_timeout(ms)
                f = f'/tmp/lab_{th}_{k}.png'; await pg.screenshot(path=f); row.append(f)
                await pg.wait_for_timeout(1600 if k != '5' else 4200)
            rows.append(row)
        print('errors', errs[:5]); await b.close()
    W, H = 260, 200
    out = Image.new('RGB', (W * 8, H * len(rows)))
    for r, row in enumerate(rows):
        for c, f in enumerate(row): out.paste(Image.open(f).crop((76, 150, 76 + W, 150 + H)), (c * W, r * H))
    out.save('/tmp/lab.png')
asyncio.run(main())
