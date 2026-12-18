"""Recette de la visite de l'interface (product-tour.js).

Vérifie, après un premier réglage : invitation, 4 étapes ancrées et visibles sans recouvrement,
fin sur la séance, « Plus tard » limité à deux propositions, rien pour un joueur existant,
relance depuis Réglages › Aide, clavier seul, quatre formats et quatre apparences (captures au
format de l'écran dans ADH_QA_OUTPUT).
"""

from playwright.sync_api import sync_playwright
import os
from pathlib import Path

BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
OUT = Path(os.environ.get('ADH_QA_OUTPUT', '/tmp/adh-product-tour'))
OUT.mkdir(parents=True, exist_ok=True)
CHROMIUM = os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium')
SIZES = [(320, 568), (390, 844), (844, 390), (1280, 800)]
THEMES = ['light', 'dark', 'accessible', 'paper']
checks = []


def setup(page):
    page.goto(BASE)
    page.get_by_role('button', name='Suivant →', exact=True).click()
    page.get_by_role('button', name='Suivant →', exact=True).click()
    page.get_by_role('button', name='Commencer', exact=True).click()


def entry(page):
    return page.evaluate(
        "async()=>{const {STATE_KEY}=await import('./release.js');"
        "return (JSON.parse(localStorage.getItem(STATE_KEY)).guidance.seen||{})['tour:app']||null}"
    )


def geometry(page):
    """Spot rect, bubble rect, viewport; asserts the spot is on screen and not under the bubble."""
    return page.evaluate(
        """()=>{const r=e=>{const b=e.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom}};
        return {spot:r(document.querySelector('.tour-spot')),bubble:r(document.querySelector('.tour-bubble')),
        vw:document.documentElement.clientWidth,vh:innerHeight}}"""
    )


