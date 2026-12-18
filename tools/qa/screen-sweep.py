# Critère V1-13 (csm-clem/dft-roadmap#13) : balayage des écrans principaux, dans les 4 apparences et
# 3 formats (320×568, 390×844, 844×390), avec « animations réduites » demandé par le système.
# - aucune commande sous 44×44 px (zone de toucher ::before comprise ; exception : boutons des cartes
#   à collectionner à 40 px, cases du manche, doublées par « Répondre avec des boutons », et cases de
#   cette grille à 40 px sur petit téléphone, 38 px en 568×320, vérifiées par position-grid.py) ;
# - aucun défilement horizontal ;
# - aucune animation de plus de 200 ms ni en boucle ;
# - en 390×844 : Tab atteint les commandes avec un anneau visible et fait le tour sans piège ;
#   Échap ferme la pause et les fenêtres.
# Garde aussi deux corrections du 16 déc. 2026 : manche de « Retrouver » lisible en paysage court,
# alerte de sauvegarde qui ne cache plus les commandes du jeu.
from pilot_support import *

MEASURE = """()=>{
const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[inert],[hidden],[aria-hidden=true]')};
const sel='button,a[href],[role=button],[role=tab],[role=switch],[role=radio],[role=checkbox],input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])';
const small=[];
for(const e of document.querySelectorAll(sel)){if(!vis(e)||e.matches('#main-content,main,dialog,[role=region]')||e.closest('svg'))continue;
 if(e.closest('.card-action,.achievement-actions')||e.classList.contains('card-action'))continue;
 if(e.tagName==='A'&&getComputedStyle(e).display==='inline')continue;
 const r=e.getBoundingClientRect();let w=r.width,h=r.height;
 const lab=e.closest('label')||(e.id&&document.querySelector(`label[for="${e.id}"]`));if(lab){const l=lab.getBoundingClientRect();w=Math.max(w,l.width);h=Math.max(h,l.height)}
 const b=getComputedStyle(e,'::before');if(b.content!=='none'&&b.position==='absolute'){const n=v=>Math.max(0,-parseFloat(v)||0);h+=n(b.top)+n(b.bottom);w+=n(b.left)+n(b.right)}
 const min=e.closest('.position-grid')?37.5:43.5;
 if(h<min||w<min)small.push(`${(e.getAttribute('aria-label')||e.textContent).trim().replace(/\\s+/g,' ').slice(0,40)} ${Math.round(w)}×${Math.round(h)}`)}
return {small,over:Math.max(document.scrollingElement.scrollWidth,document.body.scrollWidth)-innerWidth}}"""
ANIM = """()=>document.getAnimations().filter(a=>a.playState==='running').map(a=>{const t=a.effect.getComputedTiming();return `${a.animationName||a.transitionProperty||'js'} ${t.duration} ${t.iterations}`}).filter((a,i,all)=>/Infinity$/.test(a)||+a.split(' ')[1]>200)"""
FOCUS = """()=>{const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e);
 let ring=(s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0)||s.boxShadow!=='none';
 const h=e.querySelector&&e.querySelector('.keyboard-hint');if(h&&getComputedStyle(h).display!=='none')ring=true;
 return {t:(e.getAttribute('aria-label')||e.textContent||e.tagName).trim().replace(/\\s+/g,' ').slice(0,40),ring}}"""
THEMES = ['light', 'dark', 'accessible', 'paper']
SIZES = [(320, 568), (390, 844), (844, 390)]


def nav(page, name):
    page.locator(f'[data-action="{name}"]:visible').first.click()
    page.wait_for_timeout(300)


def review(page):
    page.get_by_text('Revoir ces notes').click()
    page.wait_for_timeout(300)
    dismiss_help(page)


def positions(page):
    review(page)
    page.locator('[data-pilot-action="toggle-positions"]').click()
    page.wait_for_timeout(200)


def pause(page):
    review(page)
    page.keyboard.press('Escape')
    page.wait_for_timeout(250)


def theme_sheet(page):
    nav(page, 'settings')
    page.locator('[data-sheet=theme]').click()
    page.wait_for_timeout(250)


def result(page):
    page.get_by_text('Revoir ces notes').click()
    page.wait_for_timeout(300)
    enable_fast_clock(page)
    complete(page)
    page.clock.resume()
    page.wait_for_timeout(300)


