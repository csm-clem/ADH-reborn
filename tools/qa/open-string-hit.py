"""Cordes à vide : la zone de toucher déborde sur le premier quart de la case 1 (« gros doigts »).

Exercice, leçon et Explorer, en portrait étroit, portrait courant et paysage. Pour chaque corde, le
point situé juste avant la limite répond « à vide », juste après il répond « case 1 ». Dans la leçon,
un vrai toucher à droite du sillet valide « Corde 6 · à vide ».
"""

from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

h = {}
exec(Path('tools/qa/beta-browser.py').read_text().split('with sync_playwright()')[0], h)
OUT = Path(os.environ.get('ADH_QA_OUTPUT', 'work/open-string-hit'))
OUT.mkdir(parents=True, exist_ok=True)
SIZES = [(320, 568), (390, 844), (844, 390)]
BLEED = 0.25
# Limite mesurée sur le dessin : sillet et première frette, en pixels d'écran.
PROBE = """({root,attr})=>{const svg=document.querySelector(root+' svg:has(.neck-nut)'),nut=svg.querySelector('.neck-nut').getBoundingClientRect(),
 wire=[...svg.querySelectorAll('.neck-fret:not(.neck-nut)')].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.left-b.left)[0],
 x0=nut.left+nut.width/2,x1=wire.left+wire.width/2,w=x1-x0,edge=x0+w*%s,out=[];
 for(const g of svg.querySelectorAll(`[${attr}-fret="0"]`)){const s=g.getAttribute(attr+'-string'),r=g.querySelector('rect').getBoundingClientRect(),y=r.top+r.height/2;if(!svg.contains(document.elementFromPoint(x0+w/2,y)))continue; // hors écran ou caché
  const
  at=x=>{const e=document.elementFromPoint(x,y)?.closest(`[${attr}-fret]`);return e?e.getAttribute(attr+'-string')+':'+e.getAttribute(attr+'-fret'):null};
  out.push({s,before:at(edge-2),after:at(edge+2),nut:at(x0+1),mid:at(x0+w/2)})}
 return {w,bleed:w*%s,rows:out}}""" % (BLEED, BLEED)
report = []


def check(q, where, root, attr):
    m = q.evaluate(PROBE, {'root': root, 'attr': attr})
    assert m['rows'], f'{where} : aucune corde à vide'
    assert m['bleed'] >= 10, f'{where} : débord de {m["bleed"]:.1f} px seulement'
    for r in m['rows']:
        s = r['s']
        assert r['nut'] == f'{s}:0', (where, r)
        assert r['before'] == f'{s}:0', (where, r)
        assert r['after'] == f'{s}:1', (where, r)
        assert r['mid'] == f'{s}:1', (where, r)
    report.append(
        {
            'où': where,
            'case1': round(m['w'], 1),
            'débord': round(m['bleed'], 1),
            'cordes': len(m['rows']),
        }
    )
    return m


def open_lesson(q):
    h['seed'](q, 'guitar6')
    q.evaluate("""()=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];
      d.navigation={branch:'targeted',route:'cs1',chapter:'cs1-entry'};d.courses={'cs1-entry':{index:2,visited:[],correct:[],completed:false}};
      localStorage.setItem(k,JSON.stringify(s))}""")
    q.reload()
    q.locator('[data-pilot-action=beta-course]').first.click()
    q.locator('.course-page [data-lesson-fret="0"]').first.wait_for()


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox']
    )
    for w, hh in SIZES:
        c = b.new_context(
            service_workers='block',
            viewport={'width': w, 'height': hh},
            has_touch=True,
            is_mobile=w < 600,
        )
        q = c.new_page()
        q.on('pageerror', lambda e: h['errors'].append(str(e)))
        # Exercice « Trouvez… » : manche de jeu (pilot-ui.js).
        h['launch'](q, 'mix-4-find')
        q.wait_for_timeout(900)
        check(q, f'exercice {w}×{hh}', '#pilot-neck', 'data-pilot')
        # Leçon d'entrée de la corde 6, question « Corde 6 · à vide » (neck-view.js). Le cours gd-02
        # est devenu l'animation « Où poser les doigts », sans manche à toucher.
        open_lesson(q)
        # Paysage court : le manche de la leçon défile ; on amène la corde 6 à l'écran.
        q.locator(
            '.course-page [data-lesson-string="0"][data-lesson-fret="0"]'
        ).scroll_into_view_if_needed()
        m = check(q, f'leçon {w}×{hh}', '.course-page', 'data-lesson')
        assert any(r['s'] == '0' for r in m['rows']), 'corde 6 hors de l’écran'
        box = q.locator(
            '.course-page [data-lesson-string="0"][data-lesson-fret="0"] rect'
        ).bounding_box()
        nut = q.locator('.course-page .neck-nut').bounding_box()
        q.touchscreen.tap(
            nut['x'] + nut['width'] / 2 + m['bleed'] * 0.6, box['y'] + box['height'] / 2
        )
        q.wait_for_timeout(300)
        record = h['snap'](q)['courses']['cs1-entry']
        assert record['correct'], ('toucher à droite du sillet', record)
        q.screenshot(path=str(OUT / f'lecon-{w}.png'))
        # Explorer : même générateur que la leçon, manche 0–24.
        h['seed'](q, 'guitar6')
        q.evaluate("()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        q.locator('.shell [data-action="explorer"]:visible').first.click()
        q.locator('.explorer-page').wait_for()
        check(q, f'Explorer {w}×{hh}', '.explorer-neck', 'data-lesson')
        c.close()
    b.close()
assert not h['errors'], h['errors']
(OUT / 'open-string-hit.json').write_text(json.dumps(report, ensure_ascii=False, indent=1))
for r in report:
    print(
        f'{r["où"]:<22} case 1 {r["case1"]:>5} px  débord {r["débord"]:>4} px  {r["cordes"]} cordes'
    )
print('open-string-hit: OK')
