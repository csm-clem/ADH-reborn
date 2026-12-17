"""Rythme vertical : deux blocs frères ne se touchent jamais (--block-gap, charte §5).

Mesure, sur les écrans principaux et dans les 4 apparences, l'écart entre deux frères empilés
dont l'un au moins est encadré (fond ou bordure), pointeur hors des blocs. Échoue sous 8 px,
chevauchement compris. Vérifie aussi que la
première leçon tient sur une hauteur d'écran de téléphone, en vertical et en horizontal.
"""

from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright

BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work/block-spacing'))
OUT.mkdir(parents=True, exist_ok=True)
MIN_GAP = 8
# Lignes de réglages et de chapitres : leur bordure est un trait séparateur d'une même liste,
# l'écart est dans leur marge intérieure. En-tête d'étape (summary) : sans cadre, il porte
# l'écart de 18 px dans sa marge intérieure ; une marge externe y faussait (constaté le 15 déc.) le retour en arrière
# (navigation-ux.py, défilement restauré).
GROUPS = ['.setting-row', '.srow', '.lesson-row', '.guided-stage > summary']

SEED = """async(theme)=>{const{makeProfile}=await import('./core.js'),{initialState}=await import('./state.js'),{initialPilotStore}=await import('./pilot.js');const raw=JSON.stringify({...initialState(),profile:makeProfile('guitar6'),sound:false,beginnerGuide:true,theme});localStorage.setItem('fretboard-trainer:settings',raw);localStorage.setItem('fretboard-trainer:pilot:stable',JSON.stringify(initialPilotStore()));localStorage.setItem('adh-reborn:state:v1',raw);}"""

DETECT = """(groups)=>{
 const vis=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&!['absolute','fixed'].includes(s.position)};
 const framed=e=>{const s=getComputedStyle(e),p=e.parentElement&&getComputedStyle(e.parentElement);
  const fill=(s.backgroundColor!=='rgba(0, 0, 0, 0)'&&s.backgroundColor!=='transparent'&&(!p||p.backgroundColor!==s.backgroundColor))||s.backgroundImage!=='none';
  const line=['Top','Bottom','Left','Right'].some(k=>parseFloat(s['border'+k+'Width'])>0&&s['border'+k+'Color']!=='rgba(0, 0, 0, 0)');
  return fill||line};
 const name=e=>e.tagName.toLowerCase()+[...e.classList].slice(0,2).map(c=>'.'+c).join('');
 const out=[];
 for(const parent of document.querySelectorAll('#main-content, #main-content *')){
  const s=getComputedStyle(parent);if(s.display!=='block'||parent.closest('table,svg'))continue;
  const kids=[...parent.children].filter(vis);
  for(let i=1;i<kids.length;i++){const a=kids[i-1],b=kids[i];
   if(!framed(a)&&!framed(b))continue;
   if(groups.some(g=>a.matches(g)||b.matches(g)))continue;
   const A=a.getBoundingClientRect(),B=b.getBoundingClientRect();
   if(Math.min(A.right,B.right)-Math.max(A.left,B.left)<8||A.height<16||B.height<16)continue;
   const gap=B.top-A.bottom;if(gap<GAP)out.push({gap:Math.round(gap),a:name(a),b:name(b)});}
 }
 return out;}""".replace('GAP', str(MIN_GAP))

failures = []
screens = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for theme in ['light', 'dark', 'accessible', 'paper']:
        for w, h in [(390, 844), (1280, 800)]:
            c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block')
            q = c.new_page()
            q.set_default_timeout(5000)
            q.goto(BASE)
            q.evaluate(SEED, theme)
            q.reload()
            q.wait_for_selector('[data-pilot-action=study-next]')

            def nav(page):
                q.locator(f'[data-action={page}]:visible').first.click()
                q.wait_for_timeout(250)

            def check(label):
                global screens
                screens += 1
                # Le pointeur reste sur le bouton cliqué : un survol (translateY) masquait un écart nul.
                q.mouse.move(0, 0)
                q.wait_for_timeout(250)
                for hit in q.evaluate(DETECT, GROUPS):
                    failures.append({'theme': theme, 'size': f'{w}x{h}', 'screen': label, **hit})

            check('home')
            for page in ['arcade', 'stats', 'achievements', 'settings']:
                nav(page)
                check(page)
            q.locator('[data-action=changelog]').click()
            check('changelog')
            nav('settings')
            q.locator('[data-sheet=accidentals]').click()
            q.locator('#sheet-accidentals [data-action=accidentals-help]').click()
            check('accidentals-help')
            for branch in ['guided', 'targeted']:
                nav('home')
                q.locator(f'[data-pilot-action=beta-branch][data-id={branch}]').click()
                check('branch-' + branch)
            for route in ['beginner', 'guided']:
                nav('home')
                q.locator('[data-pilot-action=beta-branch][data-id=guided]').click()
                q.locator(f'[data-pilot-action=beta-route][data-id={route}]').click()
                check('niveau-' + route)
            # Le Niveau 0 est facultatif : après « Je connais déjà les bases », l'exercice des cordes à vide
            # s'ouvre sur son encart de découverte (plus d'écran plein, V1-09).
            nav('home')
            q.locator('.study-card [data-pilot-action=skip-basics]').click()
            q.locator('[data-pilot-action=study-next]').click()
            q.wait_for_selector('.exercise-tutorial.kind-discovery')
            check('lesson')
            c.close()
    # L'encart de découverte tient sur une hauteur d'écran de téléphone, en vertical et en horizontal.
    for w, h in [(390, 844), (360, 640), (844, 390), (740, 360)]:
        c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block')
        q = c.new_page()
        q.goto(BASE)
        q.evaluate(SEED, 'light')
        q.reload()
        q.locator('.study-card [data-pilot-action=skip-basics]').click()
        q.locator('[data-pilot-action=study-next]').click()
        q.wait_for_selector('.exercise-tutorial.kind-discovery')
        q.wait_for_timeout(300)
        over = q.evaluate('document.documentElement.scrollHeight-innerHeight')
        if over > 0:
            failures.append({'size': f'{w}x{h}', 'screen': 'lesson-fit', 'overflow': over})
        q.screenshot(path=str(OUT / f'lesson-{w}x{h}.png'))
        c.close()
    b.close()

(OUT / 'verification.json').write_text(
    json.dumps({'screens': screens, 'failures': failures}, indent=2)
)
print(json.dumps({'screens': screens, 'failures': len(failures)}))
assert not failures, json.dumps(failures[:12], ensure_ascii=False)
