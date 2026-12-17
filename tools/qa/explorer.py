"""Explorer : onglet, une hauteur d'écran, « Où est… ? », Noms, défilement, retour du navigateur."""

from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright
import os

ROOT = Path(__file__).resolve().parents[2]
out = ROOT / os.environ.get('ADH_QA_OUTPUT', 'work/explorer')
out.mkdir(parents=True, exist_ok=True)


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
base = os.environ.get('ADH_BASE_URL') or f'http://127.0.0.1:{server.server_port}/'
SEED = """async(theme)=>{const {makeProfile}=await import('./core.js');const {initialState}=await import('./state.js');const {STATE_KEY}=await import('./release.js');localStorage.setItem(STATE_KEY,JSON.stringify({...initialState(),profile:makeProfile('guitar6'),notation:'latin',sound:false,beginnerGuide:false,theme}));}"""
SIZES = [(390, 844), (360, 640), (320, 568), (844, 390), (667, 375), (1280, 800)]
THEMES = ['light', 'dark', 'accessible', 'paper']
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'),
        headless=True,
        args=['--no-sandbox'],
    )
    for i, (w, h) in enumerate(SIZES):
        theme = THEMES[i % len(THEMES)]
        context = browser.new_context(service_workers='block', viewport={'width': w, 'height': h})
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base)
        page.evaluate(SEED, theme)
        page.reload()
        page.evaluate("()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        tab = page.locator('.shell [data-action="explorer"]:visible').first
        tab.click()
        page.locator('.explorer-page').wait_for()
        assert tab.get_attribute('aria-current') == 'page', 'onglet Explorer actif'
        assert page.locator('.explorer-page [data-action="home"]').count() == 0, (
            'plus de bouton retour'
        )
        # Une note : toutes ses positions, jusqu'à la case 24.
        do = page.locator('[data-explorer-note][data-value="0"]')
        do.click()
        assert do.get_attribute('aria-checked') == 'true', 'Do choisi dans le contrôle segmenté'
        assert page.locator('.explorer-neck .neck-point').count() == 12, (
            'Do : 12 positions sur 6 cordes'
        )
        assert '12 positions' in page.locator('.explorer-out').inner_text()
        # Toucher la note choisie la retire (la pastille disparaît), puis la remettre.
        do.click()
        assert page.locator('.explorer-chips [aria-checked="true"]').count() == 0, 'Do retiré'
        do.click()
        # Une ligne, des cases de 44 px au moins, sans débordement.
        cells = page.locator('.explorer-chips [role=radio]').evaluate_all(
            'es=>es.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),r.width]})'
        )
        assert len({t for t, _ in cells}) == 1 and min(w for _, w in cells) >= 43.5, cells
        assert page.evaluate('document.scrollingElement.scrollWidth<=innerWidth'), 'débordement'
        # Une case touchée.
        hit = page.locator('.explorer-neck [data-lesson-string="5"][data-lesson-fret="0"]')
        hit.focus()
        hit.press('Enter')
        assert 'Mi3' in page.locator('.explorer-out').inner_text(), page.locator(
            '.explorer-out'
        ).inner_text()
        # Tout tient sur une hauteur d'écran.
        m = page.evaluate("""()=>{const v=document.querySelector('.explorer-neck'),svg=v.querySelector('svg'),b=v.getBoundingClientRect();
          const cells=[...svg.querySelectorAll('[data-lesson-string="0"]')];
          const shown=cells.filter(g=>{const r=g.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1}).map(g=>+g.dataset.lessonFret);
          // Case 1 cède son premier quart à la corde à vide (open-string-hit.py) : mesurée à partir de la case 2.
          const widths=cells.filter(g=>+g.dataset.lessonFret>1).map(g=>g.getBoundingClientRect().width);
          const ys=[...svg.querySelectorAll('.neck-string')].map(r=>{const q=r.getBoundingClientRect();return q.top+q.height/2}).sort((a,b)=>a-b);
          const rows=ys.slice(1).map((y,i)=>y-ys[i]);
          return {doc:document.scrollingElement.scrollHeight,vh:innerHeight,last:Math.max(...shown),minW:Math.min(...widths),minRow:Math.min(...rows),
            scrolls:v.scrollWidth>v.clientWidth,touch:getComputedStyle(v).touchAction,end:v.dataset.scrollEnd}}""")
        assert m['doc'] <= m['vh'] + 1, f'{w}x{h} : page {m["doc"]} px pour {m["vh"]} px'
        assert m['last'] >= 5, f'{w}x{h} : cases 0 à {m["last"]} visibles'
        assert m['minW'] >= 43.5, f'{w}x{h} : case de {m["minW"]} px'
        assert m['minRow'] >= 18, f'{w}x{h} : cordes espacées de {m["minRow"]} px'
        assert m['scrolls'] and m['touch'] == 'pan-x pan-y' and m['end'] == 'false', m
        page.screenshot(path=str(out / f'explorer-{w}x{h}-{theme}.png'))
        context.close()

    # Noms, défilement à la souris sans note jouée, retour du navigateur.
    context = browser.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(base)
    page.evaluate(SEED, 'light')
    page.reload()
    page.locator('.shell [data-action="explorer"]:visible').first.click()
    page.locator('[data-explorer-names]').click()
    assert page.locator('[data-explorer-names]').get_attribute('aria-pressed') == 'true'
    assert page.locator('.explorer-neck .neck-cell-name rect').count() == 6 * 25
    viewport = page.locator('.explorer-neck')
    box = viewport.bounding_box()
    page.mouse.move(box['x'] + box['width'] - 30, box['y'] + box['height'] / 2)
    page.mouse.down()
    page.mouse.move(box['x'] + 40, box['y'] + box['height'] / 2, steps=8)
    page.mouse.up()
    assert viewport.evaluate('v=>v.scrollLeft') > 100, 'glisser fait défiler'
    assert page.locator('.explorer-out').inner_text().strip() == '', 'glisser ne joue pas de note'
    page.screenshot(path=str(out / 'explorer-noms.png'))
    # Retour du navigateur : revient sur Explorer (avant : Parcours).
    page.locator('.shell [data-action="stats"]:visible').first.click()
    page.go_back()
    page.locator('.explorer-page').wait_for()
    context.close()
    browser.close()

server.shutdown()
assert not errors, errors
print(
    "explorer: onglet, une hauteur d'écran (6 formats, 4 apparences), Où est, Noms, défilement, retour du navigateur"
)
