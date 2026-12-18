# Aucun mot orphelin (charte Le Compositeur, règle de Clément du 18 déc. 2026) : sur les écrans
# principaux, les pages du Niveau 0, l'accueil du premier lancement et les fenêtres, en 320×568,
# 390×844 et 844×390, aucun texte de trois mots ou plus ne finit sur une ligne d'un seul mot, et la
# ponctuation double (: ; ! ? ») ne commence jamais une ligne. Les mots sont mesurés dans le rendu
# réel (Range.getClientRects), pas dans les chaînes : la règle elle-même est dans typography.js.
from pilot_support import *

ORPHANS = r"""()=>{
const WORD=/[\p{L}\p{N}♯♭♮]/u, out=[];
const block=n=>{let e=n.parentElement;while(e&&['inline','contents'].includes(getComputedStyle(e).display))e=e.parentElement;return e};
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:n=>{
  const p=n.parentElement;if(!p||!n.nodeValue.trim())return NodeFilter.FILTER_REJECT;
  if(p.closest('svg,script,style,textarea,code,pre,[hidden],[inert],[aria-hidden=true],.visually-hidden,[data-no-tie]'))return NodeFilter.FILTER_REJECT;
  return NodeFilter.FILTER_ACCEPT}});
const blocks=new Map();
for(let n;(n=walker.nextNode());){
  const b=block(n);if(!b)continue;const s=getComputedStyle(b);
  if(s.visibility==='hidden'||+s.opacity===0||b.getBoundingClientRect().width<8)continue;
  const list=blocks.get(b)||[];blocks.set(b,list);
  for(const m of n.nodeValue.matchAll(/[^\s\u00a0\u202f]+/g)){
    const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);
    const rects=[...r.getClientRects()].filter(x=>x.width>0);if(!rects.length)continue;
    const x=rects[0];list.push({w:m[0],y:x.top+x.height/2,h:x.height,start:n.nodeValue[m.index-1]})}}
const label=b=>(b.className&&typeof b.className==='string'?'.'+b.className.trim().split(/\s+/)[0]+' ':b.tagName.toLowerCase()+' ');
for(const [b,list] of blocks){
  const real=list.filter(x=>WORD.test(x.w));if(real.length<3)continue;
  const same=(a,c)=>Math.abs(a.y-c.y)<Math.min(a.h,c.h)/2;
  const text=list.map(x=>x.w).join(' ').slice(-60);
  const last=real.at(-1);
  if(!same(real[0],last)&&real.filter(x=>same(x,last)).length===1)out.push(`${label(b)}« …${text} » : « ${last.w} » seul`);
  for(let i=1;i<list.length;i++)if(/^[:;!?»]/.test(list[i].w)&&!same(list[i],list[i-1]))out.push(`${label(b)}« ${list[i-1].w} ${list[i].w} » : ponctuation en début de ligne`)}
return out}"""
SIZES = [(320, 568), (390, 844), (844, 390)]


def nav(page, name):
    page.locator(f'[data-action="{name}"]:visible').first.click()
    page.wait_for_timeout(300)


def review(page):
    page.get_by_text('Revoir ces notes').click()
    page.wait_for_timeout(300)


def question(page):
    review(page)
    dismiss_help(page)


def pause(page):
    question(page)
    page.keyboard.press('Escape')
    page.wait_for_timeout(250)


def theme_sheet(page):
    nav(page, 'settings')
    page.locator('[data-sheet=theme]').click()
    page.wait_for_timeout(250)


def result(page):
    review(page)
    dismiss_help(page)
    enable_fast_clock(page)
    complete(page)
    page.clock.resume()
    page.wait_for_timeout(300)


def first_launch(page):
    page.evaluate('localStorage.clear()')
    page.reload()
    page.wait_for_timeout(400)


def course(page, cid, index):
    page.evaluate(
        """({cid,index})=>{const k='fretboard-trainer:pilot:stable',s=JSON.parse(localStorage.getItem(k)),d=Object.values(s.profiles)[0];d.navigation={branch:'beginner',route:'beginner',chapter:cid};d.courses={[cid]:{index,visited:[],correct:[],completed:false}};localStorage.setItem(k,JSON.stringify(s))}""",
        {'cid': cid, 'index': index},
    )
    page.reload()
    page.locator('[data-pilot-action=beta-course]:visible').first.click()
    page.wait_for_timeout(400)


def pages(cid):
    return f"""async()=>{{const d=Object.values(JSON.parse(localStorage.getItem('{KEY}')).profiles)[0],{{betaCatalog}}=await import('./beta-catalog.js'),{{betaCourses}}=await import('./beta-courses.js');return betaCourses(d.profile,betaCatalog(d.profile,{{full:true}})).get('{cid}').pages.length}}"""


SCREENS = [
    ('accueil', lambda p: None),
    ('premier lancement', first_launch),
    ('arcade', lambda p: nav(p, 'arcade')),
    ('explorer', lambda p: nav(p, 'explorer')),
    ('progrès', lambda p: nav(p, 'stats')),
    ('succès', lambda p: nav(p, 'achievements')),
    ('réglages', lambda p: nav(p, 'settings')),
    ('tutoriel', review),
    ('question', question),
    ('résultat', result),
    ('pause', pause),
    ('fenêtre', theme_sheet),
]
COURSES = ['gd-01', 'gd-02', 'gd-03', 'gd-04']
failures, seen = [], 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROMIUM, args=['--no-sandbox'])
    for w, h in SIZES:
        ctx = b.new_context(
            viewport={'width': w, 'height': h}, reduced_motion='reduce', service_workers='block'
        )
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        targets = [(name, go) for name, go in SCREENS]
        seed(page, 'guitar6', 'note-5')
        for cid in COURSES:
            n = page.evaluate(pages(cid))
            targets += [
                (f'{cid} page {i + 1}', lambda q, c=cid, i=i: course(q, c, i)) for i in range(n)
            ]
        for name, go in targets:
            seed(page, 'guitar6', 'note-5')
            page.wait_for_timeout(200)
            try:
                go(page)
            except Exception as e:
                failures.append(f'{name} {w}×{h} : écran inaccessible ({str(e).splitlines()[0]})')
                continue
            page.wait_for_timeout(300)
            seen += 1
            for f in page.evaluate(ORPHANS):
                failures.append(f'{name} {w}×{h} : {f}')
        if errors:
            failures.append(f'{w}×{h} : erreurs {errors}')
        ctx.close()
    b.close()
print('\n'.join(failures))
assert not failures, f'{len(failures)} mots orphelins ou écrans manquants'
print(
    f'{seen} écrans mesurés en 3 formats : aucun mot orphelin, aucune ponctuation en début de ligne.'
)
