"""Images pré-calculées de la basse (instruments/bass4-anatomy-{1024,2048,4096}.webp).

La visite animée (bass-anatomy.js) les peint pendant les mouvements de caméra : rastériser le
SVG dans le navigateur bloquait l'écran 0,4 puis 1,8 s sur un téléphone lent. À relancer après
toute retouche de instruments/bass4-anatomy.svg :

    python tools/anatomy/bass-anatomy-raster.py

Chromium (Playwright) dessine le SVG en entier, puis l'encode en WebP avec transparence.
"""
import base64, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SVG = (ROOT / 'instruments/bass4-anatomy.svg').read_text()
_, _, VW, VH = map(float, re.search(r'viewBox="([^"]+)"', SVG).group(1).split())

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
    page = browser.new_page()
    for width in (1024, 2048, 4096):
        height = round(width * VH / VW)
        data = page.evaluate(
            """async ([svg, w, h]) => {
              const url = URL.createObjectURL(new Blob(
                [svg.replace('<svg ', `<svg width="${w}" height="${h}" `)], { type: 'image/svg+xml' }));
              const img = new Image(); img.src = url; await img.decode();
              const c = document.createElement('canvas'); c.width = w; c.height = h;
              c.getContext('2d').drawImage(img, 0, 0, w, h);
              return c.toDataURL('image/webp', 0.92);
            }""",
            [SVG, width, height],
        )
        out = ROOT / f'instruments/bass4-anatomy-{width}.webp'
        out.write_bytes(base64.b64decode(data.split(',', 1)[1]))
        print(out.relative_to(ROOT), width, 'x', height, out.stat().st_size // 1024, 'Ko')
    browser.close()
