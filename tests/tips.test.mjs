// Astuces contextuelles (validées par Clément le 15 déc. 2026) : budget, mémoire, termes
// touchables, signal « près de la cible », couleurs dans les quatre apparences.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIP_BUDGET, TIPS, TERMS, termify, tipAllowed, tipDue, nearMiss } from '../tips.js';
import { GuidanceQueue } from '../guidance.js';
import { initialState, preferences } from '../state.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T0 = 1_000_000_000;

test('Budget : une astuce par écran, trois par séance, 90 s entre deux', () => {
  assert.equal(tipAllowed([], 'pilot', T0), true);
  const one = [{ id: 'tip:a', screen: 'pilot', at: T0 }];
  assert.equal(tipAllowed(one, 'pilot', T0 + 200_000), false, 'déjà une sur cet écran');
  assert.equal(tipAllowed(one, 'home', T0 + TIP_BUDGET.gapMs - 1), false, 'moins de 90 s');
  assert.equal(tipAllowed(one, 'home', T0 + TIP_BUDGET.gapMs), true);
  const three = ['home', 'pilot', 'arcade'].map((screen, i) => ({ screen, at: T0 + i * 1e6 }));
  assert.equal(tipAllowed(three, 'progress', T0 + 1e8), false, 'trois dans la séance');
});

test('Budget : silence de 7 jours et aucune astuce après la visite', () => {
  assert.equal(tipAllowed([], 'home', T0, { quietUntil: T0 + 1 }), false);
  assert.equal(tipAllowed([], 'home', T0 + 1, { quietUntil: T0 + 1 }), true);
  assert.equal(tipAllowed([], 'home', T0, { tourRan: true }), false);
  assert.equal(TIP_BUDGET.quietDays, 7);
});

test('Mémoire : une astuce revient après une nouvelle version, jamais après une réponse', () => {
  const hotspot = TIPS['tip:accidentals'],
    hint = TIPS['tip:position-buttons'];
  assert.equal(tipDue(undefined, hotspot), true);
  assert.equal(tipDue({ v: 1, how: 'read' }, hotspot), false);
  assert.equal(tipDue({ v: 1, how: 'acted' }, hint), false);
  assert.equal(tipDue({ v: 0, how: 'read' }, hotspot), true, 'version plus récente');
  // Une balise ignorée reste trois visites ; une bulle montrée une fois ne revient pas.
  assert.equal(tipDue({ v: 1, n: 2 }, hotspot), true);
  assert.equal(tipDue({ v: 1, n: TIP_BUDGET.hotspotVisits }, hotspot), false);
  assert.equal(tipDue({ v: 1, n: 1 }, hint), false);
});

test('Registre : identifiants préfixés, ancres et textes courts', () => {
  for (const [id, tip] of Object.entries(TIPS)) {
    assert.match(id, /^tip:[a-z-]+$/);
    assert.ok(['hotspot', 'hint'].includes(tip.form), id);
    assert.ok(tip.anchor && tip.title && tip.text && tip.v >= 1, id);
    assert.ok(tip.text.length <= 110, `${id} : une phrase courte`);
  }
  assert.equal(TIPS['tip:explorer'].anchor, '[data-guide="nav-explorer"]');
});

test('Termes : seule la première occurrence devient touchable, soulignée tant que non lue', () => {
  const html = termify('Un exercice final, puis un autre exercice final et un récapitulatif.');
  assert.equal(html.match(/data-term="exercice-final"/g).length, 1);
  assert.match(
    html,
    /<button type="button" class="term" data-term="recapitulatif"[^>]*>récapitulatif<\/button>/,
  );
  assert.match(
    termify('Exercices finals', () => true),
    /class="term is-known"/,
  );
  assert.equal(termify('Aucun terme ici.'), 'Aucun terme ici.');
  for (const term of Object.values(TERMS)) assert.ok(term.title && term.text && term.v >= 1);
  const glossary = read('docs/GLOSSAIRE.md').toLowerCase();
  for (const term of Object.values(TERMS))
    assert.ok(glossary.includes(term.title.toLowerCase()), `${term.title} au glossaire`);
});

