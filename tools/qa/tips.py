"""Recette des astuces contextuelles (tips.js), validées par Clément le 15 déc. 2026.

Vérifie : états vides de Progrès, Succès et Arcade ; balise sur ⚙ dans un exercice (paramètre de
débogage ?tips-preview = dès la première question), sa bulle au clavier et sa mémoire ; terme
touchable au dos d'une carte de Succès ; interrupteur « Astuces » de Réglages › Aide (role=switch,
aria-checked) qui coupe les balises. Captures au format de l'écran dans les quatre apparences.
Le signal « deux touches à côté de la cible » est couvert par tests/tips.test.mjs (nearMiss).
"""

from playwright.sync_api import sync_playwright
import json
import os
from pathlib import Path

BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
OUT = Path(os.environ.get('ADH_QA_OUTPUT', '/tmp/adh-tips'))
OUT.mkdir(parents=True, exist_ok=True)
CHROMIUM = os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium')
THEMES = ['light', 'dark', 'accessible', 'paper']

SEED = """async({theme,tips,passed})=>{
 const {makeProfile}=await import('./core.js'),{initialState}=await import('./state.js'),
  {STATE_KEY,PILOT_KEY}=await import('./release.js'),{initialPilotStore}=await import('./pilot.js');
 const profile=makeProfile('guitar6'),store=initialPilotStore();
 store.profiles[profile.key]={profile,attempts:[],later:[],session:null,discoveredModules:[],
  seenInstructions:[],navigation:{route:null,chapter:null}};
 localStorage.setItem(STATE_KEY,JSON.stringify({...initialState(),profile,sound:false,theme,tips}));
 if(passed)store.profiles[profile.key].attempts=[{id:'qa',activity:'qa',at:Date.now(),passed:true,finished:true,
  events:[{target:{string:0,fret:0,midi:profile.tuning[0]},mode:'name',correct:true,ms:1200,at:Date.now(),retry:false,aids:[]}]}];
 localStorage.setItem(PILOT_KEY,JSON.stringify(store));
}"""


def open_app(browser, theme='light', url='', tips=True, size=(390, 844), passed=False):
    ctx = browser.new_context(
        service_workers='block', viewport={'width': size[0], 'height': size[1]}
    )
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + url)
    page.evaluate(f'({SEED})({json.dumps({"theme": theme, "tips": tips, "passed": passed})})')
    page.reload()
    page.wait_for_selector('[data-action="arcade"]', state='attached')
    return ctx, page, errors


def nav(page, action):
    page.evaluate('a=>document.querySelector(`[data-action="${a}"]`).click()', action)
    page.wait_for_timeout(300)


def seen(page, tip_id):
    return page.evaluate(
        "async id=>{const {STATE_KEY}=await import('./release.js');"
        'return (JSON.parse(localStorage.getItem(STATE_KEY)).guidance?.seen||{})[id]||null}',
        tip_id,
    )


# Lancement d'un exercice réel (depuis le Niveau 0, la première séance est la visite animée).
H = {}
exec(Path('tools/qa/beta-browser.py').read_text().split('with sync_playwright()')[0], H)