SCREENS = [
    ('accueil', lambda p: None, False),
    ('arcade', lambda p: nav(p, 'arcade'), False),
    ('explorer', lambda p: nav(p, 'explorer'), False),
    ('progres', lambda p: nav(p, 'stats'), False),
    ('succes', lambda p: nav(p, 'achievements'), False),
    ('reglages', lambda p: nav(p, 'settings'), False),
    ('question', review, False),
    ('boutons', positions, False),
    ('resultat', result, False),
    ('pause', pause, True),
    ('fenetre', theme_sheet, True),
]
failures = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for w, h in SIZES:
        ctx = b.new_context(
            viewport={'width': w, 'height': h}, reduced_motion='reduce', service_workers='block'
        )
        for name, go, esc in SCREENS:
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            seed(page, 'guitar6', 'note-5')
            page.wait_for_timeout(300)
            go(page)
            page.wait_for_timeout(400)
            where = f'{name} {w}×{h}'
            anim = page.evaluate(ANIM)
            if anim:
                failures.append(f'{where} : animations {anim}')
            for t in THEMES:
                page.evaluate('t=>document.documentElement.dataset.theme=t', t)
                page.wait_for_timeout(50)
                m = page.evaluate(MEASURE)
                if m['small']:
                    failures.append(f'{where} {t} : cibles {m["small"][:4]}')
                if m['over'] > 0:
                    failures.append(f'{where} {t} : défilement horizontal de {m["over"]} px')
            page.evaluate("document.documentElement.dataset.theme='light'")
            if name == 'question' and w > h:
                cell = page.evaluate(
                    "()=>Math.min(...[...document.querySelectorAll('#pilot-neck [role=button]')].map(e=>e.getBoundingClientRect().height))"
                )
                if cell < 18:
                    failures.append(f'{where} : cases du manche de {cell:.0f} px de haut')
            if (w, h) == (390, 844):
                if esc:
                    page.keyboard.press('Escape')
                    page.wait_for_timeout(250)
                    if page.evaluate("()=>!!document.querySelector('dialog[open],.pause-card')"):
                        failures.append(f'{where} : Échap ne ferme pas')
                else:
                    page.evaluate('document.activeElement?.blur()')
                    seen = []
                    for i in range(90):
                        page.keyboard.press('Tab')
                        f = page.evaluate(FOCUS)
                        if not f:
                            continue
                        if not f['ring']:
                            failures.append(f'{where} : focus sans anneau sur « {f["t"]} »')
                        if seen and f['t'] == seen[0] and i > 3:
                            break
                        seen.append(f['t'])
                    if len(seen) < 2:
                        failures.append(f'{where} : Tab n’atteint rien')
            if errors:
                failures.append(f'{where} : erreurs {errors}')
            page.close()
        ctx.close()
    # Alerte de sauvegarde en jeu : elle ne recouvre plus les commandes de l'en-tête.
    page = b.new_page(viewport={'width': 390, 'height': 844})
    seed(page, 'guitar6', 'note-5')
    page.evaluate(
        "()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(/pilot/.test(k))throw new DOMException('quota','QuotaExceededError');return o.call(this,k,v)}}"
    )
    page.get_by_text('Revoir ces notes').click()
    page.wait_for_timeout(400)
    dismiss_help(page)
    page.wait_for_timeout(300)
    notice = page.locator('.pilot-game > .notice').bounding_box()
    assert notice, 'alerte de sauvegarde absente'
    for action in ['pause', 'mute', 'exit']:
        box = page.locator(f'.shared-game-hud [data-pilot-action={action}]').first.bounding_box()
        if box and not (
            notice['y'] >= box['y'] + box['height'] or notice['y'] + notice['height'] <= box['y']
        ):
            failures.append(f'alerte de sauvegarde sur le bouton {action}')
    # Signalement hors ligne : message en français, jamais l'erreur brute du navigateur.
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    page = ctx.new_page()
    seed(page, 'guitar6', 'note-5')
    nav(page, 'settings')
    page.locator('[data-action=report-bug]').first.click()
    page.wait_for_selector('dialog[open]')
    page.locator('dialog[open] textarea').first.fill('La roue ne répond plus après la pause.')
    ctx.set_offline(True)
    page.locator('dialog[open] button[type=submit]').first.click()
    page.wait_for_timeout(800)
    text = page.locator('dialog[open]').inner_text()
    ctx.set_offline(False)
    if 'Connexion indisponible' not in text or 'Failed' in text:
        failures.append('signalement hors ligne : message du navigateur affiché')
    b.close()
assert not failures, '\n'.join(failures)
print(
    f'{len(SCREENS)} écrans × 4 apparences × 3 formats : cibles de 44 px, 0 défilement horizontal, 0 animation longue ; Tab et Échap en 390×844.'
)
