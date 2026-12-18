"""Grille de boutons de « Retrouvez ! » : toutes les cordes visibles sans défiler, de 4 à 8 cordes.

Portrait : la grille garde le sens du manche et prend sa place. Paysage court : diagramme d'accord
(une colonne par corde, corde 1 à droite). Cases d'au moins 44 px, 40 px sur petit téléphone et
38 px en 568×320. Seule exception admise : guitare 8 cordes en 320×568 (au moins 7 cordes).
Aucun débordement de page, « Masquer les boutons » dans l'écran, « À vide » sur une ligne.
"""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

h = {}
exec(Path('tools/qa/beta-browser.py').read_text().split('with sync_playwright()')[0], h)
BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
h['BASE'] = BASE
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work')) / 'position-grid'
OUT.mkdir(parents=True, exist_ok=True)
SIZES = [
    (320, 568),
    (360, 640),
    (390, 844),
    (768, 1024),
    (568, 320),
    (667, 375),
    (844, 390),
    (1024, 768),
]
INSTRUMENTS = {'bass4': 4, 'guitar6': 6, 'guitar8': 8}
MEASURE = """()=>{const g=document.querySelector('.position-grid-panel'),r=g.getBoundingClientRect();
const bs=[...g.querySelectorAll('.position-grid button')];
const inside=b=>{const x=b.getBoundingClientRect();return x.top>=r.top-1&&x.bottom<=r.bottom+1&&x.left>=-1&&x.right<=innerWidth+1&&x.bottom<=innerHeight+1};
const rows=new Set(bs.filter(inside).map(b=>b.dataset.string));
const open=bs.find(b=>b.dataset.fret==='0');const t=document.querySelector('.position-toggle-slot').getBoundingClientRect();
return {strings:rows.size,all:bs.every(inside),minH:Math.min(...bs.map(b=>b.getBoundingClientRect().height)),
minW:Math.min(...bs.map(b=>b.getBoundingClientRect().width)),openLines:Math.round(open.scrollHeight/parseFloat(getComputedStyle(open).lineHeight||16)),
openFits:open.scrollWidth<=open.clientWidth+1,toggle:t.bottom<=innerHeight+1&&t.top>=0,
page:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
columns:getComputedStyle(document.querySelector('.position-grid-row')).display==='contents'}}"""
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox']
    )
    for instrument, count in INSTRUMENTS.items():
        for w, ht in SIZES:
            context = browser.new_context(
                service_workers='block',
                has_touch=True,
                is_mobile=True,
                viewport={'width': w, 'height': ht},
            )
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(f'{instrument} {w}×{ht} JS : {e}'))
            h['launch'](page, 'mix-4-find', instrument)
            page.locator('[data-pilot-action=toggle-positions]:visible').first.click()
            page.mouse.move(1, 1)
            page.wait_for_timeout(300)
            m = page.evaluate(MEASURE)
            tag = f'{instrument} {w}×{ht}'
            landscape = w > ht and ht <= 600
            least = 7 if (instrument, w, ht) == ('guitar8', 320, 568) else count
            floor = 38 if ht <= 360 else 40 if (ht <= 700 or w <= 360) else 44
            if m['strings'] < least or (least == count and not m['all']):
                errors.append(f'{tag} : {m["strings"]} cordes visibles sur {count}')
            if m['minH'] < floor - 0.5 or m['minW'] < floor - 0.5:
                errors.append(f'{tag} : case de {m["minW"]:.0f}×{m["minH"]:.0f} px (< {floor})')
            if m['page'][0] > w or m['page'][1] > ht:
                errors.append(f'{tag} : la page déborde ({m["page"]})')
            if not m['toggle']:
                errors.append(f'{tag} : « Masquer les boutons » hors de l’écran')
            if not m['openFits'] or m['openLines'] > 1:
                errors.append(f'{tag} : « À vide » ne tient pas sur une ligne')
            if m['columns'] != landscape:
                errors.append(
                    f'{tag} : disposition {"diagramme d’accord" if m["columns"] else "manche"} inattendue'
                )
            page.screenshot(path=str(OUT / f'{instrument}-{w}x{ht}.png'))
            context.close()
    browser.close()

if errors:
    raise SystemExit('position-grid :\n' + '\n'.join(errors))
print('position-grid ok')
