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
  // Décision de Clément (15 déc. 2026) : formulation abstraite, retirée partout.
  ['formulation abstraite', /dans les deux sens/iu],
  ['vouvoiement', /(^|[«"'`>.!?:]\s*)(Tu|Essaie|Cherche|Vise|Choisis|Regarde)\s/u],
];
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
          if (m) found.push(`${file}:${i + 1} ${rule} : « ${m[0].trim()} »`);
        }
      });
  assert.deepEqual(found, []);
});

// Longueur des textes (docs/ECRITURE.md, règles 3 et 5 ; critère V1-13, csm-clem/dft-roadmap#13) :
// une consigne (phrase à l'impératif) tient en 12 mots au plus, et une phrase affichée pendant le jeu
// en 14 mots au plus. Les fragments `${…}` comptent pour un mot. Hors périmètre : les pages de cours
// (beta-courses.js, COURSE_TEXT) et le guide des altérations des Réglages (spelling-guide.js), textes d'explication.
const GAME = new Set([
  'pilot-ui.js',
  'pilot.js',
  'learning-help.js',
  'exercise-tutorial.js',
  'arcade-ui.js',
  'arcade-rules.js',
  'discovery-feedback.js',
  'game-hud.js',
  'tips.js',
]);
const words = s => s.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
// Verbe en -ez à l'impératif : pas « vous avez », « vous la réussissez », ni « chez » ou « assez ».
const imperative = s =>
  /(?<!vous (?:(?:la|le|les|l’|en|y|me|nous) ?)?|\p{L})(?!chez|assez)\p{L}+ez(?!\p{L})/iu.test(s);
// Légendes des cours animés (bloc `fingers` des légendes du moteur) : textes de cours, hors
// périmètre comme beta-courses.js. Les légendes de la visite de l'instrument restent vérifiées.
const COURSE_TEXT = { 'anatomy-engine.js': /\n {6}fingers: \{[\s\S]*?\n {6}\},\n/ };
const sentencesOf = file => {
  let src = source(file).replace(COURSE_TEXT[file] || /$^/, '\n');
  for (let k = 0; k < 6; k++) src = src.replace(/\$\{[^{}`]*\}/g, 'X');
  // Gabarits imbriqués : chaque morceau entre deux accents graves est lu, quelle que soit sa parité.
  const pieces = [
    ...(src.match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g) || []).map(l => l.slice(1, -1)),
    ...src.split('`').slice(1),
  ];
  return pieces
    .flatMap(l => l.replace(/<[^>]*>/g, '\n').split('\n'))
    .flatMap(seg => seg.split(/(?<=[.!?])\s+/))
    .map(s => s.trim())
    .filter(
      s =>
        /\p{Lu}/u.test(s[0] || '') &&
        /\p{Ll}{3,} \p{L}/u.test(s) &&
        !/[{}]|=>|[=!]==|\b(const|return|this)\b|\w\.\w+\(/.test(s),
    );
};
const textLengthIssues = files =>
  files.flatMap(file =>
    sentencesOf(file)
      .filter(s => (imperative(s) && words(s) > 12) || (GAME.has(file) && words(s) > 14))
      .map(s => `${file} (${words(s)} mots) : « ${s} »`),
  );

test('Consignes en 12 mots au plus, phrases en jeu en 14 mots au plus', () => {
  const files = readdirSync(new URL('..', import.meta.url)).filter(
    f =>
      f.endsWith('.js') &&
      !HISTORY.has(f) &&
      !['beta-courses.js', 'spelling-guide.js', 'debug-mode.js', 'component-gallery.js'].includes(
        f,
      ),
  );
  assert.deepEqual(textLengthIssues(files), []);
});

test('Les consignes générées pour chaque exercice des 6 instruments restent courtes', async () => {
  const { INSTRUMENTS, makeProfile } = await import('../core.js');
  const { pilotPlan } = await import('../pilot.js');
  const { introductionFor } = await import('../learning-help.js');
  const questions = [{ mode: 'name' }, { mode: 'name', answerKind: 'pitch' }, { mode: 'find' }];
  const found = new Set();
  for (const { id } of INSTRUMENTS)
    for (const notation of ['international', 'latin']) {
      const profile = makeProfile(id);
      for (const m of pilotPlan(profile).modules) {
        const calls = [
          ['discovery', null, []],
          ...questions.flatMap(q => [
            ['practice', q, []],
            ['practice', q, ['mix-intro']],
          ]),
          ['motif', null, [], null],
          ['motif', null, [], {}],
        ];
        for (const [stage, q, seen, melody] of calls) {
          const help = introductionFor(
            m,
            stage,
            q,
            seen,
            '',
            melody ?? null,
            notation,
            profile.tuning.length,
          );
          for (const s of help ? help.text.split(/(?<=[.!?])\s+/) : [])
            if (words(s) > 14 || (imperative(s) && words(s) > 12))
              found.add(`${id} ${m.id} : « ${s} »`);
        }
      }
    }
  assert.deepEqual([...found], []);
});
