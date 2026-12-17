"""V1-11 : le Niveau 0 est facultatif. On le passe dès l'accueil, la Progression guidée continue sans
lui jusqu'au résultat d'un chapitre, puis on reprend le Niveau 0 plus tard et on termine une leçon."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

exec(Path('tools/qa/play_support.py').read_text())
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work/niveau-zero'))
OUT.mkdir(parents=True, exist_ok=True)
errors = []
checks = []


def click(q, sel):
    q.locator(sel).locator('visible=true').first.click()
    q.wait_for_timeout(150)


def fresh(q, instrument):
    seed(q, instrument)
    q.evaluate(
        """()=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];d.discoveredModules=[];d.navigation={};d.seenInstructions=[];localStorage.setItem(k,JSON.stringify(s))}"""
    )
    q.reload()
    q.wait_for_timeout(150)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for instrument, size in [('guitar6', (390, 844)), ('bass4', (844, 390))]:
        c = b.new_context(
            service_workers='block',
            viewport={'width': size[0], 'height': size[1]},
            is_mobile=True,
            has_touch=True,
        )
        q = c.new_page()
        q.set_default_timeout(8000)
        q.on('pageerror', lambda e: errors.append(str(e)))
        fresh(q, instrument)
        # Recommandé d'abord : la séance du jour ouvre le Niveau 0.
        assert q.locator('.study-card [data-pilot-action=skip-basics]').count() == 1
        click(q, '.study-card [data-pilot-action=skip-basics]')
        data = snap(q)
        assert data.get('basicsSkipped') is True
        assert not q.locator('[data-pilot-action=skip-basics]').count()
        # Sans lui : la séance du jour mène au Niveau 1 et se joue jusqu'au résultat.
        click(q, '[data-pilot-action=study-next]')
        for _ in range(3):
            if snap(q)['session'] or q.locator('.course-page').count():
                break
            if q.locator('[data-pilot-action=beta-begin]').count():
                click(q, '[data-pilot-action=beta-begin]')
        s = snap(q)['session']
        assert s and not s['activity'].startswith('gd-'), s and s['activity']
        attempt = play_session(q)
        assert attempt['passed'], attempt['activity']
        assert q.locator('[data-pilot-action=next-learning]').locator('visible=true').count() == 1
        q.screenshot(path=str(OUT / f'{instrument}-niveau1-resultat.png'))
        # Reprise plus tard : Progression guidée > Niveau 0, toujours proposé, leçon terminable.
        click(q, '[data-pilot-action=home]')
        # Remonter par les retours visibles jusqu'aux deux branches de l'accueil.
        for _ in range(4):
            if (
                q.locator('[data-pilot-action=beta-branch][data-id=guided]')
                .locator('visible=true')
                .count()
            ):
                break
            click(q, '[data-pilot-action=beta-route],[data-pilot-action=beta-catalog]')
        click(q, '[data-pilot-action=beta-branch][data-id=guided]')
        click(q, '[data-pilot-action=beta-route][data-id=beginner]')
        assert 'Niveau 0' in q.locator('main').inner_text()
        click(q, '[data-pilot-action=beta-chapter][data-id=gd-02]')
        if q.locator('[data-pilot-action=beta-course]').count():
            click(q, '[data-pilot-action=beta-course]')
        record = play_course(q, 'gd-02')
        assert record and record.get('completed'), record
        q.screenshot(path=str(OUT / f'{instrument}-niveau0-repris.png'))
        # Le Niveau 1 n'a rien perdu : la tentative jouée sans le Niveau 0 compte toujours.
        assert any(
            a['activity'] == attempt['activity'] and a.get('passed') for a in snap(q)['attempts']
        )
        checks.append(
            {
                'instrument': instrument,
                'size': size,
                'skipped': True,
                'level1': attempt['activity'],
                'level0Resumed': 'gd-02',
            }
        )
        c.close()
    b.close()
(OUT / 'niveau-zero.json').write_text(
    json.dumps({'checks': checks, 'errors': errors}, ensure_ascii=False, indent=1)
)
assert not errors, errors
print('Niveau 0 facultatif :', checks)
