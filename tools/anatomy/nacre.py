"""Nacre des repères de touche, cuite en images (instruments/<id>-anatomy.svg).

Le script de dessin (`guitar6.py`) décrit la nacre par un filtre (`#ig-nacre`, bruit de
`feTurbulence`) appliqué au groupe `ia-inlays`. Le navigateur ne doit jamais calculer cette texture
pendant la visite (docs/ANIMATIONS.md, « Matières ») : ce script la peint une fois dans Chromium,
repère par repère, et remplace chaque disque par une petite image WebP intégrée au SVG. À lancer
après le script de dessin et avant `raster.py` :

    python tools/anatomy/guitar6.py && python tools/anatomy/nacre.py guitar6 && python tools/anatomy/raster.py guitar6
"""

import os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ID = sys.argv[1] if len(sys.argv) > 1 else 'guitar6'
PX = 128  # côté de chaque image : un repère dépasse rarement 60 px à l'écran, même en gros plan
PATH = ROOT / f'instruments/{ID}-anatomy.svg'
SVG = PATH.read_text()

filt = re.search(r'<filter id="ig-nacre".*?</filter>', SVG, re.S)
group = re.search(r'<g id="ia-inlays" filter="url\(#ig-nacre\)">(.*?)</g>', SVG, re.S)
if not filt or not group:
    sys.exit(f'{PATH.name} : pas de nacre à cuire (déjà cuite ?)')
disks = re.findall(
    r'<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)" fill="([^"]+)"/>', group.group(1)
)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    page = browser.new_page()
    images = []
    for cx, cy, r, fill in disks:
        x, y, d = float(cx) - float(r), float(cy) - float(r), 2 * float(r)
        # Même repère de coordonnées que dans le dessin : le bruit, donc le motif, est identique.
        one = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{PX}" height="{PX}" viewBox="{x} {y} {d} {d}">'
            f'<defs>{filt.group(0)}</defs><g filter="url(#ig-nacre)">'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"/></g></svg>'
        )
        data = page.evaluate(
            """async ([svg, px]) => {
              const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
              const img = new Image(); img.src = url; await img.decode();
              const c = document.createElement('canvas'); c.width = c.height = px;
              c.getContext('2d').drawImage(img, 0, 0, px, px);
              return c.toDataURL('image/webp', 0.9);
            }""",
            [one, PX],
        )
        images.append(
            f'<image x="{x:.2f}" y="{y:.2f}" width="{d:g}" height="{d:g}" href="{data}"/>'
        )
    browser.close()

SVG = SVG.replace(group.group(0), '<g id="ia-inlays">' + ''.join(images) + '</g>').replace(
    filt.group(0), ''
)
PATH.write_text(SVG)
print(PATH.relative_to(ROOT), len(images), 'repères cuits', len(SVG.encode()) // 1024, 'Ko')
