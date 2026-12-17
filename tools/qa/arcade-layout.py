"""Page Arcade : règles repliées compactes, cartes en 4/2/1 colonnes, Record et Jouer alignés."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work')) / 'arcade-layout'
OUT.mkdir(parents=True, exist_ok=True)
SEED = """async([theme,returning])=>{const {makeProfile}=await import('./core.js');const {initialState}=await import('./state.js');const {initialPilotStore}=await import('./pilot.js');const {STATE_KEY,PILOT_KEY}=await import('./release.js');const p=makeProfile('guitar6'),store=initialPilotStore();
const rec=(mode,correct,bonus)=>({rules:1,mode,questions:correct+3,correct,errors:3,timeouts:0,score:correct*100+bonus,bonusPoints:bonus,lives:0,earnedLives:0,streak:0,longest:5,combos:1,stage:Math.floor((correct*100+bonus)/1000),at:Date.now(),timeSum:1000,timeMin:null,timeMax:null,positions:{'0:0':{total:correct+3,correct,errors:3}},finished:true});
const arcade={version:1,records:{'zones-natural':rec('zones-natural',50,650),'strings-natural':rec('strings-natural',35,300)}};
store.profiles[p.key]={profile:p,attempts:[],later:[],session:null,...(returning?{arcade}:{})};
localStorage.setItem(STATE_KEY,JSON.stringify({...initialState(),profile:p,sound:false,theme,tips:false}));localStorage.setItem(PILOT_KEY,JSON.stringify(store));}"""
MEASURE = """()=>{const r=e=>e.getBoundingClientRect(),cards=[...document.querySelectorAll('.arcade-mode-grid > .panel')],rules=document.querySelector('.arcade-rules');
return {rules:{w:r(rules).width,h:r(rules).height,content:r(rules.parentElement).width},
cards:cards.map(c=>({top:Math.round(r(c).top),left:Math.round(r(c).left),bottom:Math.round(r(c).bottom),
play:Math.round(r(c.querySelector('[data-arcade-action=start]')).top),text:Math.round(r(c.querySelector('.arcade-mode-text')).top),
over:c.scrollWidth>c.clientWidth+1}))};}"""
# (largeur, hauteur, colonnes attendues)
SIZES = [(1440, 900, 4), (1180, 820, 2), (820, 1180, 2), (390, 844, 1), (320, 568, 1)]
with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox']
    )
    for theme in ['light', 'dark', 'accessible', 'paper']:
        for w, h, cols in SIZES:
            for returning in (True, False):
                q = b.new_page(viewport={'width': w, 'height': h})
                errors = []
                q.on('pageerror', lambda e: errors.append(str(e)))
                q.goto(BASE)
                q.evaluate(SEED, [theme, returning])
                q.reload()
                q.evaluate(
                    "()=>document.querySelectorAll('.product-tour,.tip-bubble').forEach(e=>e.remove())"
                )
                q.locator('[data-action=arcade]:visible').first.click()
                q.wait_for_selector('.arcade-mode-grid')
                q.mouse.move(1, 1)
                m = q.evaluate(MEASURE)
                tag = f'{theme} {w}x{h} {"retour" if returning else "première"}'
                # Règles repliées : une pastille, pas un panneau pleine largeur.
                assert m['rules']['h'] <= 60 and m['rules']['w'] < min(
                    320, m['rules']['content']
                ), (tag, m['rules'])
                rows = {}
                for c in m['cards']:
                    assert not c['over'], (tag, c)
                    rows.setdefault(c['top'], []).append(c)
                assert all(len(r) == cols for r in rows.values()), (
                    tag,
                    [len(r) for r in rows.values()],
                )
                for r in rows.values():
                    # Lignes partagées : texte, bouton Jouer et bas des cartes alignés sur une rangée.
                    for key in ('play', 'text', 'bottom'):
                        assert max(c[key] for c in r) - min(c[key] for c in r) <= 1, (tag, key, r)
                assert not errors, (tag, errors)
                if theme == 'light' and returning:
                    q.screenshot(path=str(OUT / f'{w}x{h}.png'))
                    q.locator('.arcade-rules summary').click()
                    q.wait_for_timeout(400)
                    open_w, rem = q.evaluate(
                        "()=>[document.querySelector('.arcade-rules').getBoundingClientRect().width,parseFloat(getComputedStyle(document.documentElement).fontSize)]"
                    )
                    assert open_w <= 46 * rem + 1, (tag, open_w, rem)
                q.close()
    b.close()
print('Arcade layout passed: compact rules, 4/2/1 columns, aligned Record and Play in 4 themes.')
