"""V1-11 : aucun écran sans issue. Chaque type d'écran a une commande visible et atteignable vers
un autre écran, et un retour (bouton, Échap ou geste retour du système). Guitare 6 et basse 4,
portrait 390×844 et paysage 844×390. Les écrans sont atteints par les vraies commandes."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

h = {}
exec(
    Path('tools/qa/beta-browser.py')
    .read_text()
    .split('with sync_playwright()')[0]
    .replace('betaCatalog(profile)', 'betaCatalog(profile,{full:true})'),
    h,
)
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work/no-dead-end'))
OUT.mkdir(parents=True, exist_ok=True)
CHROMIUM = os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium')
errors = []
report = []
failures = []
# Signature d'écran : vue, titre, calque de pause, fenêtre ouverte, étape de la séance.
SIG = """()=>{const v=s=>[...document.querySelectorAll(s)].some(e=>e.getClientRects().length);let st=null;try{st=Object.values(JSON.parse(localStorage.getItem('fretboard-trainer:pilot:stable')).profiles)[0].session?.stage||null}catch{}
return JSON.stringify([document.querySelector('#app')?.dataset.view,(document.querySelector('main h1:not(.visually-hidden),main h2')?.textContent||'').trim().slice(0,60),v('.pause-card,.arcade-pause'),v('dialog[open],[role=dialog][aria-modal=true]'),v('.result-card')?'result':st,location.pathname])}"""
# Commandes visibles, actives et réellement touchables (rien ne les recouvre après défilement).
HITTABLE = """()=>{const out=[];for(const e of document.querySelectorAll('button,a[href],[role=button],summary,[role=tab]')){if(e.disabled||e.closest('[inert],[hidden]')||!e.getClientRects().length)continue;const s=getComputedStyle(e);if(s.visibility==='hidden'||s.pointerEvents==='none'||+s.opacity===0)continue;
e.scrollIntoView({block:'center',inline:'center'});const b=e.getBoundingClientRect();if(b.width<1||b.height<1)continue;const x=Math.min(innerWidth-1,Math.max(0,b.left+b.width/2)),y=Math.min(innerHeight-1,Math.max(0,b.top+b.height/2)),hit=document.elementFromPoint(x,y);
if(hit&&(e===hit||e.contains(hit)||hit.contains(e)))out.push((e.getAttribute('aria-label')||e.textContent).trim().replace(/\\s+/g,' ').slice(0,40)||e.className)}scrollTo(0,0);return out}"""
BACK = [
    '[data-course-action=close]',
    '.game-header [data-pilot-action=exit]',
    '[data-arcade-action=menu]',
    '[data-pilot-action=beta-route]',
    '[data-pilot-action=home]',
    '[aria-label^="Retour"]',
]


def sig(q):
    return q.evaluate(SIG)


def ready(q):
    q.wait_for_timeout(150)


def nav(q, action):
    q.locator(f'.mobile-nav [data-action={action}],.sidebar [data-action={action}]').locator(
        'visible=true'
    ).first.click()
    ready(q)


def seed_home(q, instrument, fresh=False):
    h['seed'](q, instrument)
    if fresh:
        q.evaluate(
            """()=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];d.discoveredModules=[];d.navigation={};localStorage.setItem(k,JSON.stringify(s))}"""
        )
        q.reload()
    ready(q)


def click(q, sel):
    q.locator(sel).locator('visible=true').first.click()
    ready(q)


def chapter(q, instrument):
    # Par les vraies commandes, pour que le geste retour ait un historique réel.
    seed_home(q, instrument)
    click(q, '[data-pilot-action=beta-branch][data-id=targeted]')
    click(q, '[data-pilot-action=beta-route][data-id=cs1]')
    click(q, '[data-pilot-action=beta-chapter][data-id=cs1-f07]')


def course(q, instrument):
    h['seed'](q, instrument)
    q.evaluate(
        """()=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];d.navigation={branch:'targeted',route:'z2',chapter:'z2-entry'};localStorage.setItem(k,JSON.stringify(s))}"""
    )
    q.reload()
    ready(q)
    q.locator('[data-pilot-action=beta-course]').first.click()
    ready(q)


def discovery(q, instrument):
    h['seed'](q, instrument, 'cs1-note-7-discover')
    ready(q)
    q.locator('[data-pilot-action=beta-begin]').click()
    ready(q)
    while q.locator('[data-pilot-action=help-next]').count():
        q.locator('[data-pilot-action=help-next]').first.click()


def question(q, instrument):
    h['launch'](q, 'cs1-mix-7', instrument)


def pause(q, instrument):
    question(q, instrument)
    q.locator('.game-header [data-pilot-action=pause]').locator('visible=true').first.click()
    ready(q)


def result(q, instrument):
    question(q, instrument)
    h['finish'](q)
    ready(q)


def tab(action):
    def go(q, instrument):
        seed_home(q, instrument)
        nav(q, action)

    return go


def directory(q, instrument):
    seed_home(q, instrument)
    click(q, '[data-pilot-action=beta-branch][data-id=targeted]')


def level0(q, instrument):
    seed_home(q, instrument, fresh=True)
    click(q, '[data-pilot-action=beta-branch][data-id=guided]')
    click(q, '[data-pilot-action=beta-route][data-id=beginner]')


SCREENS = [
    ('accueil', lambda q, i: seed_home(q, i), True),
    ('répertoire', directory, False),
    ('chapitre', chapter, False),
    ('cours', course, False),
    ('découverte', discovery, False),
    ('question', question, False),
    ('pause', pause, False),
    ('résultat', result, False),
    ('réglages', tab('settings'), True),
    ('progrès', tab('stats'), True),
    ('succès', tab('achievements'), True),
    ('arcade', tab('arcade'), True),
    ('chapitre 0', level0, False),
    ('explorer', tab('explorer'), True),
]


def check(q, name, reach, root, instrument, size):
    reach(q, instrument)
    start = sig(q)
    shot = OUT / f'{instrument}-{size[0]}x{size[1]}-{name.replace(" ", "-")}.png'
    q.screenshot(path=str(shot))
    controls = q.evaluate(HITTABLE)
    row = {
        'screen': name,
        'instrument': instrument,
        'size': size,
        'controls': len(controls),
        'back': [],
    }
    if not controls:
        failures.append((name, instrument, size, 'aucune commande touchable'))
    if root:
        if (
            not q.locator('.mobile-nav [data-action],.sidebar [data-action]')
            .locator('visible=true')
            .count()
        ):
            failures.append((name, instrument, size, 'pas de barre de navigation'))
        row['back'].append('navigation')
        report.append(row)
        return
    # Bouton retour visible.
    for sel in BACK:
        b = q.locator(sel).locator('visible=true')
        if b.count() and b.first.is_enabled():
            b.first.click()
            ready(q)
            if sig(q) != start:
                row['back'].append('bouton')
                break
    # Échap (fenêtres et jeu), puis geste retour du système.
    reach(q, instrument)
    q.keyboard.press('Escape')
    ready(q)
    if sig(q) != start:
        row['back'].append('Échap')
    reach(q, instrument)
    before = q.url
    q.go_back()
    ready(q)
    if (
        q.url.startswith(h['BASE'])
        and q.evaluate('!!document.querySelector("#app")')
        and sig(q) != start
    ):
        row['back'].append('geste')
    if not row['back']:
        failures.append((name, instrument, size, 'aucun retour'))
    report.append(row)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for size in [(390, 844), (844, 390)]:
        c = b.new_context(
            service_workers='block',
            viewport={'width': size[0], 'height': size[1]},
            is_mobile=True,
            has_touch=True,
        )
        q = c.new_page()
        q.on('pageerror', lambda e: errors.append(str(e)))
        for instrument in ['guitar6', 'bass4']:
            for name, reach, root in SCREENS:
                try:
                    check(q, name, reach, root, instrument, size)
                except Exception as e:
                    failures.append(
                        (name, instrument, size, 'inatteignable: ' + str(e).splitlines()[0][:160])
                    )
                print(
                    report[-1] if report and report[-1]['screen'] == name else failures[-1],
                    flush=True,
                )
        c.close()
    b.close()
(OUT / 'no-dead-end.json').write_text(
    json.dumps(
        {'screens': report, 'failures': failures, 'errors': errors}, ensure_ascii=False, indent=1
    )
)
assert not errors, errors
assert not failures, failures
print('Aucun écran sans issue :', len(report), 'écrans vérifiés')