test('Près de la cible : une corde ou une case d’écart, pas la cible ni plus loin', () => {
  const t = { string: 2, fret: 5 };
  assert.equal(nearMiss(t, { string: 2, fret: 5 }), false);
  assert.equal(nearMiss(t, { string: 2, fret: 6 }), true);
  assert.equal(nearMiss(t, { string: 3, fret: 4 }), true);
  assert.equal(nearMiss(t, { string: 2, fret: 7 }), false);
  assert.equal(nearMiss(t, { string: 4, fret: 5 }), false);
  assert.equal(nearMiss(null, t), false);
});

test('File commune : une astuce peut porter son propre moment (when) et passe par le budget', () => {
  let allowed = true,
    shown = [];
  const q = new GuidanceQueue({ canShow: () => false, budget: { tip: () => allowed } });
  q.request({ id: 'tip:a', kind: 'tip', when: () => true, show: done => shown.push(['a', done]) });
  assert.deepEqual(
    shown.map(s => s[0]),
    ['a'],
    'when() remplace canShow()',
  );
  shown[0][1]();
  allowed = false;
  q.request({ id: 'tip:b', kind: 'tip', when: () => true, show: () => shown.push(['b']) });
  assert.equal(shown.length, 1, 'budget épuisé');
  q.request({ id: 'tip:c', kind: 'tip', show: () => shown.push(['c']) });
  assert.equal(shown.length, 1, 'sans when(), canShow() décide');
});

test('Interrupteur « Astuces » activé par défaut et conservé', () => {
  assert.equal(initialState().tips, true);
  assert.equal(preferences({ tips: false }).tips, false);
});

// Lisibilité dans les quatre apparences (règle de Clément du 14 déc. 2026).
const MODES = ['light', 'dark', 'accessible', 'paper'];
const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;
function tokens(mode) {
  const css = read('tokens.css').replace(/\/\*[\s\S]*?\*\//g, ''),
    vars = {};
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const hit = sel
      .split(',')
      .map(s => s.trim())
      .some(s => s === ':root' || s === `:root[data-theme='${mode}']`);
    if (hit) for (const [, k, v] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[k] = v.trim();
  }
  return vars;
}
const lum = hex => {
  const h = hex.slice(1),
    f = h.length === 3 ? [...h].map(c => c + c) : h.match(/../g);
  return f
    .map(x => parseInt(x, 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('Bulle et pastille lisibles dans chaque apparence', () => {
  for (const mode of MODES) {
    const v = tokens(mode);
    const hex = k => v[k]?.match(HEX)?.at(-1);
    for (const k of [
      '--guide-bubble',
      '--guide-bubble-ink',
      '--guide-bubble-muted',
      '--guide-badge',
      '--guide-badge-ink',
    ])
      assert.ok(hex(k), `${mode} : ${k} défini en couleur pleine`);
    assert.ok(
      contrast(hex('--guide-bubble'), hex('--guide-bubble-ink')) >= 7,
      `${mode} : texte de bulle`,
    );
    assert.ok(
      contrast(hex('--guide-bubble'), hex('--guide-bubble-muted')) >= 4.5,
      `${mode} : texte secondaire`,
    );
    assert.ok(
      contrast(hex('--guide-badge'), hex('--guide-badge-ink')) >= 4.5,
      `${mode} : pastille`,
    );
  }
});

test('Papier : astuces sans couleur', () => {
  const v = tokens('paper');
  for (const [k, val] of Object.entries(v))
    if (k.startsWith('--guide-'))
      for (const h of val.match(HEX) || []) {
        const f = h.length === 4 ? [...h.slice(1)].map(c => c + c) : h.slice(1).match(/../g);
        assert.ok(new Set(f).size === 1, `${k} : ${h} doit être un gris`);
      }
  assert.doesNotMatch(read('tips.css'), HEX, 'aucune couleur en dur dans tips.css');
});
