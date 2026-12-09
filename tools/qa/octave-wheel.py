"""Pitch wheel with negative French octave digits (Do·Ré·Mi): labels fit, targets stay distinct.

Low instruments in Do·Ré·Mi notation show octaves below zero (B0 -> Si−1). This recipe opens the
open-string naming activity, whose answers are exact pitches, on the lowest configurations and
checks every wheel button at phone and desktop sizes: no answer covers the hint link, and in
portrait or on desktop everything is visible without scrolling.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
CHROMIUM = os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium')
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work')) / 'octave-wheel'
OUT.mkdir(parents=True, exist_ok=True)
SEED = '''async({instrument,tuning})=>{
 const {makeProfile}=await import('./core.js'),{initialState}=await import('./state.js'),{STATE_KEY,PILOT_KEY}=await import('./release.js'),{initialPilotStore}=await import('./pilot.js'),{betaCatalog}=await import('./beta-catalog.js');
 const profile=makeProfile(instrument,tuning||undefined),catalog=betaCatalog(profile),store=initialPilotStore(),a=catalog.activities.find(a=>a.id==='opens'),ch=catalog.chapters.find(c=>c.activityIds.includes(a.id));
 store.profiles[profile.key]={profile,attempts:[],later:[],session:null,discoveredModules:catalog.discoveries.map(d=>d.baseId).concat('opens'),seenInstructions:['name','name-pitch','find','mix-intro','motif','explore'],navigation:{route:a.scopeId||null,chapter:ch?.id||null}};
 localStorage.setItem(STATE_KEY,JSON.stringify({...initialState(),profile,notation:'latin',beginnerGuide:true,sound:false}));localStorage.setItem(PILOT_KEY,JSON.stringify(store));
}'''
CONFIGS = [
    ('bass5', None, ['Si−1', 'Mi0', 'La0', 'Ré1', 'Sol1']),
    ('bass5', 'A0 D1 G1 C2 F2', ['La−1', 'Ré0', 'Sol0', 'Do1', 'Fa1']),
    ('bass6', 'A♯0 D♯1 G♯1 C♯2 F♯2 B2', ['La♯−1', 'Ré♯0', 'Sol♯0', 'Do♯1', 'Fa♯1', 'Si1']),
    ('guitar8', None, ['Fa♯0', 'Si0', 'Mi1', 'La1', 'Ré2', 'Sol2', 'Si2', 'Mi3']),
]
# Phones in both orientations (iPhone SE/15, Moto g35 class), a 320px phone and a desktop.
SIZES = [(390, 844), (320, 568), (360, 800), (844, 390), (852, 393), (800, 360), (667, 375), (1280, 720)]
MEASURE = '''()=>{const w=document.querySelector('.pilot-wheel');if(!w)return null;const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}};
 return {wheel:box(w),buttons:[...w.querySelectorAll('button')].map(e=>({text:e.textContent,box:box(e),overflow:e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1})),hint:(h=>h&&box(h))(document.querySelector('[data-pilot-action=hint]')),view:[innerWidth,innerHeight],doc:document.documentElement.scrollWidth,docH:document.documentElement.scrollHeight}}'''
checks, errors = [], []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for instrument, tuning, expected in CONFIGS:
        for w, h in SIZES:
            q = b.new_page(viewport={'width': w, 'height': h})
            q.on('pageerror', lambda e: errors.append(str(e)))
            q.goto(BASE); q.evaluate(SEED, {'instrument': instrument, 'tuning': tuning}); q.reload(); q.wait_for_timeout(200)
            if q.locator('.chapter-options summary').count(): q.locator('.chapter-options summary').first.click()
            q.locator('[data-pilot-action="start"][data-module="opens"]').first.click()
            for _ in range(6):
                if not q.locator('[data-pilot-action="help-next"]').count(): break
                q.locator('[data-pilot-action="help-next"]').first.click(); q.wait_for_timeout(120)
            if q.locator('.pilot-count').count(): q.wait_for_selector('.pilot-count', state='detached')
            q.wait_for_selector('.pilot-wheel button'); q.wait_for_timeout(200)
            m = q.evaluate(MEASURE)
            labels = [x['text'] for x in m['buttons']]
            assert sorted(labels) == sorted(expected), (instrument, tuning, labels)
            hint = m['hint']
            # Portrait and desktop: every answer and the hint link are visible without scrolling, and
            # no answer covers the hint. Short landscape keeps the one-column layout and scrolls
            # (docs/ux-navigation/NECK-24-MOBILE.md); there the answers must be reachable once scrolled.
            short_landscape = w > h and h <= 600
            below_fold = []
            for i, x in enumerate(m['buttons']):
                assert not x['overflow'], (instrument, w, h, x)
                bx = x['box']
                assert bx['x'] >= -1 and bx['r'] <= w + 1, (instrument, w, h, x)
                assert bx['b'] <= hint['y'] + 1 or bx['y'] >= hint['b'] - 1 or bx['r'] <= hint['x'] + 1 or bx['x'] >= hint['r'] - 1, (instrument, w, h, x['text'], 'covers hint')
                if bx['b'] > h + 1:
                    assert short_landscape, (instrument, w, h, x['text'], 'below the fold')
                    below_fold.append(x['text'])
                    btn = q.locator('.pilot-wheel button').nth(i)
                    btn.scroll_into_view_if_needed()
                    r = btn.bounding_box()
                    assert r and r['y'] >= -1 and r['y'] + r['height'] <= h + 1, (instrument, w, h, x['text'], r)
            if below_fold: q.evaluate('scrollTo(0,0)')
            if not short_landscape:
                assert hint and hint['y'] >= -1 and hint['b'] <= h + 1, (instrument, w, h, 'hint', hint)
                assert m['docH'] <= h + 1, (instrument, w, h, m['docH'])
            for i, a in enumerate(m['buttons']):
                for d in m['buttons'][i + 1:]:
                    A, D = a['box'], d['box']
                    dist = ((A['x'] + A['w'] / 2 - D['x'] - D['w'] / 2) ** 2 + (A['y'] + A['h'] / 2 - D['y'] - D['h'] / 2) ** 2) ** .5
                    assert dist >= min(A['w'], D['w']) - 1, (instrument, w, h, a['text'], d['text'])
            assert m['doc'] <= w + 1, (instrument, w, h, m['doc'])
            name = f"{instrument}-{(tuning or 'standard').replace(' ', '_')}-{w}x{h}.png"
            q.screenshot(path=str(OUT / name))
            checks.append({'instrument': instrument, 'tuning': tuning or 'standard', 'size': [w, h], 'labels': labels, 'below_fold': below_fold})
            q.close()
    b.close()
assert not errors, errors
(OUT / 'verification.json').write_text(json.dumps({'checks': checks, 'real_devices': False}, ensure_ascii=False, indent=2))
print(f'Pitch wheels with French octave digits: {len(checks)} layouts, labels fit and targets stay distinct.')
