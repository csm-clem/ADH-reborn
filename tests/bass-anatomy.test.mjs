import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeProfile } from '../core.js';
import { betaCatalog } from '../beta-catalog.js';
import { betaCourses, coursePage } from '../beta-courses.js';
import {
  ANATOMY_RASTERS,
  FRAMES,
  GEOMETRY,
  anatomyMarkup,
  anatomyRecall,
  TOUR_CAPTIONS,
  anatomyNavigation,
  VIEW,
  anatomyTarget,
  cellX,
  fit,
  fitRotated,
  fretX,
  mixCamera,
  neckBottom,
  neckTop,
  stringY,
} from '../bass-anatomy.js';

const gd01 = id => {
  const p = makeProfile(id);
  return betaCourses(p, betaCatalog(p)).get('gd-01');
};
const inside = ([x0, y0, x1, y1], x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

test('Basse 4 cordes : le cours « Votre instrument » commence par la visite animée, les autres instruments gardent leur cours', () => {
  const bass = gd01('bass4');
  assert.equal(bass.pages[0].visual, 'anatomy-tour');
  assert.ok(!bass.pages[0].quiz);
  assert.deepEqual(
    bass.pages.slice(-3).map(p => p.id),
    ['open', 'open-check', 'pressed-check'],
  );
  for (const id of ['guitar6', 'bass5', 'bass6']) {
    const other = gd01(id);
    assert.equal(other.pages[0].id, 'element-neck', id);
    assert.ok(!other.pages.some(p => p.visual?.startsWith('anatomy')), id);
  }
});

test('Chaque question de la basse garde une réponse proposée et un élément réel, sur plusieurs essais', () => {
  const course = gd01('bass4');
  course.pages.forEach((page, index) => {
    if (page.visual !== 'anatomy') return;
    for (let variant = 0; variant < 6; variant++) {
      const p = coursePage(course, { index, variants: { [page.id]: variant } }),
        t = anatomyTarget(p);
      assert.ok(
        p.quiz.choices.some(c => c.value === p.quiz.answer),
        `${page.id} #${variant}`,
      );
      if (t.kind === 'part') assert.equal(p.quiz.answer, t.value);
      if (t.kind === 'string') assert.ok(t.value >= 1 && t.value <= 4);
      if (t.kind === 'cell' || t.kind === 'fret') assert.ok(t.value >= 1 && t.value <= 5);
      if (page.id === 'anatomy-string-number') assert.equal(p.quiz.answer, 's' + t.value);
      if (page.id === 'anatomy-cell-number') assert.equal(p.quiz.answer, 'c' + t.value);
      // Une mauvaise réponse montre un autre exemple : la cible change quand il en existe plusieurs.
      if (variant % (page.anatomy.values?.length || 1))
        assert.notDeepEqual(t, anatomyTarget(coursePage(course, { index, variants: {} })));
    }
  });
});

test('La géométrie relevée est cohérente : cases et numéros entre les frettes, corde 1 la plus aiguë', () => {
  for (let k = 1; k < GEOMETRY.frets.length; k++) assert.ok(fretX(k) < fretX(k - 1));
  // Les écarts entre frettes diminuent vers le corps (à 5 % près : relevé sur photo).
  for (let k = 2; k <= 12; k++)
    assert.ok(fretX(k - 1) - fretX(k) < (fretX(k - 2) - fretX(k - 1)) * 1.05, `frette ${k}`);
  for (let k = 1; k <= 12; k++) assert.ok(cellX(k) < fretX(k - 1) && cellX(k) > fretX(k));
  // Corde 1 : plus grand y sur la photo, donc en haut après la rotation de 180°.
  const x = GEOMETRY.nut[0];
  assert.ok(stringY(1, x) > stringY(2, x) && stringY(2, x) > stringY(3, x));
  for (let n = 1; n <= 4; n++)
    assert.ok(stringY(n, x) > neckTop(x) && stringY(n, x) < neckBottom(x));
  const inlayFrets = [...new Set(GEOMETRY.inlays.map(i => i[3]))].sort((a, b) => a - b);
  assert.deepEqual(inlayFrets, [3, 5, 7, 9, 12, 15, 17, 19]);
  assert.equal(GEOMETRY.inlays.filter(i => i[3] === 12).length, 2);
  for (const [ix, , , f] of GEOMETRY.inlays) assert.ok(ix < fretX(f - 1) && ix > fretX(f));
});

test('Les cadrages montrent ce qu’ils annoncent, et la basse reste entière pendant la rotation', () => {
  assert.ok(inside(FRAMES.zoom3, GEOMETRY.nut[1], neckTop(GEOMETRY.nut[1])));
  assert.ok(inside(FRAMES.zoom3, fretX(3), neckBottom(fretX(3))));
  assert.ok(!inside(FRAMES.zoom3, fretX(4), neckTop(fretX(4))));
  assert.ok(inside(FRAMES.start, fretX(5), neckTop(fretX(5))));
  assert.ok(inside(FRAMES.start, cellX(5), neckTop(cellX(5)) - 12), 'numéro de la case 5');
  for (const [x, y] of GEOMETRY.inlays.filter(i => i[3] === 12))
    assert.ok(inside(FRAMES.twelve, x, y));
  assert.ok(Math.abs(fitRotated(180) - fitRotated(0)) < 1e-9);
  for (let r = 0; r <= 180; r += 15) assert.ok(fitRotated(r) <= fitRotated(0) + 1e-9);
  const a = fit(FRAMES.full),
    b = fit(FRAMES.zoom3),
    mid = mixCamera(a, b, 0.5);
  assert.ok(
    Math.abs(mid.z - Math.sqrt(a.z * b.z)) < 1e-9,
    'zoom interpolé en échelle logarithmique',
  );
});

test('La scène appartient au script entre deux rendus et le dessin est livré hors ligne', () => {
  const html = anatomyMarkup({
    id: 'anatomy-cell',
    visual: 'anatomy',
    anatomy: { frame: 'start', kind: 'cell', values: [2] },
  });
  assert.match(html, /data-children-owned/);
  assert.match(html, /data-view-key="anatomy-anatomy-cell-0"/);
  // Trois couches : dessin vectoriel, image peinte dans un canvas, surbrillances (seule lue).
  assert.match(
    html,
    /<svg class="anatomy-svg anatomy-art-svg"[^>]*aria-hidden="true">.*<canvas class="anatomy-raster" aria-hidden="true"><\/canvas><svg class="anatomy-svg anatomy-fx"[^>]*role="img"/,
  );
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /'\.\/bass-anatomy\.js'/);
  assert.match(sw, /'\.\/instruments\/bass4-anatomy\.svg'/);
  // Images pré-calculées : listées pour le mode hors ligne, à la largeur annoncée.
  for (const { width, src } of ANATOMY_RASTERS) {
    assert.ok(sw.includes(`'${src}'`), src);
    const webp = readFileSync(new URL('../' + src.slice(2), import.meta.url));
    assert.equal(webp.toString('ascii', 8, 12), 'WEBP', src);
    assert.equal(webp.toString('ascii', 12, 16), 'VP8X', `${src} : avec transparence`);
    assert.equal(1 + webp.readUIntLE(24, 3), width, src);
  }
  const art = readFileSync(new URL('../instruments/bass4-anatomy.svg', import.meta.url), 'utf8');
  for (const id of ['bo-body', 'bo-head', 'bo-fb', 'bass-strings', 'bass-nut'])
    assert.match(art, new RegExp(`id="${id}"`));
  assert.doesNotMatch(art, /squier|fender|j-bass/i);
});

