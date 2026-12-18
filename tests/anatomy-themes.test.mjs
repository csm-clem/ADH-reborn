// Modes d'apparence des visites animées (règle de Clément du 14 déc. 2026, docs/ANIMATIONS.md
// « Modes d'apparence ») : chaque mode définit ses couleurs, lisibles, et aucune n'est en dur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const MODES = ['light', 'dark', 'accessible', 'paper'];
const KEYS = ['hl', 'hl-line', 'halo', 'term', 'stage', 'art-filter', 'bar', 'bar-track', 'veil'];
const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi;

/** Variables de tokens.css vues par un mode : blocs :root puis :root[data-theme], dans l'ordre. */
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
const rgb = hex => {
  const h = hex.slice(1),
    f = h.length === 3 ? [...h].map(c => c + c) : h.match(/../g);
  return f.map(x => parseInt(x, 16));
};
const lum = hex =>
  rgb(hex)
    .map(c => c / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const solid = v => v.match(HEX)?.at(-1);

test('chaque mode définit toutes les couleurs de la scène', () => {
  for (const mode of MODES) {
    const t = tokens(mode);
    for (const k of KEYS) assert.ok(t[`--anatomy-${k}`], `${mode} : --anatomy-${k}`);
    if (t['--anatomy-hl'].includes('url(#'))
      for (const k of ['hl-from', 'hl-to'])
        assert.ok(t[`--anatomy-${k}`], `${mode} : --anatomy-${k}`);
  }
});

test('titres et pastilles lisibles dans chaque mode', () => {
  for (const mode of MODES) {
    const t = tokens(mode),
      term = contrast(t['--anatomy-term'], t['--bg']),
      chip = contrast(t['--anatomy-halo'], solid(t['--anatomy-chip'] || t['--anatomy-hl-line']));
    assert.ok(term >= 4.5, `${mode} : titre ${term.toFixed(2)}:1 sur ${t['--bg']}`);
    assert.ok(chip >= 3, `${mode} : chiffre des pastilles ${chip.toFixed(2)}:1`);
  }
});

test('Papier : aucune couleur, instrument en gris', () => {
  const t = tokens('paper');
  assert.equal(t['--anatomy-art-filter'], 'grayscale(1)');
  for (const [k, v] of Object.entries(t).filter(([k]) => k.startsWith('--anatomy-')))
    for (const hex of v.match(HEX) || []) {
      const [r, g, b] = rgb(hex);
      assert.ok(r === g && g === b, `${k} : ${hex} n'est pas un gris`);
    }
});

test('aucune couleur en dur dans les animations', () => {
  for (const f of readdirSync(new URL('..', import.meta.url)).filter(f =>
    /^anatomy-.*\.js$/.test(f),
  )) {
    // Seul le masque du contour écarté (noir/blanc techniques) a le droit d'en contenir.
    const found = (read(f).match(HEX) || []).filter(h => !/^#(?:fff|000)$/i.test(h));
    assert.deepEqual(found, [], f);
  }
  const css = read('beta.css');
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (sel.includes('anatomy')) assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b|rgba?\(/i, sel.trim());
});
