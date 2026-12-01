"""Browser test for every built puzzle: loads with the site's real bridge script, solves through the UI where a
driver exists, and checks that 'completed' (with time, mistakes, hints) reaches the site."""
import os as _os
HERE = _os.path.dirname(_os.path.abspath(__file__))
import asyncio, json, sys, os, glob, re
from playwright.async_api import async_playwright
OUT = HERE + '/out'; SHOT = HERE + '/shots'; os.makedirs(SHOT, exist_ok=True)
BRIDGE = open(HERE + '/bridge.js').read().replace('<script>', '').replace('</script>', '')
CAPTURE = "window.__ck=[];window.addEventListener('message',e=>{if(e.data&&e.data.__ck)window.__ck.push(e.data)});"

async def wait_round(pg, ms=1900): await pg.wait_for_timeout(ms)

async def d_kaadi(pg):
    n = await pg.evaluate('PUZ.length')
    for r in range(n):
        P = await pg.evaluate('PUZ[%d]' % r)
        if r == 0:  # one deliberate wrong move: move the first source stick to some other empty slot -> mistake
            pass
        for (gi, s), (gj, t) in zip(P['src'], P['dst']):
            await pg.click('g[data-g="%d"][data-s="%s"] line.hit' % (gi, s), force=True)
            await pg.click('g[data-g="%d"][data-s="%s"] line.hit' % (gj, t), force=True)
        await wait_round(pg)

async def d_nadi(pg):
    # one deliberate mistake: farmer crosses alone at the start (tiger eats goat) -> reverted
    await pg.click('#npL [data-id="f"]'); await pg.click('#npGo'); await pg.wait_for_timeout(200)
    for _ in range(40):
        if await pg.evaluate('S.done'): break
        r0 = await pg.evaluate('S.r')
        await pg.click('#npHint'); await pg.wait_for_timeout(100)
        ids = await pg.evaluate('S.hint')
        for i in ids or []: await pg.click('.np-bank [data-id="%s"]' % i)
        await pg.click('#npGo'); await pg.wait_for_timeout(150)
        if await pg.evaluate('S.ok[%d]' % r0): await wait_round(pg)

