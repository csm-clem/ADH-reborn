"""Jouer une séance, une découverte ou un cours par les commandes visibles, jusqu'au résultat.
Partagé par full-curriculum.py et niveau-zero.py. Charge les aides de beta-browser.py."""

from pathlib import Path
import os

h = {}
exec(
    Path('tools/qa/beta-browser.py')
    .read_text()
    .split('\nwith sync_playwright()')[0]
    .replace('betaCatalog(profile)', 'betaCatalog(profile,{full:true})'),
    h,
)
BASE = h['BASE']
snap = h['snap']
tap = h['tap']
finish = h['finish']
seed = h['seed']
CHROMIUM = os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium')
KEY = 'fretboard-trainer:pilot:stable'
FOCUS = """async()=>{const d=Object.values(JSON.parse(localStorage.getItem('fretboard-trainer:pilot:stable')).profiles)[0],{betaCatalog}=await import('./beta-catalog.js'),c=betaCatalog(d.profile,{full:true}),m=c.discoveries.find(x=>x.id===d.session.activity)||c.activities.find(x=>x.id===d.session.activity);return (m.focus||[]).filter(p=>!(d.session.explored||[]).includes(p.string+':'+p.fret))}"""
COURSE = """async id=>{const d=Object.values(JSON.parse(localStorage.getItem('fretboard-trainer:pilot:stable')).profiles)[0],{betaCatalog}=await import('./beta-catalog.js'),{betaCourses,coursePage}=await import('./beta-courses.js'),c=betaCourses(d.profile,betaCatalog(d.profile,{full:true})).get(id),r=(d.courses||{})[id]||{index:0,visited:[],correct:[]};return {page:coursePage(c,r),record:r,pages:c.pages.length};}"""
CHAPTER = """async id=>{const d=Object.values(JSON.parse(localStorage.getItem('fretboard-trainer:pilot:stable')).profiles)[0],{betaCatalog,betaEvidence}=await import('./beta-catalog.js'),c=betaCatalog(d.profile,{full:true}),r=betaEvidence(c,d).chapters.get(id);return r&&{complete:r.complete,missing:(r.missing||[]).length,successful:r.successful}}"""


def chapter_state(page, chapter):
    return page.evaluate(CHAPTER, chapter)


def help_next(page):
    """Ferme les aides d'entrée : consignes et tutoriel « Nouvel exercice ! » (passé, il se rejoue)."""
    for _ in range(12):
        aid = page.locator(
            '[data-pilot-action="help-next"],[data-pilot-action="tutorial-skip"],[data-pilot-action="tutorial-go"]'
        ).locator('visible=true')
        if not aid.count():
            return
        aid.first.click()
        page.wait_for_timeout(80)


def play_session(page):
    """Découverte puis séance : chaque réponse passe par le manche, la roue ou les boutons."""
    for _ in range(60):
        help_next(page)
        s = snap(page)['session']
        if s and s['stage'] == 'discovery':
            practice = page.locator('[data-pilot-action=practice]')
            if practice.count() and practice.is_enabled():
                practice.click()
                continue
            todo = page.evaluate(FOCUS)
            assert todo, 'découverte bloquée : rien à explorer et « Poursuivre » inactif'
            tap(page, todo[0]['string'], todo[0]['fret'])
            continue
        if page.locator('.pilot-count').count():
            page.wait_for_selector('.pilot-count', state='detached')
        help_next(page)
        return finish(page)
    raise AssertionError('découverte sans fin')


def play_course(page, course):
    """Répond juste à chaque question du cours et le termine par « Terminer »."""
    for _ in range(40):
        if not page.locator('.course-page').count():
            break
        state = page.evaluate(COURSE, course)
        quiz = state['page'].get('quiz')
        skip = page.locator('[data-anatomy-nav=skip]').locator('visible=true')
        if quiz and not (state['record'].get('correct') or []).count(state['page']['id']):
            if quiz['kind'] == 'position':
                t = quiz['target']
                page.locator(
                    f'[data-lesson-string="{t["string"]}"][data-lesson-fret="{t["fret"]}"]'
                ).first.click()
            else:
                page.locator(f'[data-course-action=answer][data-value="{quiz["answer"]}"]').click()
        nxt = page.locator('[data-course-action=next]').locator('visible=true')
        if not nxt.count() and skip.count():
            skip.first.click()
            page.wait_for_timeout(100)
            continue
        nxt.first.click()
        page.wait_for_timeout(60)
    return page.evaluate(COURSE, course)['record']
