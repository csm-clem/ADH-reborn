"""Page de validation du dessin seul (docs/ANIMATIONS.md, Vectorisation, étape 4).

    python tools/anatomy/guitar6.py --photo /tmp/guitar6-photo.webp
    python tools/anatomy/validation_page.py guitar6 /tmp/guitar6-photo.webp sortie.html [notes.html]

Curseur photo/dessin, superposition, gros plans (réglage « closeups » de l'instrument) et vue
tournée à 180° telle que l'élève la verra. La page n'est pas versionnée : c'est un aperçu.
"""

import base64, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
iid, photo, dest = sys.argv[1:4]
notes = Path(sys.argv[4]).read_text() if len(sys.argv) > 4 else ''
CFG = json.loads((Path(__file__).parent / f'{iid}.json').read_text())
svg = (ROOT / f'instruments/{iid}-anatomy.svg').read_text()
vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
inner = svg[svg.index('>', svg.index('<svg')) + 1 : svg.rindex('</svg>')]
inner = re.sub(r'<!--.*?-->', '', inner, flags=re.S)
defs_end = inner.index('</defs>') + len('</defs>')
defs, art = inner[:defs_end], inner[defs_end:]
from PIL import Image

im = Image.open(photo)
S = CFG['scale']
b64 = base64.b64encode(Path(photo).read_bytes()).decode()
cx, cy = vb[0] + vb[2] / 2, vb[1] + vb[3] / 2
photo_el = f'<image href="data:image/webp;base64,{b64}" x="0" y="0" width="{im.width * S:g}" height="{im.height * S:g}" preserveAspectRatio="none"/>'


def view(box, label, rot=False, main=False):
    x0, y0, x1, y1 = box
    g = '<use href="#ia-art"/>'
    if rot:
        g = f'<g transform="rotate(180 {cx:g} {cy:g})">{g}</g>'
    extra = ''
    if main:
        # Identifiants propres à la page (un id en double rendait le curseur inopérant).
        r = (y1 - y0) * 0.06
        extra = (
            f'<g id="ph" hidden><clipPath id="ph-clip"><rect id="ph-cut" x="{x0}" y="{y0}" width="{(x1 - x0) / 2}" height="{y1 - y0}"/></clipPath><g clip-path="url(#ph-clip)">{photo_el}</g></g>'
            f'<g id="mark" hidden><line y1="{y0}" y2="{y1}" stroke="#fff" stroke-width="3"/><line y1="{y0}" y2="{y1}" stroke="#2551ad" stroke-width="1.4"/>'
            f'<circle cy="{(y0 + y1) / 2}" r="{r:.1f}" fill="#2551ad" stroke="#fff" stroke-width="2.5"/>'
            f'<path d="M{-r * 0.25:.1f} {(y0 + y1) / 2 - r * 0.35:.1f}l{-r * 0.3:.1f} {r * 0.35:.1f}l{r * 0.3:.1f} {r * 0.35:.1f}M{r * 0.25:.1f} {(y0 + y1) / 2 - r * 0.35:.1f}l{r * 0.3:.1f} {r * 0.35:.1f}l{-r * 0.3:.1f} {r * 0.35:.1f}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>'
        )
    return f'<svg{" id=main" if main else ""} viewBox="{x0:g} {y0:g} {x1 - x0:g} {y1 - y0:g}" role="img" aria-label="{label}">{g}{extra}</svg>'


