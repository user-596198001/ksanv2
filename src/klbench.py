import asyncio, json, sys
from playwright.async_api import async_playwright
URL='http://localhost:8765/klinux.html'
BIG=json.dumps({'files':{('/home/operator/Documents/f%04d.txt'%i):('x'*800+'\n')*3 for i in range(800)},'dirs':['/home/operator/Documents']})
async def run(before):
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':1440,'height':900})
        await c.add_init_script("sessionStorage.setItem('archive-auth','1');sessionStorage.setItem('ksan.lx.booted','1');localStorage.setItem('ksan.lx.ksan.vfs',%s);window.__raf=0;var _r=window.requestAnimationFrame;window.requestAnimationFrame=function(f){window.__raf++;return _r.call(window,f)};" % json.dumps(BIG))
        if before:
            src=open('/tmp/klinux.before.js').read()
            await c.route('**/klinux.js', lambda r: r.fulfill(body=src, content_type='text/javascript'))
        pg=await c.new_page(); cdp=await c.new_cdp_session(pg); await cdp.send('Performance.enable')
        async def m(): return {x['name']:x['value'] for x in (await cdp.send('Performance.getMetrics'))['metrics']}
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        # close any startup windows so the desktop is idle
        await pg.evaluate("KLinux.wins().slice().forEach(w=>KLinux.close(w))"); await pg.wait_for_timeout(600)
        r0=await pg.evaluate('window.__raf'); await pg.wait_for_timeout(3000); r1=await pg.evaluate('window.__raf')
        idle=(r1-r0)/3
        # drag test: open Files, drag its header 400 px in 120 steps
        await pg.evaluate("KLinux.open('files')"); await pg.wait_for_timeout(800)
        hdr=pg.locator('.kw .kw-h').last; bb=await hdr.bounding_box()
        a=await m(); t0=await pg.evaluate('performance.now()')
        await pg.mouse.move(bb['x']+bb['width']/2, bb['y']+12); await pg.mouse.down()
        await pg.mouse.move(bb['x']+bb['width']/2+400, bb['y']+212, steps=120); await pg.mouse.up(); await pg.wait_for_timeout(300)
        z=await m()
        drag={'layouts':z['LayoutCount']-a['LayoutCount'],'layout_ms':round((z['LayoutDuration']-a['LayoutDuration'])*1000,1),'style_ms':round((z['RecalcStyleDuration']-a['RecalcStyleDuration'])*1000,1)}
        # files navigation with a ~2 MB filesystem
        a=await m()
        for i in range(25):
            await pg.evaluate("(()=>{const b=[...document.querySelectorAll('.kf-side button')];b.forEach(x=>x.click());})()")
        z=await m(); fsnav=round((z['ScriptDuration']-a['ScriptDuration'])*1000,1)
        # editor: 3000-line doc, 150 keystrokes
        await pg.evaluate("KLinux.open('editor')"); await pg.wait_for_timeout(600)
        await pg.evaluate("(()=>{const t=[...document.querySelectorAll('.kw[data-app=editor] textarea')].pop(); t.value=Array(3000).fill('line of code').join('\\n'); t.dispatchEvent(new Event('input'));t.focus();t.setSelectionRange(5,5)})()")
        a=await m(); await pg.keyboard.type('x'*150); z=await m()
        ed={'script_ms':round((z['ScriptDuration']-a['ScriptDuration'])*1000,1),'layout_ms':round((z['LayoutDuration']-a['LayoutDuration'])*1000,1)}
        await b.close()
        return {'idle_raf_per_s':round(idle,1),'drag':drag,'files_nav_script_ms':fsnav,'editor_150_keys':ed}
async def main():
    for label,before in [('before',True),('after',False)]:
        res=[await run(before) for _ in range(2)]
        print(label, json.dumps(res))
asyncio.run(main())
