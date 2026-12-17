"""Moteur de rendu `dom-view.js` : ce que tous les écrans attendent de la réconciliation.

Page vide de l'application, module importé tel quel. Vérifie qu'un nouveau rendu de la même vue
garde les nœuds à clé (donc le focus et les animations en cours), respecte les cinq exceptions
(`data-layout-owned`, `data-animation-owned`, `data-children-owned`, `data-dialog-owned`,
étiquettes `.note-tag`), retire ce qui a disparu, et qu'un changement de clé de vue repart de zéro.
"""

from playwright.sync_api import sync_playwright
import os

BASE = os.environ.get('ADH_BASE_URL', 'http://localhost:4173/')
CHECKS = """async () => {
  const { renderView } = await import('./dom-view.js');
  const root = document.createElement('div'), out = {};
  document.body.append(root);
  const q = s => root.querySelector(s);

  // 1. Même vue : les nœuds à clé gardent leur identité, même réordonnés ; le focus reste.
  renderView(root, '<button id="a">A</button><button id="b">B</button><p data-view-key="k">un</p>', 'v1');
  const a = q('#a'), b = q('#b'), p = q('[data-view-key="k"]');
  b.focus();
  renderView(root, '<button id="a">A</button><button id="b" class="on">B1</button><p data-view-key="k">un</p>', 'v1');
  out.focus = document.activeElement === b && b.className === 'on';
  // Limite connue : un nœud déplacé par le navigateur perd le focus ; les écrans ne réordonnent
  // donc pas l'élément actif. Ici seule l'identité est attendue après le changement d'ordre.
  renderView(root, '<p data-view-key="k">deux</p><button id="b" class="on">B2</button><button id="a">A</button>', 'v1');
  out.identity = q('#a') === a && q('#b') === b && q('[data-view-key="k"]') === p;
  out.order = [...root.children].map(e => e.id || e.dataset.viewKey).join(',');
  out.updated = b.className === 'on' && b.textContent === 'B2' && p.textContent === 'deux';

  // 2. Ce qui a disparu est retiré, ce qui apparaît est créé, les attributs absents sont enlevés.
  renderView(root, '<button id="b">B3</button><span id="c">C</span>', 'v1');
  out.removed = !q('#a') && !q('[data-view-key]') && q('#b') === b && !!q('#c') && !b.hasAttribute('class');

  // 3. Cases du manche et notes : clé tirée de leurs attributs, sans id.
  renderView(root, '<i data-pilot-string="1" data-pilot-fret="2">x</i><i data-pilot-string="1" data-pilot-fret="3">y</i><b data-note="C">C</b>', 'v2');
  const cell = q('[data-pilot-fret="3"]'), note = q('[data-note]');
  renderView(root, '<b data-note="C">C!</b><i data-pilot-string="1" data-pilot-fret="3">y2</i>', 'v2');
  out.cells = q('[data-pilot-fret="3"]') === cell && q('[data-note]') === note && root.children.length === 2 && cell.textContent === 'y2';

  // 4. Exceptions : ce que le script possède n'est pas écrasé par le rendu.
  renderView(root, '<div id="lay" data-layout-owned></div><div id="ani" data-animation-owned></div><div id="kids" data-children-owned></div><dialog id="dlg" data-dialog-owned></dialog><span class="note-tag"><em id="tag">n</em></span>', 'v3');
  q('#lay').style.width = '10px'; q('#lay').dataset.overflow = 'true';
  q('#ani').style.opacity = '0.5';
  q('#kids').innerHTML = '<svg id="scene"></svg>';
  q('#dlg').setAttribute('open', '');
  q('#tag').setAttribute('transform', 'scale(2)');
  const scene = q('#scene');
  renderView(root, '<div id="lay" data-layout-owned title="t"></div><div id="ani" data-animation-owned></div><div id="kids" data-children-owned></div><dialog id="dlg" data-dialog-owned></dialog><span class="note-tag"><em id="tag">m</em></span>', 'v3');
  out.layout = q('#lay').style.width === '10px' && q('#lay').dataset.overflow === 'true' && q('#lay').title === 't';
  out.animation = q('#ani').style.opacity === '0.5';
  out.children = q('#scene') === scene;
  out.dialog = q('#dlg').hasAttribute('open');
  out.label = q('#tag').getAttribute('transform') === 'scale(2)' && q('#tag').textContent === 'm';

  // 5. Sans exception, un style posé par script disparaît : le rendu fait foi.
  renderView(root, '<div id="plain"></div>', 'v4');
  q('#plain').style.color = 'red';
  renderView(root, '<div id="plain"></div>', 'v4');
  out.plain = !q('#plain').hasAttribute('style');

  // 6. Autre clé de vue : tout est recréé.
  const plain = q('#plain');
  renderView(root, '<div id="plain"></div>', 'v5');
  out.reset = q('#plain') !== plain && root.dataset.renderView === 'v5';

  // 7. Texte seul et nœuds sans clé : mis à jour en place.
  renderView(root, 'bonjour <strong>x</strong>', 'v6');
  const strong = q('strong');
  renderView(root, 'bonsoir <strong>y</strong>', 'v6');
  out.text = root.textContent === 'bonsoir y' && q('strong') === strong;
  root.remove();
  return out;
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox']
    )
    page = browser.new_page()
    page.goto(BASE + 'repair.html')
    out = page.evaluate(CHECKS)
    browser.close()
order = out.pop('order')
assert order == 'k,b,a', f'ordre après rendu : {order}'
failed = [name for name, ok in out.items() if ok is not True]
assert not failed, f'dom-view : attentes non tenues : {failed}'
print(f'dom-view : {len(out) + 1} attentes tenues (identité, focus, exceptions, remise à zéro).')