test('Une bonne réponse rappelle le terme et sa description ; les éléments nommés ont un titre', () => {
  const course = gd01('bass4');
  course.pages.forEach((page, index) => {
    if (page.visual !== 'anatomy') return;
    for (let variant = 0; variant < 4; variant++) {
      const p = coursePage(course, { index, variants: { [page.id]: variant } }),
        r = anatomyRecall(p);
      assert.ok(r?.title && r?.text, `${page.id} #${variant}`);
    }
  });
  const p = coursePage(course, { index: 1, variants: { 'anatomy-part': 1 } });
  assert.equal(anatomyRecall(p).title, 'Le corps');
  for (const key of ['body', 'head', 'neck', 'string', 'cell', 'fret', 'nut', 'open', 'inlays'])
    assert.ok(TOUR_CAPTIONS[key].title, key);
  assert.equal(TOUR_CAPTIONS.inlays.title, 'Les repères de touche');
  assert.match(TOUR_CAPTIONS.open.text, /case 0/);
  assert.match(TOUR_CAPTIONS.twelve.text, /^Ce repère de touche a deux points/);
  // Typographie française : jamais de retour à la ligne avant « : », « ! », « ? » ou « ».
  for (const [key, c] of Object.entries(TOUR_CAPTIONS))
    assert.doesNotMatch(`${c.title || ''} ${c.text}`, / [:!?»]|« /, key);
});

test('Le format de la scène est large, pour laisser la hauteur aux explications sur téléphone', () => {
  assert.ok(VIEW.width / VIEW.height >= 2.4);
  const html = anatomyMarkup({ id: 'anatomy-tour', visual: 'anatomy-tour', anatomy: {} });
  // Pause et ×2 : deux boutons ronds côte à côte ; ×2 est une bascule.
  assert.match(html, /class="icon-button accent" data-anatomy-action="pause"/);
  assert.match(
    html,
    /class="icon-button accent anatomy-speed" data-anatomy-speed aria-pressed="false"/,
  );
  // « Passer » et « Revoir » vivent dans la barre de navigation, symbole à droite du texte.
  assert.doesNotMatch(html, /data-anatomy-action="skip"/);
  assert.match(anatomyNavigation(false), /data-anatomy-nav="skip">Passer l’animation<svg/);
  assert.match(anatomyNavigation(true), /data-anatomy-nav="replay">Revoir l’animation<svg/);
});

test('Les repères de touche : un cadrage sur les cases 3 à 9, une description qui les nomme', () => {
  for (const [x, y, , k] of GEOMETRY.inlays.filter(i => [3, 5, 7, 9].includes(i[3]))) {
    assert.ok(inside(FRAMES.inlays, x, y), `repère ${k}`);
    assert.ok(inside(FRAMES.inlays, cellX(k), neckTop(cellX(k)) - 10), `numéro ${k}`);
  }
  assert.match(TOUR_CAPTIONS.inlays.text, /3, 5, 7 et 9/);
});

test('Questions de la basse : ni surtitre ni consigne superflue, et la consigne ne change pas d’un exemple à l’autre', () => {
  const course = gd01('bass4');
  assert.equal(course.pages[0].text, '');
  course.pages.forEach((page, index) => {
    if (page.visual !== 'anatomy') return;
    assert.doesNotMatch(page.text, /Touchez/);
    const next = coursePage(course, { index, variants: { [page.id]: 1 } });
    assert.equal(next.text, page.text, page.id);
  });
  const quiz = anatomyMarkup({ ...course.pages[2], variant: 1 });
  assert.match(quiz, /data-anatomy-variant="1"/, 'nouvel exemple affiché sans re-zoom');
});
