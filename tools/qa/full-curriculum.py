"""V1-11 : chaque type de chapitre est joué en navigateur jusqu'au résultat, sur les 6 instruments,
sans erreur JavaScript. Le chapitre s'ouvre depuis son écran, se joue par les commandes visibles
(découverte, Nommer, Retrouver, enchaînés par « Exercice suivant »), puis doit être « terminé ».
Un cours par instrument est aussi suivi jusqu'à « Terminer ». Trois navigateurs en parallèle."""

from pathlib import Path
from multiprocessing import Pool
from playwright.sync_api import sync_playwright
import json, os, sys, time

exec(Path('tools/qa/play_support.py').read_text())
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work/roadmap'))
OUT.mkdir(parents=True, exist_ok=True)
INSTRUMENTS = ['guitar6', 'guitar7', 'guitar8', 'bass4', 'bass5', 'bass6']
# Un chapitre par type : cordes à vide, note (zone), corde seule, corde sur 24 cases, paire de cordes,
# plage mixte, manche 24 cases (le tout dernier chapitre du parcours). Positions variées d'un instrument à l'autre.
PICK = """async()=>{const d=Object.values(JSON.parse(localStorage.getItem('fretboard-trainer:pilot:stable')).profiles)[0],{betaCatalog}=await import('./beta-catalog.js'),c=betaCatalog(d.profile,{full:true}),fam=re=>c.chapters.filter(ch=>ch.kind==='family'&&re.test(ch.scopeId)),pick=(l,i)=>l[i%l.length];
const n=d.profile.tuning.length;return [['cordes à vide',c.chapters.find(ch=>ch.kind==='opens')],['note',pick(fam(/^z2$/),1)],['corde seule',pick(fam(/^cs\\d+$/),n+2)],['corde 0–24',pick(fam(/^c24s\\d+$/),3*n)],['paire de cordes',pick(fam(/^duo\\d+$/),5*n)],['plage mixte',pick(fam(/^mix12$/),n)],['manche 24 cases',fam(/^mix24$/).at(-1)]].map(([type,ch])=>({type,id:ch.id,start:ch.discoveryId||ch.activityIds[0]}))}"""


def open_course(q, chapter, course):
    q.evaluate(
        """({chapter,route})=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];d.navigation={branch:'targeted',route,chapter};localStorage.setItem(k,JSON.stringify(s))}""",
        {'chapter': chapter, 'route': chapter.split('-')[0]},
    )
    q.reload()
    q.wait_for_timeout(150)
    q.locator('[data-pilot-action=beta-course]').first.click()


def run(instrument):
    checks = []
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
        size = (390, 844) if INSTRUMENTS.index(instrument) % 2 == 0 else (844, 390)
        c = b.new_context(
            service_workers='block',
            viewport={'width': size[0], 'height': size[1]},
            is_mobile=True,
            has_touch=True,
        )
        q = c.new_page()
        q.set_default_timeout(10000)
        q.on('pageerror', lambda e: errors.append(f'{instrument}: {e}'))
        seed(q, instrument)
        chapters = q.evaluate(PICK)
        for ch in chapters:
            t = time.time()
            seed(q, instrument, ch['start'])
            q.wait_for_timeout(120)
            q.locator('[data-pilot-action=beta-begin]').click()
            played = []
            for _ in range(6):
                attempt = play_session(q)
                assert attempt['passed'], (instrument, ch, attempt['activity'])
                played.append(attempt['activity'])
                assert q.evaluate('document.documentElement.scrollWidth<=innerWidth'), (
                    instrument,
                    ch,
                )
                state = chapter_state(q, ch['id'])
                if state['complete']:
                    break
                q.locator('[data-pilot-action=next-learning]').click()
            assert state['complete'], (instrument, ch, played, state)
            # Après le chapitre, le résultat mène encore quelque part : « Exercice suivant » ou le parcours.
            assert (
                q.locator('[data-pilot-action=next-learning],[data-pilot-action=home]')
                .locator('visible=true')
                .count()
            ), (instrument, ch)
            q.screenshot(path=str(OUT / f'{instrument}-{ch["id"]}.png'))
            checks.append(
                {
                    'instrument': instrument,
                    'type': ch['type'],
                    'chapter': ch['id'],
                    'played': played,
                    'seconds': round(time.time() - t, 1),
                }
            )
            print(checks[-1], flush=True)
        # Cours : le plus long de chaque instrument (« La note C » du manche 24 cases).
        seed(q, instrument)
        open_course(q, 'mix24-co', 'mix24-co')
        record = play_course(q, 'mix24-co')
        assert record.get('completed'), (instrument, record)
        checks.append(
            {'instrument': instrument, 'type': 'cours', 'chapter': 'mix24-co', 'completed': True}
        )
        print(checks[-1], flush=True)
        b.close()
    return checks, errors


if __name__ == '__main__':
    with Pool(int(os.environ.get('QA_WORKERS', '3'))) as pool:
        results = pool.map(run, INSTRUMENTS)
    checks = [x for r in results for x in r[0]]
    errors = [x for r in results for x in r[1]]
    (OUT / 'browser.json').write_text(
        json.dumps({'checks': checks, 'errors': errors}, ensure_ascii=False, indent=1)
    )
    assert not errors, errors
    assert len(checks) == len(INSTRUMENTS) * 8, len(checks)
    print(
        'Parcours joué en navigateur :',
        len(checks),
        'chapitres, 6 instruments, 0 erreur JavaScript',
    )
