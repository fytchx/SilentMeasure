import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': 412, 'height': 760}, record_video_dir='/tmp/labvid', record_video_size={'width': 412, 'height': 760})
        pg = await ctx.new_page(); await pg.goto('http://127.0.0.1:4173/map.html'); await pg.wait_for_timeout(2000)
        await pg.click('text=Spell Lab'); await pg.wait_for_timeout(300)
        for th in sys.argv[1].split(','):
            await pg.click(f'#elems >> text={th}'); await pg.wait_for_timeout(300)
            for k in '12346785':
                await pg.keyboard.press(k); await pg.wait_for_timeout(1500 if k != '5' else 2600)
        await ctx.close(); await b.close()
asyncio.run(main())
