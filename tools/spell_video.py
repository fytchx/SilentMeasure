"""Record the Templar kit in action -> /tmp/vid/*.webm"""
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width': 412, 'height': 760}, record_video_dir='/tmp/vid', record_video_size={'width': 412, 'height': 760})
        pg = await ctx.new_page(); await pg.goto('http://127.0.0.1:4173/map.html'); await pg.wait_for_timeout(2000)
        for k, wait in (('1', 2600), ('2', 2200), ('3', 4500), ('4', 2600), (' ', 700), (' ', 900)):
            await pg.keyboard.press(k); await pg.wait_for_timeout(wait)
        await ctx.close(); await b.close()
asyncio.run(main())
