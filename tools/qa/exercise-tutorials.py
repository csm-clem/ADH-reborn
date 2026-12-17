"""V1-09 : tutoriels « Retrouvez ! » et « Jouez la suite ! » sur le vrai écran d'exercice.

Retrouvez : le tutoriel s'ouvre au premier lancement, « Passer » le marque vu pour toute l'appli
(guidance.seen['tutorial:find']) et ne revient pas au lancement suivant. Mélodie : la
démonstration joue une suite d'exemple sur les cordes à vide puis s'arrête sur « C'est parti » ;
le manche reste grand en paysage court (manche à gauche, suite à droite) et rien ne déborde."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

exec(Path('tools/qa/play_support.py').read_text())
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work/exercise-tutorials'))
OUT.mkdir(parents=True, exist_ok=True)
errors = []
report = []
GUIDANCE = """()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>{try{return JSON.parse(localStorage.getItem(k))?.guidance}catch{return false}}))).guidance.seen"""
LAYOUT = """()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,b:b.bottom,r:b.right}};return {vw:innerWidth,vh:innerHeight,doc:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],neck:r('#pilot-neck svg'),answer:r('.answer-workspace'),motif:r('.pilot-motif'),play:r('[data-pilot-action=replay]')}}"""


def start(page, activity, keep=None):
    """Lance l'exercice par la carte du chapitre, sans fermer le tutoriel. `keep` : aides déjà vues."""
    seed(page, 'guitar6', activity)
    if keep:
        page.evaluate(
            """seen=>{const k=Object.keys(localStorage).find(k=>{try{return JSON.parse(localStorage.getItem(k))?.guidance}catch{return false}}),s=JSON.parse(localStorage.getItem(k));s.guidance.seen={...s.guidance.seen,...seen};localStorage.setItem(k,JSON.stringify(s))}""",
            keep,
        )
    # Le jeu de départ marque toutes les présentations vues : on rend celles de ce test.
    page.evaluate(
        """()=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];d.seenInstructions=d.seenInstructions.filter(x=>!['find','find-evaluation','motif'].includes(x)&&!x.startsWith('melody-'));localStorage.setItem(k,JSON.stringify(s))}"""
    )
    page.reload()
    page.wait_for_timeout(150)
    page.locator('.chapter-options summary').click()
    page.locator(f'[data-pilot-action="start"][data-module="{activity}"]').click()
    page.wait_for_timeout(300)


def answer_find(page):
    """Répond juste à toutes les questions « Retrouvez » jusqu'à l'écran de mélodie."""
    for _ in range(40):
        s = snap(page)['session']
        if not s or s['stage'] != 'practice':
            return s
        if page.locator('.pilot-count').count():
            page.wait_for_selector('.pilot-count', state='detached')
        q = s['queue'][s['index']]
        tap(page, q['target']['string'], q['target']['fret'])
        page.wait_for_timeout(60)
    raise AssertionError('séance Retrouvez sans fin')


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for size in [(390, 844), (844, 390), (568, 320)]:
        c = b.new_context(
            service_workers='block',
            viewport={'width': size[0], 'height': size[1]},
            is_mobile=True,
            has_touch=True,
        )
        page = c.new_page()
        page.set_default_timeout(10000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        name = f'{size[0]}x{size[1]}'

        # Retrouvez : tutoriel au premier lancement, Passer = vu pour toute l'appli.
        start(page, 'opens-find')
        page.wait_for_selector('.exercise-tutorial.kind-find', state='attached')
        page.wait_for_timeout(500)
        text = page.locator('.exercise-tutorial').text_content()
        assert 'Retrouvez' in text, (name, text)
        page.screenshot(path=str(OUT / f'find-{name}.png'))
        page.locator('[data-pilot-action=tutorial-skip]').locator('visible=true').first.click()
        page.wait_for_selector('.exercise-tutorial', state='detached')
        seen = page.evaluate(GUIDANCE)
        assert seen.get('tutorial:find', {}).get('how') == 'closed', (name, seen)

        # La séance se joue, puis la mélodie montre sa démonstration.
        s = answer_find(page)
        assert s and s['stage'] == 'motif', (name, s and s['stage'])
        page.wait_for_selector('.exercise-tutorial.kind-motif', state='attached')
        page.wait_for_selector('.exercise-tutorial.step-miss', state='attached', timeout=15000)
        page.wait_for_selector('.exercise-tutorial.is-go', state='attached', timeout=15000)
        page.screenshot(path=str(OUT / f'motif-go-{name}.png'))
        page.locator('[data-pilot-action=tutorial-go]').locator('visible=true').first.click()
        page.wait_for_selector('.exercise-tutorial', state='detached')
        assert 'tutorial:motif' in page.evaluate(GUIDANCE), name

        # Mise en page de la mélodie : grand manche, rien hors de l'écran.
        page.wait_for_timeout(400)
        lay = page.evaluate(LAYOUT)
        page.screenshot(path=str(OUT / f'motif-{name}.png'))
        report.append({'size': name, **lay})
        assert lay['doc'][0] <= lay['vw'] + 1, (name, lay)
        assert lay['neck']['h'] >= 120, (name, 'manche trop petit', lay['neck'])
        for part in ('motif', 'play'):
            box = lay[part]
            assert box and box['b'] <= lay['vh'] + 1 and box['r'] <= lay['vw'] + 1, (
                name,
                part,
                box,
            )
        if size[0] > size[1]:
            assert lay['answer']['x'] >= lay['neck']['r'] - 1, (name, 'suite à droite du manche')

        # Lancement suivant : le tutoriel Retrouvez ne revient pas.
        start(page, 'opens-find', page.evaluate(GUIDANCE))
        page.wait_for_timeout(600)
        assert not page.locator('.exercise-tutorial.kind-find').count(), name
        c.close()
    b.close()

(OUT / 'exercise-tutorials.json').write_text(json.dumps(report, indent=2))
assert not errors, errors
print('exercise-tutorials ok', len(report), 'formats')
