import asyncio, sys
from playwright.async_api import async_playwright
from PIL import Image
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':412,'height':800})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto('http://127.0.0.1:4173/map.html'); await pg.wait_for_timeout(2000)
        shots=[]
        for cls in ('Templar','Warrior','Sorcerer'):
            await pg.click(f'text={cls}'); await pg.wait_for_timeout(600)
            await pg.screenshot(path=f'/tmp/s_{cls}_idle.png'); shots.append(f'/tmp/s_{cls}_idle.png')
            key=' ' if cls!='Sorcerer' else 'e'
            await pg.keyboard.press(key); await pg.wait_for_timeout(int(sys.argv[1]) if len(sys.argv)>1 else 260)
            await pg.screenshot(path=f'/tmp/s_{cls}_atk.png'); shots.append(f'/tmp/s_{cls}_atk.png')
            await pg.wait_for_timeout(900)
        await pg.keyboard.down('d'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/s_run.png'); await pg.keyboard.up('d'); shots.append('/tmp/s_run.png')
        await pg.screenshot(path='/tmp/s_full.png')
        print(errs)
        await b.close()
    ims=[Image.open(s) for s in shots]
    out=Image.new('RGB',(160*len(ims),220))
    for i,im in enumerate(ims): out.paste(im.crop((126,250,286,470)),(i*160,0))
    out.save('/tmp/s_all.png')
asyncio.run(main())
