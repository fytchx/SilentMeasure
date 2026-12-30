"""Scripted survivor playtest: moves in circles, casts, picks cards. Screenshots -> /tmp/g_*.png, video -> /tmp/gvid"""
import asyncio, sys
from playwright.async_api import async_playwright
VIDEO = len(sys.argv) > 1 and sys.argv[1] == 'video'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        kw = dict(viewport={'width': 412, 'height': 800})
        if VIDEO: kw.update(record_video_dir='/tmp/gvid', record_video_size={'width': 412, 'height': 800})
        ctx = await b.new_context(**kw); pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto('http://127.0.0.1:4173/game.html'); await pg.wait_for_timeout(3500); await pg.click('#begin')
        await pg.evaluate('__game.time = 110; __game.S.hp = __game.S.maxHp = 9999')
        dirs = ['d', 's', 'a', 'w']; shot = 0
        for i in range(40):
            k = dirs[(i // 3) % 4]; await pg.keyboard.down(k)
            await pg.keyboard.press('1234'[i % 4])
            await pg.wait_for_timeout(450)
            await pg.keyboard.up(k)
            if await pg.is_visible('#cards'):
                if i % 8 == 0: await pg.screenshot(path=f'/tmp/g_card.png')
                await pg.click('#cards button >> nth=0')
            if i in (8, 18, 30, 39): await pg.screenshot(path=f'/tmp/g_{shot}.png'); shot += 1
        info = await pg.evaluate('({lvl: __game.lvl, n: __game.horde.count, t: Math.round(__game.time)})')
        print('info', info, 'errors', errs[:5]); await ctx.close(); await b.close()
asyncio.run(main())
