# Critère V1-13 (csm-clem/dft-roadmap#13) : cibles tactiles de 44 px et étoiles du résultat
# contrastées (3:1 au moins), dans les 4 apparences, sur un écran de téléphone.
from pilot_support import *

SIZE = """(sel)=>[...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width&&r.height&&s.visibility!=='hidden'&&!e.closest('[inert],[hidden]')}).map(e=>{const r=e.getBoundingClientRect();return {text:(e.getAttribute('aria-label')||e.textContent).trim().slice(0,40),w:Math.round(r.width),h:Math.round(r.height)}})"""
CONTRAST = """()=>{const lum=c=>{const [r,g,b]=c.match(/[\\d.]+/g).slice(0,3).map(v=>v/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*r+0.7152*g+0.0722*b};
const bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\\)$|transparent/.test(c))return c}return 'rgb(255,255,255)'};
return [...document.querySelectorAll('.stars.result-help > span')].map(s=>{const a=lum(getComputedStyle(s).color),b=lum(bg(s));return {earned:s.classList.contains('earned'),glyph:s.textContent,ratio:(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)}})}"""
THEMES = ['light', 'dark', 'accessible', 'paper']


def small(page, sel):
    return [t for t in page.evaluate(SIZE, sel) if t['h'] < 44]


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    page = b.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    seed(page, 'guitar6', 'note-5')
    page.get_by_text('Revoir ces notes').click()
    page.wait_for_timeout(300)
    enable_fast_clock(page)
    complete(page)
    assert not small(page, '.stars.result-help, button.result-record'), small(
        page, '.stars.result-help, button.result-record'
    )
    for theme in THEMES:
        page.evaluate('t=>document.documentElement.dataset.theme=t', theme)
        stars = page.evaluate(CONTRAST)
        assert len(stars) == 5, stars
        assert all(s['ratio'] >= 3 for s in stars), (theme, stars)
        # La forme distingue les étoiles sans la couleur (mode Papier) : pleine gagnée, contour manquante.
        assert all(s['glyph'] == ('★' if s['earned'] else '☆') for s in stars), (theme, stars)
    page.clock.resume()
    page.goto(BASE)
    page.wait_for_timeout(300)
    page.get_by_role('button', name='Réglages').first.click()
    page.wait_for_timeout(300)
    assert page.locator('.srow-link', has_text='Utiliser le clavier').count() == 1
    assert not small(page, '.srow-link,.srow-info'), small(page, '.srow-link,.srow-info')
    assert not errors, errors
    b.close()
print(
    'Cibles de 44 px (étoiles, record, lignes des Réglages) et étoiles à 3:1 dans les 4 apparences.'
)