full = [vb[0], vb[1], vb[0] + vb[2], vb[1] + vb[3]]
figs = ''.join(
    f'<figure class="stage">{view(c["box"], c["text"], c.get("rot", False))}<figcaption>{c["text"]}</figcaption></figure>'
    for c in CFG['closeups']
)
html = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{CFG['label']} vectorisée, à valider</title>
<meta name="claude:search" content="Planche de validation d'un instrument vectorisé en SVG à partir d'une photo, sans marque. On compare la photo et le dessin vectoriel avec un curseur ou en superposition, puis on regarde des gros plans et la vue tournée à 180 degrés.">
<link href="https://fonts.googleapis.com/css2?family=Jost:wght@500;700&family=Open+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{{color-scheme:light dark;--bg:light-dark(#f3f4f7,#10141d);--ink:light-dark(#2f3b52,#e6eaf2);--soft:light-dark(#5b6579,#a9b2c3);--card:light-dark(#fff,#fff);--line:light-dark(#dfe3ea,#2a3242);--acc:#2551ad}}
:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}[hidden]{{display:none!important}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Jost,system-ui,sans-serif;overflow-x:clip}}
main{{max-width:1240px;margin:0 auto;padding:28px 16px 60px}}
h1,h2{{font-family:Jost,system-ui,sans-serif;line-height:1.08;margin:0 0 8px}}
h1{{font-size:clamp(30px,5vw,46px)}} h2{{font-size:24px;margin-top:40px}}
p{{max-width:70ch;color:var(--soft);margin:0 0 14px}}
.stage{{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:clamp(8px,3vw,28px);margin:0}}
.stage svg{{display:block;width:100%;height:auto}}
#main.cmp{{cursor:ew-resize;touch-action:pan-y}}
.tabs{{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 10px}}
button{{font:600 15px Jost,sans-serif;min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:#2f3b52;cursor:pointer}}
button[aria-pressed=true]{{background:var(--acc);border-color:var(--acc);color:#fff}}
button:focus-visible,input:focus-visible{{outline:3px solid #f5a524;outline-offset:2px}}
label{{display:block;margin-top:8px}} input[type=range]{{width:100%;height:44px;accent-color:var(--acc)}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}}
figcaption{{font-size:14px;color:#5b6579;margin-top:8px}}
ul{{padding-left:20px;max-width:75ch}} li{{margin:4px 0}}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">{defs}<defs><g id="ia-art">{art}</g></defs></svg>
<main>
<h1>{CFG['label']} vectorisée</h1>
<p>Le dessin seul, avant toute animation. Chaque contour est relevé sur la photo de l'application, au sous-pixel, puis lissé en courbes. Sans aucune marque. Comparez avec le curseur ou en superposition : les bords doivent tomber sur ceux de la photo.</p>
<div class="tabs" role="group" aria-label="Affichage">
<button data-m="vec" aria-pressed="true">Dessin seul</button><button data-m="cmp" aria-pressed="false">Photo ↔ dessin</button><button data-m="ovl" aria-pressed="false">Superposition</button></div>
<div class="stage">{view(full, CFG['label'], main=True)}</div>
<label id="cutl" hidden>Position du curseur (ou faites glisser sur l'image)<input type="range" id="cutpos" min="0" max="100" step="0.1" value="50"></label>
<h2>Gros plans</h2>
<div class="grid">{figs}
<figure class="stage" style="grid-column:1/-1">{view(full, 'Vue tournée à 180 degrés', True)}<figcaption>Vue de l'élève après la rotation : tête à gauche, corde 1 (la plus aiguë) en haut.</figcaption></figure>
</div>
{notes}
</main>
<script>{{
const q=s=>document.querySelector(s),svg=q('#main'),ph=q('#ph'),mark=q('#mark'),pos=q('#cutpos'),cutl=q('#cutl'),r=q('#ph-cut');
const X0={full[0]},W={full[2] - full[0]};
let m='vec';
// Photo à gauche du curseur, dessin à droite.
function place(){{const x=X0+W*pos.value/100;r.setAttribute('width',x-X0);mark.setAttribute('transform','translate('+x+' 0)')}}
function mode(v){{m=v;document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===m));
ph.toggleAttribute('hidden',m==='vec');mark.toggleAttribute('hidden',m!=='cmp');cutl.hidden=m!=='cmp';svg.classList.toggle('cmp',m==='cmp');
ph.style.opacity=m==='ovl'?.5:1;if(m==='ovl')r.setAttribute('width',W);else place()}}
document.querySelectorAll('[data-m]').forEach(b=>b.addEventListener('click',()=>mode(b.dataset.m)));
pos.addEventListener('input',place);
// Glisser sur l'image (souris ou doigt) déplace le curseur.
function drag(e){{const k=svg.getScreenCTM();if(!k)return;const x=new DOMPoint(e.clientX,e.clientY).matrixTransform(k.inverse()).x;pos.value=Math.max(0,Math.min(100,(x-X0)/W*100));place()}}
svg.addEventListener('pointerdown',e=>{{if(m!=='cmp')return;svg.setPointerCapture(e.pointerId);drag(e)}});
svg.addEventListener('pointermove',e=>{{if(m==='cmp'&&svg.hasPointerCapture(e.pointerId))drag(e)}});
}}</script></body></html>"""
Path(dest).write_text(html)
print(dest, len(html) // 1024, 'Ko')
