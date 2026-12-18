import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INSTRUMENTS, makeProfile } from '../core.js';
import { betaCatalog } from '../beta-catalog.js';
import { betaCourses, coursePage } from '../beta-courses.js';
import {
  VIEW,
  anatomyMarkup,
  anatomyNavigation,
  anatomyRecall,
  anatomyTarget,
  fit,
  fitRotated,
  mixCamera,
  prepareInstrument,
  readTime,
  TOURS,
} from '../anatomy-engine.js';
import { anatomyInstrument, hasAnatomy } from '../anatomy-instruments.js';

// Instruments dessinés : identifiants des parties du dessin, repères de touche attendus.
const DRAWN = {
  bass4: {
    ids: ['bo-body', 'bo-head', 'bo-fb', 'bass-strings', 'bass-nut'],
    inlays: [3, 5, 7, 9, 12, 15, 17, 19],
  },
  guitar6: {
    ids: ['ia-body', 'ia-head', 'ia-fb', 'ia-strings', 'ia-nut'],
    inlays: [3, 5, 7, 9, 12, 15, 17, 19, 21],
  },
  bass5: {
    ids: ['ia-body', 'ia-head', 'ia-fb', 'ia-strings', 'ia-nut'],
    inlays: [3, 5, 7, 9, 12, 15, 17, 19, 21],
  },
  bass6: {
    ids: ['ia-body', 'ia-head', 'ia-head-face', 'ia-fb', 'ia-strings', 'ia-nut'],
    inlays: [3, 5, 7, 9, 12, 15, 17, 19, 21, 24],
  },
  guitar7: {
    ids: ['ia-body', 'ia-head', 'ia-fb', 'ia-strings', 'ia-nut'],
    inlays: [3, 5, 7, 9, 12, 15, 17, 19, 21],
  },
  guitar8: {
    ids: ['ia-body', 'ia-headpiece', 'ia-fb', 'ia-strings', 'ia-nut'],
    inlays: [3, 5, 7, 9, 12, 15, 17, 19, 21, 24],
  },
};
const IDS = Object.keys(DRAWN);
const course = id => {
  const p = makeProfile(id);
  return betaCourses(p, betaCatalog(p)).get('gd-01');
};
const inside = ([x0, y0, x1, y1], x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('Les instruments dessinés commencent « Votre instrument » par la visite animée ; les autres gardent leur cours', () => {
  for (const id of IDS) {
    assert.ok(hasAnatomy(id), id);
    const c = course(id);
    assert.equal(c.pages[0].visual, 'anatomy-tour', id);
    assert.equal(c.pages[0].text, '', id);
    assert.ok(!c.pages[0].quiz, id);
    // Les anciennes pages « à vide » (mini-manches) sont retirées : la visite enseigne la case 0.
    assert.ok(
      c.pages.every(p => p.visual?.startsWith('anatomy')),
      id,
    );
  }
  // Instruments proposés sans visite dessinée (aucun depuis la guitare 8 cordes).
  for (const id of INSTRUMENTS.map(i => i.id).filter(id => !IDS.includes(id))) {
    assert.ok(!hasAnatomy(id), id);
    const other = course(id);
    assert.equal(other.pages[0].id, 'element-neck', id);
    assert.ok(!other.pages.some(p => p.visual?.startsWith('anatomy')), id);
  }
});

test('Chaque question garde une réponse proposée et un élément réel, sur plusieurs essais', () => {
  for (const id of IDS) {
    const c = course(id),
      n = anatomyInstrument(id).strings;
    c.pages.forEach((page, index) => {
      if (page.visual !== 'anatomy') return;
      for (let variant = 0; variant < 8; variant++) {
        const p = coursePage(c, { index, variants: { [page.id]: variant } }),
          t = anatomyTarget(p),
          where = `${id} ${page.id} #${variant}`;
        assert.ok(
          p.quiz.choices.some(ch => ch.value === p.quiz.answer),
          where,
        );
        if (t.kind === 'part') assert.equal(p.quiz.answer, t.value, where);
        if (t.kind === 'string') assert.ok(t.value >= 1 && t.value <= n, where);
        if (t.kind === 'cell' || t.kind === 'fret') assert.ok(t.value >= 1 && t.value <= 5, where);
        if (page.id === 'anatomy-string-number') assert.equal(p.quiz.answer, 's' + t.value, where);
        if (page.id === 'anatomy-cell-number') assert.equal(p.quiz.answer, 'c' + t.value, where);
        // Une mauvaise réponse montre un autre exemple : la cible change quand il en existe plusieurs.
        if (variant % (page.anatomy.values?.length || 1))
          assert.notDeepEqual(t, anatomyTarget(coursePage(c, { index, variants: {} })), where);
      }
      if (page.id === 'anatomy-string-number')
        assert.equal(page.quiz.choices.length, n, `${id} : un choix par corde`);
    });
  }
});

test('La géométrie relevée est cohérente : cases et numéros entre les frettes, corde 1 la plus aiguë', () => {
  for (const id of IDS) {
    const I = anatomyInstrument(id),
      x = I.nut[0];
    for (let k = 1; k < I.frets.length; k++) assert.ok(I.fretX(k) < I.fretX(k - 1), id);
    // Les écarts entre frettes diminuent vers le corps (à 5 % près : relevé sur photo).
    for (let k = 2; k <= 12; k++)
      assert.ok(
        I.fretX(k - 1) - I.fretX(k) < (I.fretX(k - 2) - I.fretX(k - 1)) * 1.05,
        `${id} frette ${k}`,
      );
    for (let k = 1; k <= 12; k++) assert.ok(I.cellX(k) < I.fretX(k - 1) && I.cellX(k) > I.fretX(k));
    // Corde 1 : plus grand y sur la photo, donc en haut après la rotation de 180°.
    for (let k = 1; k < I.strings; k++) assert.ok(I.stringY(k, x) > I.stringY(k + 1, x), id);
    for (let k = 1; k <= I.strings; k++)
      assert.ok(I.stringY(k, x) > I.neckTop(x) && I.stringY(k, x) < I.neckBottom(x), id);
    const inlayFrets = [...new Set(I.inlays.map(i => i[3]))].sort((a, b) => a - b);
    assert.deepEqual(inlayFrets, DRAWN[id].inlays, id);
    assert.equal(I.inlays.filter(i => i[3] === 12).length, 2, id);
    // Frette à la hauteur du repère : interpolée entre ses deux bords (frettes en éventail).
    const fretAt = (k, x, y) => {
      const t = (y - I.neckTop(x)) / (I.neckBottom(x) - I.neckTop(x));
      return I.fretX(k) + (I.fretX(k, 1) - I.fretX(k)) * t;
    };
    for (const [ix, iy, , f] of I.inlays)
      assert.ok(ix < fretAt(f - 1, ix, iy) && ix > fretAt(f, ix, iy), `${id} repère ${f}`);
  }
});

test('Champs facultatifs : sillet oblique (nutLine) et un pontet par corde', () => {
  const I = anatomyInstrument('guitar6');
  assert.equal(I.nutAt(3), I.nut[1]);
  assert.equal(I.bridgeAt(3), I.bridge);
  // Instrument fictif à frette zéro oblique et pontets décalés.
  const skew = prepareInstrument({
    ...I,
    id: 'test',
    nutLine: [900, 920],
    bridge: [150, 152, 154, 156, 158, 160],
  });
  assert.equal(skew.fretX(0), 900);
  assert.equal(skew.fretX(0, 1), 920);
  // Corde du haut sur la photo (la grave) plus près de x = 900, la plus aiguë plus près de 920.
  assert.ok(skew.nutAt(6) > 900 && skew.nutAt(6) < skew.nutAt(1) && skew.nutAt(1) < 920);
  assert.equal(skew.bridgeAt(6), 150);
  assert.equal(skew.bridgeAt(1), 160);
});

test('Les cadrages montrent ce qu’ils annoncent, et l’instrument reste entier pendant la rotation', () => {
  for (const id of IDS) {
    const I = anatomyInstrument(id),
      F = I.frames,
      nut = I.nut[1];
    assert.ok(inside(F.zoom3, nut, I.neckTop(nut)), id);
    assert.ok(inside(F.zoom3, I.fretX(3), I.neckBottom(I.fretX(3))), id);
    assert.ok(!inside(F.zoom3, I.fretX(4), I.neckTop(I.fretX(4))), id);
    assert.ok(inside(F.start, I.fretX(5), I.neckTop(I.fretX(5))), id);
    assert.ok(
      inside(F.start, I.cellX(5), I.neckTop(I.cellX(5)) - 12),
      `${id} : numéro de la case 5`,
    );
    assert.ok(inside(F.start, nut + 40, I.stringY(1, nut)), `${id} : numéros de corde`);
    for (const [x, y] of I.inlays.filter(i => i[3] === 12)) assert.ok(inside(F.twelve, x, y), id);
    for (const [x, y, , k] of I.inlays.filter(i => [3, 5, 7, 9].includes(i[3]))) {
      assert.ok(inside(F.inlays, x, y), `${id} repère ${k}`);
      assert.ok(inside(F.inlays, I.cellX(k), I.neckTop(I.cellX(k)) - 10), `${id} numéro ${k}`);
    }
    assert.ok(Math.abs(fitRotated(I.bounds, 180) - fitRotated(I.bounds, 0)) < 1e-9, id);
    for (let r = 0; r <= 180; r += 15)
      assert.ok(fitRotated(I.bounds, r) <= fitRotated(I.bounds, 0) + 1e-9, id);
    const a = fit(F.full),
      b = fit(F.zoom3),
      mid = mixCamera(a, b, 0.5);
    assert.ok(
      Math.abs(mid.z - Math.sqrt(a.z * b.z)) < 1e-9,
      'zoom interpolé en échelle logarithmique',
    );
  }
});

test('La scène appartient au script entre deux rendus et chaque dessin est livré hors ligne', () => {
  const html = anatomyMarkup({
    id: 'anatomy-cell',
    visual: 'anatomy',
    anatomy: { instrument: 'guitar6', frame: 'start', kind: 'cell', values: [2] },
  });
  assert.match(html, /data-children-owned/);
  assert.match(html, /data-view-key="anatomy-anatomy-cell-0"/);
  assert.match(html, /data-anatomy-instrument="guitar6"/);
  // Trois couches : dessin vectoriel, image peinte dans un canvas, surbrillances (seule lue).
  assert.match(
    html,
    /<svg class="anatomy-svg anatomy-art-svg"[^>]*aria-hidden="true">.*<canvas class="anatomy-raster" aria-hidden="true"><\/canvas><svg class="anatomy-svg anatomy-fx"[^>]*role="img"/,
  );
  for (const file of ['anatomy-engine.js', 'anatomy-instruments.js'])
    assert.ok(sw.includes(`'./${file}'`), file);
  assert.doesNotMatch(sw, /bass-anatomy\.js/);
  for (const id of IDS) {
    const I = anatomyInstrument(id);
    assert.ok(sw.includes(`'./anatomy-${id}.js'`), id);
    assert.ok(sw.includes(`'${I.art}'`), I.art);
    // Images pré-calculées : listées pour le mode hors ligne, à la largeur annoncée.
    for (const { width, src } of I.rasters) {
      assert.ok(sw.includes(`'${src}'`), src);
      const webp = readFileSync(new URL('../' + src.slice(2), import.meta.url));
      assert.equal(webp.toString('ascii', 8, 12), 'WEBP', src);
      assert.equal(webp.toString('ascii', 12, 16), 'VP8X', `${src} : avec transparence`);
      assert.equal(1 + webp.readUIntLE(24, 3), width, src);
    }
    const art = readFileSync(new URL('../' + I.art.slice(2), import.meta.url), 'utf8');
    for (const part of DRAWN[id].ids)
      assert.match(art, new RegExp(`id="${part}"`), `${id} ${part}`);
    for (const part of Object.values(I.parts)) assert.match(art, new RegExp(`id="${part}"`));
    assert.doesNotMatch(art, /squier|fender|strat|j-bass/i, id);
  }
});

test('Une bonne réponse rappelle le terme et sa description ; les légendes suivent la typographie française', () => {
  for (const id of IDS) {
    const c = course(id),
      C = anatomyInstrument(id).captions;
    c.pages.forEach((page, index) => {
      if (page.visual !== 'anatomy') return;
      for (let variant = 0; variant < 4; variant++) {
        const p = coursePage(c, { index, variants: { [page.id]: variant } }),
          r = anatomyRecall(p);
        assert.ok(r?.title && r?.text, `${id} ${page.id} #${variant}`);
      }
    });
    const part = c.pages.findIndex(p => p.id === 'anatomy-part'),
      bodyVariant = c.pages[part].anatomy.values.indexOf('body'),
      body = coursePage(c, { index: part, variants: { 'anatomy-part': bodyVariant } });
    assert.equal(anatomyRecall(body).title, 'Le corps', id);
    for (const key of ['body', 'head', 'neck', 'string', 'cell', 'fret', 'nut', 'open', 'inlays'])
      assert.ok(C[key].title, `${id} ${key}`);
    assert.match(C.open.text, /case 0/);
    assert.match(C.twelve.text, /^Ce repère de touche a deux points/);
    assert.match(C.inlays.text, /3, 5, 7 et 9/);
    assert.match(C.string.text, new RegExp(`en a ${anatomyInstrument(id).strings}\\.`));
    // Jamais de retour à la ligne avant « : », « ! », « ? » ou « ».
    for (const [key, cap] of Object.entries(C))
      assert.doesNotMatch(`${cap.title || ''} ${cap.text}`, / [:!?»]|« /, `${id} ${key}`);
  }
});

test('Le format de la scène est large (2,39:1), pour laisser la hauteur aux explications sur téléphone', () => {
  assert.ok(Math.abs(VIEW.width / VIEW.height - 2.39) < 0.01);
  const html = anatomyMarkup({ id: 'anatomy-tour', visual: 'anatomy-tour', anatomy: {} });
  // Pause et ×2 : deux boutons ronds côte à côte ; ×2 est une bascule.
  assert.match(html, /class="icon-button" data-anatomy-action="pause"/);
  assert.match(html, /class="icon-button anatomy-speed" data-anatomy-speed aria-pressed="false"/);
  // « Passer » et « Revoir » vivent dans la barre de navigation, symbole à droite du texte.
  assert.doesNotMatch(html, /data-anatomy-action="skip"/);
  assert.match(anatomyNavigation(false), /data-anatomy-nav="skip">Passer l’animation<svg/);
  assert.match(anatomyNavigation(true), /data-anatomy-nav="replay">Revoir l’animation<svg/);
});

test('Questions : la consigne ne change pas d’un exemple à l’autre, et un nouvel exemple ne re-zoome pas', () => {
  for (const id of IDS) {
    const c = course(id);
    c.pages.forEach((page, index) => {
      if (page.visual !== 'anatomy') return;
      assert.doesNotMatch(page.text, /Touchez/);
      const next = coursePage(c, { index, variants: { [page.id]: 1 } });
      assert.equal(next.text, page.text, `${id} ${page.id}`);
    });
    const quiz = anatomyMarkup({ ...c.pages[2], variant: 1 });
    assert.match(quiz, /data-anatomy-variant="1"/, 'nouvel exemple affiché sans re-zoom');
  }
});

test('« Où poser les doigts » (gd-02) : chaque étape a sa légende, quatre questions avec aide et exemples', () => {
  for (const { id } of INSTRUMENTS) {
    const profile = makeProfile(id),
      course = betaCourses(profile, betaCatalog(profile)).get('gd-02'),
      [tour, ...questions] = course.pages,
      lines = prepareInstrument(anatomyInstrument(id)).captions.fingers;
    assert.equal(tour.visual, 'anatomy-tour', id);
    assert.equal(tour.anatomy.tour, 'fingers', id);
    for (const step of TOURS.fingers)
      assert.ok(lines[step.caption || step.show], `${id} ${step.show}`);
    assert.equal(questions.length, 4, id);
    for (const q of questions) {
      assert.ok(q.anatomy.help && q.anatomy.examples.length >= 2, `${id} ${q.id}`);
      q.anatomy.examples.forEach((_, variant) => {
        const p = coursePage(course, {
          index: course.pages.indexOf(q),
          variants: { [q.id]: variant },
        });
        assert.ok(
          p.quiz.choices.some(o => o.value === p.quiz.answer),
          `${id} ${q.id} exemple ${variant}`,
        );
      });
    }
  }
});

test('chaque texte d’animation reste 200 ms par mot, titre compris (règle du 18 déc. 2026)', () => {
  assert.equal(readTime({ title: 'Une case', text: 'L’espace entre deux frettes.' }), 6 * 200);
  // Ponctuation isolée et marques de mot nouveau ne comptent pas ; l’apostrophe lie le mot.
  assert.equal(readTime('Puis la case : 1, 2, 3, on compte depuis le **sillet**.'), 11 * 200);
  assert.equal(readTime('Plus loin\u00a0sur le manche…'), 5 * 200);
  assert.equal(readTime(null), 0);
});