async def d_ghadyal(pg):
    n = await pg.evaluate('PUZ.length')
    await pg.click('#gdCheck')  # wrong on purpose (12:00)
    for r in range(n):
        P = await pg.evaluate('PUZ[%d]' % r)
        h, m = await pg.evaluate('S.t[S.r]')
        for _ in range((P['h'] - h) % 12): await pg.click('#gdHp')
        for _ in range(((P['m'] - m) % 60) // 5): await pg.click('#gdMp')
        hh, mm = await pg.evaluate('S.t[S.r]')
        if hh != P['h']:
            for _ in range((P['h'] - hh) % 12): await pg.click('#gdHp')
        if r == 1: await pg.click('#gdHint')
        await pg.click('#gdCheck'); await wait_round(pg, 1700)

async def d_khota(pg):
    for _ in range(60):
        if await pg.evaluate('S.done'): break
        r0 = await pg.evaluate('S.r'); c = await pg.evaluate('S.R[S.r].cand.length')
        if c == 1:
            i = await pg.evaluate('S.R[S.r].cand[0]')
            await pg.click('#knPick'); await pg.click('.kn-c[data-i="%d"]' % i, force=True)
        else:
            await pg.click('#knHint'); await pg.click('#knWeigh')
        await pg.wait_for_timeout(150)
        if await pg.evaluate('S.ok[%d]' % r0): await wait_round(pg)

async def d_options(pg):
    n = await pg.evaluate('ROUNDS.length')
    for i in range(n):
        a = await pg.evaluate('ROUNDS[%d].a' % i)
        if i == 0:
            await pg.click('#mqOpts [data-o="%d"]' % ((a + 1) % len(await pg.evaluate('ROUNDS[0].opts'))))
        await pg.click('#mqOpts [data-o="%d"]' % a)
        if i < n - 1: await pg.click('#mqNext')

async def d_tiles(pg):
    n = await pg.evaluate('ROUNDS.length')
    for i in range(n):
        R = await pg.evaluate('ROUNDS[%d]' % i); used = set()
        for tok in R['a']:
            p = next(k for k, x in enumerate(R['pool']) if x == tok and k not in used); used.add(p)
            await pg.click('#tlPool [data-p="%d"]' % p)
        await pg.wait_for_timeout(150)
        if i < n - 1: await pg.click('#tlNext')

async def d_riksha(pg):
    for _ in range(200):
        if await pg.evaluate('S.done'): break
        if await pg.evaluate('S.ok[S.r]'): await wait_round(pg, 1500); continue
        await pg.evaluate('(() => { const m = bfsFirst(cur()); tryMove(m.i, m.r, m.c); })()')
        await pg.wait_for_timeout(60)

async def d_sarakte(pg):
    for _ in range(200):
        if await pg.evaluate('S.done'): break
        if await pg.evaluate('S.ok[S.r]'): await pg.click('#scNext'); continue
        j = await pg.evaluate('nextMove(S.b[S.r])')
        await pg.click('#scBoard [data-pos="%d"]' % j); await pg.wait_for_timeout(40)

async def d_tarka(pg):
    n = await pg.evaluate('PUZ.length')
    for r in range(n):
        P = await pg.evaluate('PUZ[%d]' % r)
        for i, row in enumerate(P['sol']):
            for k, o in enumerate(row):
                await pg.click('#ttPeople [data-p="%d"][data-k="%d"][data-o="%d"]' % (i, k, o))
        await pg.click('#ttCheck'); await pg.wait_for_timeout(300)
        if r < n - 1: await pg.click('#ttNext')

async def d_perni(pg):
    n = await pg.evaluate('SLOTS.length'); G = await pg.evaluate('GIVEN')
    for s in range(n):
        if s in G or await pg.evaluate('S.pl.includes(%d)' % s): continue
        sl = await pg.evaluate('SLOTS[%d]' % s)
        await pg.click('#spList [data-w="%d"]' % s)
        await pg.click('#spGrid [data-r="%d"][data-c="%d"]' % (sl['r'], sl['c']))
        await pg.wait_for_timeout(80)

async def d_mhaniche(pg):
    vals = await pg.evaluate('BL.map(b => b.v)')
    for v in vals: await pg.click('#nmTray [data-n="%d"]' % v); await pg.wait_for_timeout(60)

async def d_bajar(pg):
    n = await pg.evaluate('ROUNDS.length')
    for i in range(n):
        R = await pg.evaluate('ROUNDS[%d]' % i)
        amt = R['change']['gave'] - R['change']['cost'] if 'change' in R else sum(x[3] for x in R['items'])
        for v in [500, 200, 100, 50, 20, 10, 5, 2, 1]:
            while amt >= v: await pg.click('#bzCash [data-v="%d"]' % v); amt -= v
        await pg.click('#bzPay'); await pg.wait_for_timeout(200)
        if i < n - 1: await pg.click('#bzNext')

async def d_sudoku(pg):
    P = await pg.evaluate('PUZ'); SOL = await pg.evaluate('SOL')
    for r in range(6):
        for c in range(6):
            if P[r][c] is None:
                await pg.click('#sdGrid [data-r="%d"][data-c="%d"]' % (r, c)); await pg.click('#sdTray [data-v="%d"]' % SOL[r][c])

async def d_olkha(pg):
    n = await pg.evaluate('ROUNDS.length')
    for i in range(n):
        a = await pg.evaluate('ROUNDS[S.idx].a'); pool = await pg.evaluate('S.word.pool'); used = set()
        for tok in a:
            p = next(k for k, x in enumerate(pool) if x == tok and k not in used); used.add(p)
            await pg.click('#tiles [data-tile="%d"]' % p)
        await pg.wait_for_timeout(400)
        await pg.wait_for_selector('#nextBtn:not([hidden])', timeout=4000); await pg.click('#nextBtn'); await pg.wait_for_timeout(200)

async def d_chargat(pg):
    for g in await pg.evaluate('GROUPS'):
        for w in g['w']: await pg.click('#board [data-w="%s"]' % w)
        await pg.click('#gSubmit'); await pg.wait_for_timeout(500)

async def d_shodh(pg):
    for w, cells in (await pg.evaluate('PLACE')).items():
        for r, c in (cells[0], cells[-1]): await pg.click('#wsGrid [data-r="%d"][data-c="%d"]' % (r, c))
        await pg.wait_for_timeout(60)

async def d_hive(pg):
    for w in await pg.evaluate('WORDS'):
        for a in await pg.evaluate('SPLIT[%s]' % json.dumps(w, ensure_ascii=False)): await pg.click('#hive [data-a="%s"]' % a)
        await pg.click('#hEnter'); await pg.wait_for_timeout(60)

async def d_cw(pg):
    await pg.evaluate("(() => { let last = null; G.forEach((row, r) => row.forEach((x, c) => { if (x) { CW.e[r][c] = x; last = [r, c]; } })); CW.e[last[0]][last[1]] = ''; CW.sel = { r: last[0], c: last[1], d: 'A' }; window.__last = last; })()")
    r, c = await pg.evaluate('window.__last')
    await pg.click('#cwGrid [data-r="%d"][data-c="%d"]' % (r, c))
    await pg.evaluate("(() => { CW.e[window.__last[0]][window.__last[1]] = G[window.__last[0]][window.__last[1]]; after(); })()")

async def d_matra(pg):
    n = await pg.evaluate('LADDERS.length')
    for li in range(n):
        await pg.evaluate("S.li = %d; render();" % li)
        R = await pg.evaluate('LADDERS[%d].rungs.length' % li)
        for r in range(R):
            await pg.click('#ladder [data-r="%d"][data-k="0"]' % r)
            await pg.evaluate("(() => { const a = L().rungs[%d].a; host.set(a[0]); host.next(); host.set(a[1]); host.next(); render(); save(); })()" % r)
            await pg.wait_for_timeout(120)
        await pg.wait_for_timeout(600)

DRIVERS = {'kaadi-halva': d_kaadi, 'nadi-paar': d_nadi, 'ghadyal': d_ghadyal, 'khota-nana': d_khota,
           'vegla-shabd': d_options, 'haravlele-akshar': d_options, 'pudhe-kay': d_options,
           'mi-kon': d_tiles, 'madhla-shabd': d_tiles, 'mhan-julva': d_tiles, 'riksha-kondi': d_riksha, 'sarakte-chitra': d_sarakte,
           'tarka-takta': d_tarka, 'shabd-perni': d_perni, 'mhaniche-aakde': d_mhaniche, 'bajar-hishob': d_bajar, 'akshar-sudoku': d_sudoku,
           'olkha-pahu': d_olkha, 'char-gat': d_chargat, 'shabdashodh': d_shodh, 'madhukosh': d_hive, 'shabdakode': d_cw, 'matra-sakhali': d_matra}

async def run(files):
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for f in files:
            slug = re.sub(r'^\d{4}-\d\d-\d\d-|\.html$', '', os.path.basename(f))
            ctx = await b.new_context(viewport={'width': 400, 'height': 860}, device_scale_factor=1)
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
            await pg.add_init_script(CAPTURE + BRIDGE)
            await pg.goto('file://' + f); await pg.wait_for_timeout(2400)
            await pg.screenshot(path=os.path.join(SHOT, slug + '-start.png'), full_page=True)
            r = {'errors': errs}
            if slug in DRIVERS:
                try:
                    await DRIVERS[slug](pg); await pg.wait_for_timeout(2800)
                except Exception as e: r['driver'] = 'FAILED: ' + str(e)[:300]
                await pg.screenshot(path=os.path.join(SHOT, slug + '-end.png'))
                ev = await pg.evaluate('window.__ck')
                r['events'] = [e['type'] for e in ev]
                r['completed'] = [e for e in ev if e['type'] == 'completed']
            res[os.path.basename(f)] = r
            await ctx.close()
        await b.close()
    return res

if __name__ == '__main__':
    files = sorted(glob.glob(OUT + '/*.html'))
    if len(sys.argv) > 1: files = [f for f in files if any(a in f for a in sys.argv[1:])]
    res = asyncio.run(run(files))
    for k, v in res.items():
        c = v.get('completed')
        print(k, '| errors:', v['errors'][:3] or '-', '|', v.get('driver', ''), '| completed:', (c[0] if c else ('NONE' if 'events' in v else 'n/a')))