def open_exercise(browser, theme='light', tips=True):
    ctx = browser.new_context(service_workers='block', viewport={'width': 390, 'height': 844})
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    H['BASE'] = BASE + '?tips-preview'
    module = H['current_activity']('note-4-find')
    H['seed'](page, 'guitar6', module)
    page.evaluate(
        "async o=>{const {STATE_KEY}=await import('./release.js');"
        'const s=JSON.parse(localStorage.getItem(STATE_KEY));'
        'localStorage.setItem(STATE_KEY,JSON.stringify({...s,...o,sound:false}))}',
        {'theme': theme, 'tips': tips},
    )
    page.reload()
    page.locator('.chapter-options summary').click()
    page.locator(f'[data-pilot-action="start"][data-module="{module}"]').click()
    for _ in range(5):
        if not page.locator('[data-pilot-action="help-next"]').count():
            break
        page.locator('[data-pilot-action="help-next"]').click()
        page.wait_for_timeout(150)
    page.wait_for_selector('[data-pilot-action="game-settings"]')
    return ctx, page, errors


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])

    for theme in THEMES:
        # 1. États vides : un titre, une phrase, une action.
        ctx, page, errors = open_app(browser, theme)
        for action, label in [
            ('stats', 'progres'),
            ('achievements', 'succes'),
            ('arcade', 'arcade'),
        ]:
            nav(page, action)
            first = page.locator('.first-use').first
            first.wait_for()
            assert first.locator('h2').count() and first.locator('p').count(), (theme, label)
            assert first.is_visible(), (theme, label)
            page.screenshot(path=str(OUT / f'{theme}-vide-{label}.png'))

        # 2. Terme touchable au dos d'une carte de Succès : définition, focus, Échap rend le focus.
        nav(page, 'achievements')
        found = page.evaluate(
            """()=>{const card=[...document.querySelectorAll('.achievement-card')]
            .find(c=>c.querySelector('.achievement-back .term'));if(!card)return false;
            card.scrollIntoView({block:'center'});card.querySelector('.criteria-action').click();return true}"""
        )
        assert found, 'aucun terme touchable dans les critères des cartes'
        page.wait_for_timeout(900)
        term = page.locator('.achievement-card.is-flipped .term').first
        term_id = term.get_attribute('data-term')
        term.click()
        bubble = page.locator('.tip-bubble[role="dialog"]')
        bubble.wait_for()
        assert page.evaluate('document.activeElement.dataset.tip') == 'ok'
        page.screenshot(path=str(OUT / f'{theme}-terme.png'))
        page.keyboard.press('Escape')
        assert page.locator('.tip-bubble').count() == 0
        assert page.evaluate('document.activeElement.dataset.term') == term_id
        assert seen(page, 'term:' + term_id)['how'] == 'read'
        assert 'is-known' in term.get_attribute('class')
        assert not errors, errors
        ctx.close()

        # 3. Balise sur ⚙ dans l'exercice, ouverte au clavier, « Compris » s'en souvient.
        ctx, page, errors = open_exercise(browser, theme)
        dot = page.locator('.tip-hotspot:not([hidden])')
        dot.wait_for()
        settings = page.locator('[data-pilot-action="game-settings"]').bounding_box()
        d = dot.bounding_box()
        cx, cy = d['x'] + d['width'] / 2, d['y'] + d['height'] / 2
        # Sur le bord haut droit du bouton rond.
        assert (
            settings['x'] + settings['width'] / 2 < cx <= settings['x'] + settings['width'] + 2
        ), (d, settings)
        assert settings['y'] - 2 <= cy < settings['y'] + settings['height'] / 2, (d, settings)
        assert dot.get_attribute('aria-label').startswith('Nouveau : ')
        assert seen(page, 'tip:accidentals')['n'] == 1
        page.screenshot(path=str(OUT / f'{theme}-balise.png'))
        dot.focus()
        page.keyboard.press('Enter')
        page.locator('.tip-bubble[role="dialog"]').wait_for()
        page.screenshot(path=str(OUT / f'{theme}-balise-ouverte.png'))
        page.keyboard.press('Enter')  # « Compris » a le focus
        assert page.locator('.tip-layer').count() == 0
        assert seen(page, 'tip:accidentals')['how'] == 'read'
        assert not errors, errors
        ctx.close()

    # 4. Interrupteur « Astuces » : role=switch, aria-checked = activées, préférence gardée.
    ctx, page, errors = open_app(browser, url='?tips-preview')
    nav(page, 'settings')
    switch = page.locator('#setting-tips')
    assert switch.get_attribute('role') == 'switch' and 'switch' in switch.get_attribute('class')
    assert switch.get_attribute('aria-checked') == 'true', 'activées par défaut'
    page.locator('label[for="setting-tips"]').click()  # le libellé bascule aussi l'interrupteur
    page.wait_for_timeout(200)
    assert switch.get_attribute('aria-checked') == 'false'
    switch.focus()
    page.keyboard.press('Space')
    assert switch.get_attribute('aria-checked') == 'true'
    page.keyboard.press('Enter')
    assert switch.get_attribute('aria-checked') == 'false'
    assert page.evaluate('document.activeElement.id') == 'setting-tips'
    page.evaluate("document.querySelector('#setting-tips').scrollIntoView({block:'center'})")
    page.screenshot(path=str(OUT / 'reglages-astuces-coupees.png'))
    assert (
        page.evaluate(
            "async()=>{const {STATE_KEY}=await import('./release.js');"
            'return JSON.parse(localStorage.getItem(STATE_KEY)).tips}'
        )
        is False
    )
    ctx.close()
    ctx, page, errors = open_exercise(browser, tips=False)
    page.wait_for_timeout(800)
    assert page.locator('.tip-hotspot:not([hidden])').count() == 0, 'astuces coupées'
    assert not errors, errors
    ctx.close()

    # 5. Balise sur l'onglet Explorer, sur Parcours, après un premier exercice réussi.
    for size in [(390, 844), (1280, 800)]:
        ctx, page, errors = open_app(browser, size=size, passed=True)
        dot = page.locator('.tip-hotspot:not([hidden])')
        dot.wait_for()
        tab = page.locator('[data-guide="nav-explorer"]:visible').first.bounding_box()
        d = dot.bounding_box()
        cx, cy = d['x'] + d['width'] / 2, d['y'] + d['height'] / 2
        assert tab['x'] <= cx <= tab['x'] + tab['width'] + 2, (size, d, tab)
        assert tab['y'] - 2 <= cy <= tab['y'] + tab['height'], (size, d, tab)
        page.screenshot(path=str(OUT / f'balise-explorer-{size[0]}x{size[1]}.png'))
        page.locator('[data-guide="nav-explorer"]:visible').first.click()  # le geste fait
        page.wait_for_timeout(200)
        assert seen(page, 'tip:explorer')['how'] == 'acted'
        assert not errors, errors
        ctx.close()

    browser.close()

print(
    'Astuces contextuelles : états vides, terme, balise, interrupteur, Explorer, 4 apparences : OK'
)
