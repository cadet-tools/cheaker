"""CHEAKER regresijas tests.
Ielādē testa failus (tests/fixtures — tikai sintētiski faili bez personas datiem) un salīdzina
katra faila līmeni, pazīmes un sadaļu skaitu ar tests/baseline.json.
Lietošana:  python tests/run.py            — pārbaude (izeja 1, ja kaut kas mainījies vai ir JS kļūdas)
            python tests/run.py --update   — saglabāt jaunu bāzi pēc apzinātām izmaiņām
"""
import asyncio, glob, json, os, sys, threading, functools, http.server, socketserver

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, 'tests', 'baseline.json')
FILES = sorted(glob.glob(os.path.join(ROOT, 'tests', 'fixtures', '*')))
PORT = 8799

JS = """r => ({ name:r.name, level:r.level, units:(r.units||[]).length,
  words:(r.text||'').split(/\\s+/).filter(Boolean).length,
  sigs:(r.signals||[]).map(s=>s.lvl+':'+String(s.t).replace(/<[^>]+>/g,'').replace(/\\d+/g,'#')).sort(),
  hidden:(r.hidden||[]).length, srcs: r.srcs ? [r.srcs.entries.length, r.srcs.cites.length] : null,
  acad: r.acad ? r.acad.refsCount : null, meta:(r.meta||[]).length, todo: (typeof todoList==='function'? todoList(r).length : -1),
  dq: (typeof defList==='function' ? (defList(r)||[]).length : -1), hist: r.hist ? (r.hist.none ? 'none' : r.hist.sessions) : null })"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(('127.0.0.1', PORT), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


async def snapshot():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        exe = os.environ.get('CHROME')
        b = await p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1200, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text[:200]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
        await pg.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        await pg.goto(f'http://127.0.0.1:{PORT}/'); await pg.wait_for_timeout(1000)
        await pg.evaluate("localStorage.setItem('ck-arch-on','0')")
        for f in FILES:
            await pg.set_input_files('#file', f)
            await pg.wait_for_function("!document.body.classList.contains('loading-files')", timeout=300000)
            await pg.wait_for_timeout(150)
        out = await pg.evaluate(f"results.map({JS})")
        # visas kartītes un sadaļas atvērtas — renderēšanai nedrīkst būt kļūdu
        await pg.evaluate("document.querySelectorAll('.card .card-hd').forEach(h=>h.click()); document.querySelectorAll('details').forEach(d=>d.open=true)")
        await pg.wait_for_timeout(1500)
        await b.close()
        return out, errs


def main():
    srv = serve()
    try:
        out, errs = asyncio.run(snapshot())
    finally:
        srv.shutdown()
    if '--update' in sys.argv:
        json.dump(out, open(BASE, 'w'), ensure_ascii=False, indent=1); print('Bāze saglabāta:', len(out), 'faili'); return 0
    base = json.load(open(BASE)); bad = 0
    if errs: print('JS KĻŪDAS:', *errs[:10], sep='\n  '); bad += 1
    names = {x['name']: x for x in base}
    for y in out:
        x = names.get(y['name'])
        if not x: print('JAUNS FAILS bez bāzes:', y['name']); bad += 1; continue
        diff = []
        for k in x:
            if k == 'sigs':
                a, b2 = set(x[k]), set(y.get(k, []))
                if a - b2: diff.append(f'  - pazuda: {sorted(a - b2)}')
                if b2 - a: diff.append(f'  + jaunas: {sorted(b2 - a)}')
            elif x[k] != y.get(k): diff.append(f'  {k}: {x[k]} -> {y.get(k)}')
        if diff: bad += 1; print(y['name']); print('\n'.join(diff))
    print(f'{len(out)} faili, {bad} atšķirības')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
