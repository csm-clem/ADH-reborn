"""Instruments dessinés (basse 4, guitare 6, basses 5 et 6, guitares 7 et 8) : visite animée du cours « Votre instrument »,
questions animées, mouvement réduit. ANATOMY_INSTRUMENTS=bass4,guitar6 (par défaut : tous).

Visite complète (pause, ×2, mauvaises réponses) sur l'instrument de référence seulement
(ANATOMY_REFERENCE, par défaut bass4 ; « all » pour tous, après une modification du moteur).
Les autres instruments passent des contrôles courts : 4 formats, fin de visite via « Passer »,
ajustement à l'écran, questions répondues juste (toutes en 390×844 et 667×375, la première ailleurs). Le moteur est commun : ce qui change d'un
instrument à l'autre, ce sont le dessin, les cadrages et les questions."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

h = {}
exec(Path('tools/qa/beta-browser.py').read_text().split('with sync_playwright()')[0], h)
OUT = Path(os.environ.get('ADH_QA_OUTPUT', '/tmp/dft-beta-qa')) / 'anatomy'
OUT.mkdir(parents=True, exist_ok=True)
FULL = os.environ.get('ANATOMY_FULL') == '1'
INSTRUMENTS = {
    'bass4': 'basse',
    'guitar6': 'guitare',
    'bass5': 'basse',
    'bass6': 'basse',
    'guitar7': 'guitare',
    'guitar8': 'guitare',
}
RUN = os.environ.get('ANATOMY_INSTRUMENTS', ','.join(INSTRUMENTS)).split(',')
REFERENCE = os.environ.get('ANATOMY_REFERENCE', 'bass4')
errors = []
checks = []


def open_gd01(q, inst):
    h['seed'](q, inst)
    q.locator('[data-pilot-action=beta-branch][data-id=guided]').click()
    q.locator('[data-pilot-action=beta-route][data-id=beginner]').click()
    q.locator('[data-pilot-action=beta-chapter][data-id=gd-01]').click()
    q.wait_for_selector('.anatomy-art use', state='attached', timeout=8000)


def course(q):
    return q.evaluate(
        """async()=>{const d=Object.values(JSON.parse(localStorage.getItem('fretboard-trainer:pilot:stable')).profiles)[0],{betaCatalog}=await import('./beta-catalog.js'),{betaCourses,coursePage}=await import('./beta-courses.js'),c=betaCourses(d.profile,betaCatalog(d.profile)).get('gd-01'),r=d.courses?.['gd-01']||{index:0,visited:[],correct:[]};return {page:coursePage(c,r),record:r,count:c.pages.length};}"""
    )


def fits(q):
    return q.evaluate(
        """()=>{const v=[innerWidth,innerHeight],out=[];for(const s of ['.anatomy-svg','.anatomy-caption','.course-navigation .button:not([hidden])','.course-choices'])for(const e of document.querySelectorAll(s)){const b=e.getBoundingClientRect();if(b.width&&(b.left<-1||b.right>v[0]+1||b.bottom>v[1]+1))out.push(s)}const c=document.querySelector('.course-content');if(c.scrollHeight>c.clientHeight+1)out.push('défilement '+c.scrollHeight+'>'+c.clientHeight);return out}"""
    )


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    for inst, w, ht in [
        (i, w, ht) for i in RUN for w, ht in [(390, 844), (844, 390), (667, 375), (1280, 800)]
    ]:
        tag = f'{inst}-{w}x{ht}'
        full = REFERENCE in ('all', inst)
        # Hors référence, toutes les questions en portrait et petit paysage ; la première seulement ailleurs.
        every_question = full or (w, ht) in ((390, 844), (667, 375))
        ctx = b.new_context(viewport={'width': w, 'height': ht})
        q = ctx.new_page()
        q.on('pageerror', lambda e: errors.append(str(e)))
        # latest.json n'existe qu'une fois publié : son 404 en local n'est pas une erreur de la scène.
        q.on(
            'console',
            lambda m: (
                errors.append(m.text)
                if m.type == 'error' and 'Failed to load resource' not in m.text
                else None
            ),
        )
        q.on(
            'response',
            lambda r: (
                errors.append(f'{r.status} {r.url}')
                if r.status >= 400 and not r.url.endswith('/latest.json')
                else None
            ),
        )
        open_gd01(q, inst)
        assert course(q)['page']['id'] == 'anatomy-tour'
        nxt = q.locator('[data-course-action=next]')
        assert nxt.count() == 0, 'Suivant apparaît seulement à la fin de la visite'
        assert q.locator('[data-anatomy-nav=skip]').is_visible(), '« Passer » à la place de Suivant'
        if FULL and w == 1280:
            for t in range(0, 96):
                q.screenshot(path=str(OUT / f'{inst}-tour-{t:02d}.png'))
                q.wait_for_timeout(1000)
        elif full:
            q.wait_for_timeout(5200)
            q.screenshot(path=str(OUT / f'{tag}-tour-turned.png'))
            # Pause : l'horloge s'arrête, la légende ne change plus.
            q.locator('[data-anatomy-action=pause]').click()
            cap = q.locator('.anatomy-caption').text_content()
            q.wait_for_timeout(3500)
            assert q.locator('.anatomy-caption').text_content() == cap
            q.locator('[data-anatomy-action=pause]').click()
            # ×2 : bascule ronde à côté de la pause.
            q.locator('[data-anatomy-speed]').click()
            assert q.locator('[data-anatomy-speed]').get_attribute('aria-pressed') == 'true'
            # Barre « stories » : un segment par étape, en haut de l'image.
            segs = q.locator('.anatomy-segment').count()
            assert segs >= 10, segs
            bar_top = q.evaluate(
                """()=>document.querySelector('.anatomy-progress').getBoundingClientRect().top-document.querySelector('.anatomy-stage').getBoundingClientRect().top"""
            )
            assert 0 <= bar_top <= 12, bar_top
            full_segs = """()=>[...document.querySelectorAll('.anatomy-segment i')].filter(i=>i.style.clipPath==='inset(0px 0% 0px 0px)'||i.style.clipPath==='inset(0 0% 0 0)').length"""
            stage = q.locator('.anatomy-stage').bounding_box()
            mid_y = stage['y'] + stage['height'] / 2
            left_x = stage['x'] + stage['width'] * 0.1
            right_x = stage['x'] + stage['width'] * 0.9
            center_x = stage['x'] + stage['width'] / 2
            label = lambda: q.locator('[data-anatomy-action=pause]').get_attribute('aria-label')
            # Toucher bref sur un bord (décision du 18 déc. 2026) : bord droit = étape suivante
            # (segment précédent plein), bord gauche = étape précédente.
            before = q.evaluate(full_segs)
            q.mouse.click(right_x, mid_y)
            q.wait_for_timeout(300)
            assert q.evaluate(full_segs) == before + 1, (before, q.evaluate(full_segs))
            q.mouse.click(left_x, mid_y)
            q.wait_for_timeout(300)
            assert q.evaluate(full_segs) == before, (before, q.evaluate(full_segs))
            # Bouton ×2 allumé : tenir un bord ne fait rien (ni ×2, ni étape).
            q.mouse.move(right_x, mid_y)
            q.mouse.down()
            q.wait_for_timeout(600)
            assert 'is-boosted' not in q.locator('.anatomy').get_attribute('class')
            q.mouse.up()
            q.wait_for_timeout(200)
            assert q.evaluate(full_segs) == before, ('bord tenu, ×2 allumé', before)
            # ×2 éteint : bord tenu = ×2 tant qu'on tient, sans pause ni changement d'étape.
            q.locator('[data-anatomy-speed]').click()
            q.mouse.click(left_x, mid_y)
            q.wait_for_timeout(200)
            before = q.evaluate(full_segs)
            q.mouse.move(right_x, mid_y)
            q.mouse.down()
            q.wait_for_timeout(500)
            assert 'is-boosted' in q.locator('.anatomy').get_attribute('class')
            assert q.locator('.anatomy-boost').is_visible()
            assert label() == 'Mettre en pause', label()
            q.mouse.up()
            q.wait_for_timeout(200)
            assert 'is-boosted' not in q.locator('.anatomy').get_attribute('class')
            assert q.evaluate(full_segs) == before, ('bord tenu', before, q.evaluate(full_segs))
            # Centre : toucher = pause (disque Lecture visible), toucher encore = reprise.
            q.mouse.click(center_x, mid_y)
            q.wait_for_timeout(300)
            assert label() == 'Reprendre', label()
            assert q.locator('.anatomy-paused').evaluate('e=>getComputedStyle(e).opacity') == '1'
            q.mouse.click(center_x, mid_y)
            q.wait_for_timeout(200)
            assert label() == 'Mettre en pause', label()
            assert q.evaluate(full_segs) == before, ('centre', before, q.evaluate(full_segs))
            q.locator('[data-anatomy-nav=skip]').click()
        else:
            q.locator('[data-anatomy-nav=skip]').click()
        nxt.wait_for(state='visible', timeout=60000)
        assert q.locator('[data-anatomy-nav=replay]').is_visible(), (
            '« Revoir » à la place de Précédent'
        )
        q.wait_for_timeout(600)
        assert f'Voilà votre {INSTRUMENTS[inst]}' in q.locator('.anatomy-caption').text_content()
        assert q.locator('.anatomy-paused, .anatomy-boost').count() == 2, 'signaux de la visite'
        # Performance : vue d'ensemble peinte par l'image pré-calculée (canvas), pas par les tracés.
        assert (
            q.evaluate('getComputedStyle(document.querySelector(".anatomy-raster")).visibility')
            == 'visible'
        )
        assert (
            q.evaluate('getComputedStyle(document.querySelector(".anatomy-vector")).display')
            == 'none'
        )
        assert q.evaluate(
            """()=>{const c=document.querySelector('.anatomy-raster');return c.width>=c.clientWidth&&c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]>0}"""
        ), 'image de l’instrument peinte'
        assert not fits(q), fits(q)
        q.screenshot(path=str(OUT / f'{tag}-tour-end.png'))
        # Questions : une mauvaise réponse change d'exemple, la bonne valide.
        nxt.click()
        while True:
            q.wait_for_timeout(1500)
            state = course(q)
            page = state['page']
            if page.get('visual') != 'anatomy':
                break
            # Au pixel près : les tailles de texte en rem donnent des hauteurs fractionnaires (écart < 1 px invisible).
            stage_top = lambda: q.locator('.anatomy-stage').evaluate(
                'e => e.getBoundingClientRect().top'
            )
            top0 = stage_top()
            if full and page['id'] in ('anatomy-part', 'anatomy-cell-number'):
                wrong = next(
                    c['value']
                    for c in page['quiz']['choices']
                    if c['value'] != page['quiz']['answer']
                )
                q.locator(f'[data-course-action=answer][data-value="{wrong}"]').click()
                q.wait_for_timeout(300)
                # Le choix faux reste rouge 1 s, puis un nouvel exemple arrive.
                assert q.locator('.course-choices .is-answer-wrong').count() == 1
                q.screenshot(path=str(OUT / f'{tag}-{page["id"]}-wrong.png'))
                q.wait_for_timeout(2600)
                assert q.locator('.course-choices .is-answer-wrong').count() == 0
                page = course(q)['page']
                assert page['variant'] == 1
                assert abs(stage_top() - top0) < 1, (
                    'une mauvaise réponse ne déplace pas l’animation'
                )
            q.screenshot(path=str(OUT / f'{tag}-{page["id"]}.png'))
            assert not fits(q), (page['id'], fits(q))
            assert q.locator('.anatomy-hl').count() >= 1, page['id']
            assert q.locator('.hl-ripple').count() == 0, 'pas d’onde dans les questions'
            assert q.locator('.anatomy-progress, .anatomy-paused, .anatomy-boost').count() == 0, (
                'ni barre ni gestes sur l’image en question'
            )
            q.locator(f'[data-course-action=answer][data-value="{page["quiz"]["answer"]}"]').click()
            q.wait_for_timeout(300)
            assert q.locator('.anatomy-hl').count() >= 1, 'la surbrillance survit à la réponse'
            assert q.locator('.course-choices .is-answer-correct').count() == 1
            assert q.locator('.anatomy-recall strong').text_content(), 'rappel de la description'
            assert stage_top() == top0, (
                'une bonne réponse ne déplace pas l’animation',
                inst,
                w,
                page['id'],
                top0,
                stage_top(),
            )
            if page['id'] == 'anatomy-part':
                q.screenshot(path=str(OUT / f'{tag}-{page["id"]}-right.png'))
            # Dernière question : la visite est désormais tout le cours (pages « à vide » retirées).
            if not every_question or state['record']['index'] >= state['count'] - 1:
                break
            q.locator('[data-course-action=next]').click()
        checks.append(
            {'instrument': inst, 'viewport': [w, ht], 'full': full, 'reached': page['id']}
        )
        ctx.close()
    # Mouvement réduit : la visite défile sans mouvement de caméra, le bouton Suivant arrive à la fin.
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    q = ctx.new_page()
    q.on('pageerror', lambda e: errors.append(str(e)))
    open_gd01(q, RUN[0])
    q.wait_for_timeout(600)
    tr = q.locator('.anatomy-fx .anatomy-camera').get_attribute('transform')
    q.screenshot(path=str(OUT / 'reduced-start.png'))
    q.locator('[data-anatomy-nav=skip]').click()
    q.locator('[data-course-action=next]').wait_for(state='visible', timeout=5000)
    checks.append({'reducedMotion': True, 'firstFrame': tr})
    ctx.close()
    b.close()
(OUT / 'validation.json').write_text(
    json.dumps({'checks': checks, 'errors': errors}, ensure_ascii=False, indent=2)
)
assert not errors, errors
print(json.dumps(checks, ensure_ascii=False))
