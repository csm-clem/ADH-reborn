"""Écho des réponses : l'Arcade et les boutons de « Retrouvez ! » reprennent celui de « Nommez ! ».

Bonne réponse : anneau vert qui s'élargit et s'efface. Erreur : secousse de 420 ms, rouge tenu,
puis le même écho. L'écho d'un bouton de position n'a pas de texte. Au doigt, aucun fond de
survol ne reste sur le bouton touché. Mouvement réduit : aucune animation, l'anneau reste immobile.
"""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

h = {}
exec(Path('tools/qa/beta-browser.py').read_text().split('with sync_playwright()')[0], h)
BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
h['BASE'] = BASE
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work')) / 'answer-motion'
OUT.mkdir(parents=True, exist_ok=True)
arcade_src = Path('tools/qa/arcade.py').read_text()
SEED = arcade_src.split('seed = """')[1].split('"""')[0]
TARGET = arcade_src.split('target = """')[1].split('"""')[0]
NATURAL = [0, 2, 4, 5, 7, 9, 11]
ANIMS = (
    """s=>[...document.querySelectorAll(s)].flatMap(e=>e.getAnimations().map(a=>a.animationName))"""
)
THEME = """t=>{const r=document.documentElement;r.dataset.theme=t;new MutationObserver(()=>{if(r.dataset.theme!==t)r.dataset.theme=t}).observe(r,{attributes:true,attributeFilter:['data-theme']})}"""
errors = []


def arcade(q, theme, reduced):
    q.goto(BASE)
    q.evaluate(SEED)
    q.reload()
    q.wait_for_timeout(300)
    q.evaluate(THEME, theme)
    q.locator('[data-action=arcade]:visible').first.click()
    q.locator('[data-mode=zones-natural]').click()
    q.wait_for_selector('[data-arcade-answer]:not([disabled])', timeout=5000)
    note = q.evaluate(TARGET) % 12
    q.locator(f'[data-arcade-answer="{note}"]').click()
    # Bonne réponse : écho vert sur la roue et sur le manche, nouvelle pastille qui entre.
    assert q.locator('.wheel-echo:not(.wrong)').count() == 1
    assert q.locator('.arcade-neck .echo-dot').count() == 1
    assert q.locator('.arcade-neck .neck-point.pilot-marker[data-view-key]').count() == 1
    if not reduced:
        assert 'dot-enter' in q.evaluate(ANIMS, '.arcade-neck .pilot-marker')
        assert 'wheel-leave' in q.evaluate(ANIMS, '.wheel-echo')
    q.wait_for_timeout(1300)
    assert q.locator('.wheel-echo, .arcade-neck .answer-echo').count() == 0
    q.wait_for_selector('[data-arcade-answer]:not([disabled])', timeout=3000)
    note = q.evaluate(TARGET) % 12
    wrong = NATURAL[(NATURAL.index(note) + 1) % 7]
    q.locator(f'[data-arcade-answer="{wrong}"]').click()
    # Erreur : rouge sur la réponse donnée (secousse), vert sur la bonne ; manche sans écho.
    assert q.locator('.wheel-echo.wrong').count() == 1
    assert q.locator('.wheel-echo:not(.wrong)').count() == 1
    assert q.locator('.arcade-neck .echo-dot').count() == 0
    names = q.evaluate(ANIMS, '.wheel-echo.wrong')
    if reduced:
        assert names == [], names
    else:
        assert 'wheel-shake' in names and 'wheel-leave' in names, names
    q.screenshot(path=str(OUT / f'arcade-{theme}{"-reduit" if reduced else ""}.png'))
    q.wait_for_timeout(1500)
    assert q.locator('.wheel-echo').count() == 0


def positions(q, theme, reduced):
    h['launch'](q, 'mix-4-find')
    q.evaluate(THEME, theme)
    q.locator('[data-pilot-action=toggle-positions]:visible').first.click()
    q.wait_for_timeout(250)
    t = h['snap'](q)['session']['queue'][0]['target']
    wrong_fret = (t['fret'] + 2) % 5
    button = q.locator(
        f'.position-grid-row [data-string="{t["string"]}"][data-fret="{wrong_fret}"]'
    )
    label = button.inner_text()
    button.click()
    echo = button.locator('.position-echo.wrong')
    assert echo.count() == 1
    assert echo.inner_text() == '', 'l’écho ne double pas le libellé'
    assert button.inner_text() == label
    right = q.locator(
        f'.position-grid-row [data-string="{t["string"]}"][data-fret="{t["fret"]}"] .position-echo:not(.wrong)'
    )
    assert right.count() == 1
    names = q.evaluate(ANIMS, '.position-echo.wrong')
    if reduced:
        assert names == [], names
    else:
        assert 'position-shake' in names and 'position-leave' in names, names
    q.screenshot(path=str(OUT / f'positions-{theme}{"-reduit" if reduced else ""}.png'))
    q.wait_for_timeout(1400)
    assert q.locator('.position-echo').count() == 0
    # Au doigt, le bouton touché reprend le fond des autres (pas de survol collé).
    bg = q.evaluate(
        """([s,f])=>{const g=f=>getComputedStyle(document.querySelector(`.position-grid-row [data-string="${s}"][data-fret="${f}"]`)).backgroundColor;return [g(f),g(f===1?2:1)]}""",
        [t['string'], wrong_fret],
    )
    assert bg[0] == bg[1], bg


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox']
    )
    for theme, reduced in [('light', False), ('dark', False), ('light', True)]:
        c = b.new_context(
            service_workers='block',
            has_touch=True,
            is_mobile=True,
            viewport={'width': 390, 'height': 844},
            reduced_motion='reduce' if reduced else 'no-preference',
        )
        q = c.new_page()
        q.on('pageerror', lambda e: errors.append(str(e)))
        arcade(q, theme, reduced)
        positions(q, theme, reduced)
        c.close()
    b.close()
assert not errors, errors
print('answer-motion ok')
