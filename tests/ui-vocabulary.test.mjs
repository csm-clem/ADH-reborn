import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Règles d'écriture de docs/ECRITURE.md : mots internes du GDD, synonymes de « position »
// et tutoiement interdits dans le texte affiché. Hors périmètre : journaux des versions publiées (texte d'époque),
// planches de conception des animations, messages d'erreur internes et noms de classes CSS.
const HISTORY = new Set([
  'release-history.js',
  'changelog.js',
  'music-audit.js',
  'launch-motion.js',
  'result-motion.js',
]);
const RULES = [
  [
    'mot interne du GDD',
    /(?<!\p{L})(bilans?|couverture|couvrir|familles?|contrats?|synthèses?|périmètres?|fluidité)(?!\p{L})/iu,
  ],
  [
    '« position » est le terme officiel',
    /(?<!\p{L})(emplacements?|croisements?|coordonnées)(?!\p{L})/iu,
  ],
  [
    '« position » est le terme officiel',
    /(?<!\p{L})(une|cette|sa|ses|leurs?|deux|plusieurs|chaque) places?(?!\p{L})/iu,
  ],
  [
    '« repère » désigne seulement le repère du manche',
    /(?<!\p{L})(vos|mes|nos) repères(?!\p{L})/iu,
  ],
  ['vouvoiement', /(^|[«"'`>.!?:]\s*)(Tu|Essaie|Cherche|Vise|Choisis|Regarde)\s/u],
];
// « toutes ses places » de l'accueil (onboarding.js) : la ligne est réécrite par la PR 12 ouverte.
// À corriger, puis retirer cette exception, une fois la PR 12 fusionnée.
const PENDING = new Set(['onboarding.js « ses places »']);
const source = file =>
  readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/new Error\([^)]*\)/g, '')
    .replace(/class="[^"]*"/g, '');

test('Le texte affiché respecte le lexique et le vouvoiement', () => {
  const files = readdirSync(new URL('..', import.meta.url)).filter(
    f => f.endsWith('.js') && !HISTORY.has(f),
  );
  const found = [];
  for (const file of files)
    source(file)
      .split('\n')
      .forEach((line, i) => {
        for (const [rule, re] of RULES) {
          const m = line.match(re);
          if (m && !PENDING.has(`${file} « ${m[0].trim()} »`))
            found.push(`${file}:${i + 1} ${rule} : « ${m[0].trim()} »`);
        }
      });
  assert.deepEqual(found, []);
});
