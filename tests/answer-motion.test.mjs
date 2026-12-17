// Écho des réponses (Clément, 17 déc. 2026) : l'Arcade et les boutons de « Retrouvez ! » reprennent
// l'écho des pastilles de « Nommez ! » ; une erreur tremble (charte, « Réponse à une question »).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeProfile } from '../core.js';
import { miniatureNeck } from '../neck-view.js';
import { ArcadeController } from '../arcade-ui.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const MODES = ['light', 'dark', 'accessible', 'paper'];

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
const lum = hex =>
  (hex.length === 4 ? [...hex.slice(1)].map(c => c + c) : hex.slice(1).match(/../g))
    .map(x => parseInt(x, 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('le rouge d’erreur reste lisible dans les quatre apparences', () => {
  for (const mode of MODES) {
    const t = tokens(mode),
      red = t['--note-wrong'];
    assert.match(red, /^#[0-9a-f]{6}$/i, mode);
    // Texte rouge de l'écho sur un bouton : seuil d'un texte.
    assert.ok(contrast(red, t['--surface']) >= 4.5, `${mode} : rouge sur bouton`);
    // Point rouge sur le manche : seuil d'un repère graphique ; son × : seuil d'un texte.
    assert.ok(contrast(red, t['--wood']) >= 3, `${mode} : rouge sur le bois`);
    assert.ok(contrast(red, t['--on-note']) >= 4.5, `${mode} : × sur le point rouge`);
  }
  // Studio nuit : un rouge franc, pas un rose qui se confond avec le blanc (Clément, 17 déc.).
  const dark = tokens('dark');
  assert.ok(
    contrast(dark['--note-wrong'], dark['--ink']) < 3,
    'le rouge nuit se distingue du blanc',
  );
});

test('une erreur tremble, puis s’efface ; rien ne bouge en mouvement réduit', () => {
  const css = read('interaction.css');
  for (const [echo, shake] of [
    ['wheel-echo', 'wheel-shake'],
    ['position-echo', 'position-shake'],
  ]) {
    const rule = css.match(new RegExp(`\\.${echo}\\.wrong \\{[^}]*animation:[^}]*\\}`))?.[0] || '';
    assert.match(rule, new RegExp(`${shake} 420ms`), echo);
    assert.match(rule, /var\(--echo-delay/, echo);
    assert.match(css, new RegExp(`@keyframes ${shake}`));
  }
  // Mouvement réduit : « tout devient instantané » (charte), par la règle globale de style.css.
  assert.match(
    read('style.css'),
    /@media \(prefers-reduced-motion: reduce\) \{\s*\* \{[^}]*animation: none !important/,
  );
});

test('l’écho d’un bouton de position ne double jamais son libellé', () => {
  const pilot = read('pilot-ui.js');
  assert.match(pilot, /class="position-echo \$\{c\}"[^`]*><\/span>`/);
  assert.equal((pilot.match(/this\.positionEchoes\(string, f\)/g) || []).length, 2);
  assert.doesNotMatch(
    read('interaction.css').match(/\.position-echo \{[^}]*\}/)[0],
    /color:|font:/,
  );
});

test('survol des réponses à la souris seulement : rien ne reste collé au doigt', () => {
  const plain = file =>
    read(file)
      .replace(/@media \(hover: hover\) and \(pointer: fine\) \{[\s\S]*?\n\}/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [file, sel] of [
    ['answer-wheel.css', '.answer-wheel button'],
    ['position-buttons.css', '.position-grid-row button'],
    ['beta.css', '.position-pad-button'],
  ])
    assert.ok(!plain(file).includes(sel + ':hover'), `${file} : ${sel}:hover hors souris`);
});

test('la pastille de l’Arcade entre comme celle de « Nommez ! » et peut porter un écho', () => {
  const svg = miniatureNeck(makeProfile('guitar6'), {
    points: [{ string: 5, fret: 3, midi: 43, key: 'arcade-point-7', className: 'pilot-marker' }],
    lastFret: 12,
    scrollable: true,
    realistic: true,
    overlay: (g, r) => `<g class="probe" data-r="${r}" data-x="${g.centers[3]}"></g>`,
  });
  assert.match(svg, /class="neck-point pilot-marker" data-view-key="arcade-point-7"/);
  assert.match(svg, /<g class="probe" data-r="\d/);
  assert.doesNotMatch(miniatureNeck(makeProfile('guitar6')), /data-view-key|probe/);
});

test('Arcade : vert sur la bonne réponse, rouge qui tremble sur la réponse donnée', () => {
  const profile = makeProfile('guitar6'),
    arcade = new ArcadeController({ getState: () => ({ profile, notation: 'latin' }) }),
    target = { string: 5, fret: 1, midi: 41 };
  arcade.addEffect({ correct: false, target, value: 4 });
  const right = arcade.wheelEchoes(5, 10, 20),
    wrong = arcade.wheelEchoes(4, 30, 40);
  assert.match(right, /class="wheel-echo " data-echo-id="arcade-echo-1"[^>]*animation-delay:/);
  assert.match(wrong, /class="wheel-echo wrong"[^>]*--echo-age:-?[\d.]+ms;--echo-delay:/);
  assert.equal(arcade.wheelEchoes(0, 0, 0), '');
  // Une erreur ne marque pas le manche : le point corrigé y est déjà, avec son nom.
  assert.equal(arcade.neckEchoes({ centers: [0, 10], ys: [0, 0, 0, 0, 0, 5] }, 8), '');
  arcade.addEffect({ correct: true, target, neck: 'reveal' });
  arcade.addEffect({ correct: true, target, value: 5 });
  const neck = arcade.neckEchoes({ centers: [0, 10], ys: [0, 0, 0, 0, 0, 5] }, 8);
  assert.match(neck, /echo-label/);
  assert.match(neck, /✓/);
  globalThis.cancelAnimationFrame ??= () => {};
  arcade.leave();
  assert.equal(arcade.effects.length, 0);
});