def check_step(page, label):
    page.wait_for_timeout(900)  # défilement doux et transformation (0,55 s)
    g = geometry(page)
    s, b = g['spot'], g['bubble']
    assert b['l'] >= 0 and b['t'] >= 0 and b['r'] <= g['vw'] + 1 and b['b'] <= g['vh'] + 1, (
        label,
        g,
    )
    # La cible (anneau compris) doit être visible au moins en partie.
    assert s['b'] > 0 and s['t'] < g['vh'] and s['r'] > 0 and s['l'] < g['vw'], (label, g)
    overlap_w = min(s['r'], b['r']) - max(s['l'], b['l'])
    overlap_h = min(s['b'], b['b']) - max(s['t'], b['t'])
    area = max(0, overlap_w) * max(0, overlap_h)
    target = (s['r'] - s['l']) * (s['b'] - s['t'])
    # Une cible plus haute que l'écran peut être partiellement recouverte, jamais plus d'un tiers.
    assert area <= target / 3, (label, 'bulle sur la cible', g)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])

    # 1. Parcours complet, au clavier seul, dans les quatre formats.
    for w, h in SIZES:
        page = browser.new_page(viewport={'width': w, 'height': h})
        setup(page)
        page.wait_for_selector('.tour-bubble[aria-label="Invitation à la visite"]')
        assert page.evaluate('document.querySelector("#app").inert'), 'page inerte'
        assert entry(page)['n'] == 1
        page.screenshot(path=str(OUT / f'tour-{w}x{h}-0-invitation.png'))
        assert page.evaluate('document.activeElement.dataset.tour') == 'visit'
        page.keyboard.press('Enter')
        for i in range(1, 5):
            page.wait_for_selector(f'.tour-bubble[aria-label="Visite, étape {i} sur 4"]')
            check_step(page, f'{w}x{h} étape {i}')
            page.screenshot(path=str(OUT / f'tour-{w}x{h}-{i}.png'))
            # Tab reste dans la bulle.
            for _ in range(3):
                page.keyboard.press('Tab')
                assert page.evaluate("!!document.activeElement.closest('.tour-bubble')")
            page.locator('.tour-bubble .button.primary').focus()
            if i < 4:
                page.keyboard.press('Enter')
        assert (
            page.locator('.tour-bubble .button.primary')
            .inner_text()
            .replace('\u00a0', ' ')
            .replace('\u202f', ' ')
            == 'Lancer ma séance'
        )
        page.keyboard.press('Enter')
        page.wait_for_selector('.tour-layer', state='detached')
        page.wait_for_function("document.querySelector('#app').dataset.view!=='home'")
        assert not page.evaluate('document.querySelector("#app").inert')
        assert entry(page)['how'] == 'done'
        page.reload()
        page.wait_for_timeout(600)
        assert not page.locator('.tour-layer').count(), 'la visite ne revient pas'
        checks.append(f'{w}x{h} : invitation, 4 étapes visibles, fin sur la séance')
        page.close()

    # 2. Quatre apparences, étape 1 et étape 3 (barre de navigation) au format téléphone.
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    setup(page)
    page.locator('[data-tour=visit]').click()
    page.wait_for_timeout(1500)  # captures après l'entrée animée
    for theme in THEMES:
        page.evaluate(f"document.documentElement.dataset.theme='{theme}'")
        page.wait_for_timeout(100)
        page.screenshot(path=str(OUT / f'tour-theme-{theme}-1.png'))
    page.locator('[data-tour=next]').click()
    page.locator('[data-tour=next]').click()
    page.wait_for_timeout(1500)
    for theme in THEMES:
        page.evaluate(f"document.documentElement.dataset.theme='{theme}'")
        page.wait_for_timeout(100)
        page.screenshot(path=str(OUT / f'tour-theme-{theme}-3.png'))
    # Échap quitte ; quitter compte comme vue.
    page.keyboard.press('Escape')
    page.wait_for_selector('.tour-layer', state='detached')
    assert entry(page)['how'] == 'closed'
    checks.append('4 apparences capturées ; Échap quitte et compte comme vue')
    page.close()

    # 3. « Plus tard » : reproposée une seule fois, à un lancement suivant.
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    setup(page)
    page.locator('[data-tour=later]').click()
    page.locator('[data-action=stats]:visible').click()
    page.locator('[data-action=home]:visible').click()
    page.wait_for_timeout(400)
    assert not page.locator('.tour-layer').count(), 'pas deux fois dans le même lancement'
    page.reload()
    page.wait_for_selector('.tour-bubble[aria-label="Invitation à la visite"]')
    page.keyboard.press('Escape')  # Échap sur l'invitation = Plus tard
    page.reload()
    page.wait_for_timeout(600)
    assert not page.locator('.tour-layer').count(), 'deux refus : plus jamais'
    e = entry(page)
    assert e['how'] == 'later' and e['n'] == 2, e
    checks.append('Plus tard : une seconde proposition au lancement suivant, puis plus rien')

    # 4. Relance depuis Réglages › Aide, directement sur l'étape 1.
    page.locator('[data-action=settings]:visible').click()
    page.locator('[data-sheet=review]').click()
    page.locator('[data-action=review-guidance]').click()
    page.wait_for_selector('.tour-bubble[aria-label="Visite, étape 1 sur 4"]')
    page.locator('[data-tour=skip]').click()
    assert entry(page)['r'] == 1
    checks.append('Réglages › Aide : « Revoir les explications » relance la visite')

    # 5. Élément visé absent : étape sautée.
    page.locator('[data-action=settings]:visible').click()
    page.locator('[data-sheet=review]').click()
    page.locator('[data-action=review-guidance]').click()
    page.wait_for_selector('.tour-bubble[aria-label="Visite, étape 1 sur 4"]')
    page.evaluate(
        "document.querySelectorAll('[data-guide=nav-stats],[data-guide=nav-achievements]')"
        ".forEach(e=>e.removeAttribute('data-guide'))"
    )
    page.locator('[data-tour=next]').click()
    page.wait_for_selector('.tour-bubble[aria-label="Visite, étape 2 sur 4"]')
    page.locator('[data-tour=next]').click()
    page.wait_for_selector('.tour-bubble[aria-label="Visite, étape 3 sur 3"]')
    assert (
        page.locator('#tour-title').inner_text().replace('\u00a0', ' ').replace('\u202f', ' ')
        == 'Prêt à jouer ?'
    )
    page.keyboard.press('Escape')
    checks.append('ancre absente : étape sautée sans erreur')
    page.close()

    # 6. Joueur existant (profil déjà enregistré, sans entrée) : rien.
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.goto(BASE)
    page.evaluate(
        "async()=>{const {makeProfile}=await import('./core.js'),{STATE_KEY}=await import('./release.js');"
        'const raw=JSON.parse(localStorage.getItem(STATE_KEY));delete raw.guidance;'
        "localStorage.setItem(STATE_KEY,JSON.stringify({...raw,profile:makeProfile('guitar6','E2 A2 D3 G3 B3 E4'),beginnerGuide:true}))}"
    )
    page.reload()
    page.wait_for_selector('[data-guide=paths]')
    page.wait_for_timeout(600)
    assert not page.locator('.tour-layer').count(), 'rien pour les joueurs existants'
    checks.append('joueur existant : aucune invitation')
    page.close()
    browser.close()

print('\n'.join('OK ' + c for c in checks))
