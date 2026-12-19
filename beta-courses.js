import { noteName, pitchLabel, standardGuitar, ascendingTuning } from './core.js';
import { isNatural, positionKey } from './pilot.js';
import { anatomyInstrument, hasAnatomy } from './anatomy-instruments.js';

const NATURALS = [0, 2, 4, 5, 7, 9, 11];
const at = (profile, string, fret) => ({
  string,
  fret,
  midi: profile.tuning[string] + fret,
});
const choice = (answer, choices) => ({ kind: 'choice', answer, choices });
const option = (value, label) => ({ value, label });

const ELEMENTS = [
  option('string', 'Corde'),
  option('cell', 'Case'),
  option('fret', 'Frette'),
  option('nut', 'Sillet'),
];
/**
 * « Où poser les doigts » (Niveau 0, instruments dessinés) : animation sur le dessin, qui finit en
 * diagramme du manche, puis quatre questions sur ce diagramme. Scénario validé par Clément le
 * 17 déc. 2026. Après une erreur, la question revient sur l'exemple suivant (examples).
 */
function fingersPages(profile) {
  const instrument = profile.instrumentId,
    n = profile.tuning.length,
    k = v => Math.max(1, Math.min(n, v)),
    other = v => (v < n ? v + 1 : v - 1),
    place = (s, c) => `Corde ${s} · ${c ? 'case ' + c : 'à vide'}`,
    base = { instrument, kind: 'diagram', frame: 'start', tuning: profile.tuning };
  const page = (id, title, examples) => ({
    id,
    title,
    text: '',
    visual: 'anatomy',
    anatomy: { ...base, examples, ...examples[0].show },
    quiz: choice(examples[0].answer, examples[0].choices),
  });
  const example = (dots, answer, choices, good, help) => ({
    answer,
    choices,
    show: { dots, good, help },
  });
  const where = [
    [3, 2],
    [2, 4],
    [5, 1],
  ].map(([a, c]) => {
    const s = k(a),
      near = c < 5 ? c + 1 : c - 1;
    return example(
      [[s, c]],
      `${s}-${c}`,
      [
        option(`${s}-${c}`, place(s, c)),
        option(`${other(s)}-${c}`, place(other(s), c)),
        option(`${s}-${near}`, place(s, near)),
      ],
      'Exact : la corde d’abord, la case ensuite.',
      'Comptez la corde depuis le haut, puis la case depuis le sillet.',
    );
  });
  const open = [5, 3, 2].map(a => {
    const s = k(a);
    return example(
      [[s, 0]],
      'open',
      [
        option('open', `Corde ${s} à vide`),
        option('one', `Corde ${s} · case 1`),
        option('other', `Corde ${other(s)} à vide`),
      ],
      'Oui : c’est une note à vide. La corde vibre depuis le sillet, aucun doigt n’appuie.',
      'Sur le sillet, on n’appuie nulle part.',
    );
  });
  const kind = [
    [2, 1],
    [4, 0],
    [3, 3],
    [1, 0],
  ].map(([a, c]) =>
    example(
      [[k(a), c]],
      c ? 'fretted' : 'open',
      [option('open', 'À vide'), option('fretted', 'Frettée')],
      c
        ? `Un doigt appuie sur la case ${c}, c’est donc une note frettée.`
        : 'À vide : la pastille est sur le sillet, aucun doigt.',
      'Un doigt sur une case : la note est frettée.',
    ),
  );
  const pitch = [
    [3, 1, 4],
    [3, 4, 1],
    [2, 2, 5],
  ].map(([a, c1, c2]) => {
    const higher = c2 > c1 ? '2' : '1';
    return example(
      [
        [k(a), c1, '1'],
        [k(a), c2, '2'],
      ],
      higher,
      [option('1', 'Pastille 1'), option('2', 'Pastille 2')],
      `La ${higher} : plus loin du sillet, plus aiguë.`,
      'Écoutez-les l’une après l’autre : la plus haute est la plus aiguë.',
    );
  });
  return [
    {
      id: 'fingers-tour',
      title: 'Où poser les doigts',
      text: '',
      visual: 'anatomy-tour',
      instrument,
      anatomy: { instrument, tour: 'fingers', tuning: profile.tuning },
    },
    page('fingers-where', 'Quelle est la position de cette pastille ?', where),
    page('fingers-open', 'Comment jouer cette note ?', open),
    page('fingers-kind', 'Note à vide ou note frettée ?', kind),
    page('fingers-pitch', 'Laquelle est la plus aiguë ?', pitch),
  ];
}

/**
 * Animations 2 « Sept noms pour tout le manche » et 3 « Même nom, autre hauteur » (Niveau 0,
 * instruments dessinés) : l'animation, puis des questions sur le diagramme du manche (cases 0 à
 * 5). Préproduction validée par Clément le 18 déc. 2026. Comme pour « Où poser les doigts »,
 * chaque question a plusieurs exemples : après une erreur, elle revient sur le suivant.
 */
function tourPage(profile, notation, tour, title) {
  const instrument = profile.instrumentId;
  return {
    id: `${tour}-tour`,
    title,
    text: '',
    visual: 'anatomy-tour',
    instrument,
    anatomy: { instrument, tour, tuning: profile.tuning, notation },
  };
}
// Questions sur le diagramme : mêmes règles que fingersPages (page, example).
function diagramQuiz(profile, notation) {
  const instrument = profile.instrumentId,
    n = profile.tuning.length,
    base = { instrument, kind: 'diagram', frame: 'start', tuning: profile.tuning, notation },
    // Corde k (1 = la plus aiguë), case c.
    midi = (k, c) => profile.tuning[n - k] + c,
    name = m => noteName(m, notation),
    full = m => pitchLabel(m, notation),
    // Note naturelle suivante (ou précédente) d'une note naturelle.
    step = (m, d) => {
      let x = m + d;
      while (!NATURALS.includes(((x % 12) + 12) % 12)) x += d;
      return x;
    },
    // Notes naturelles de a à b compris, en montant.
    run = (a, b) => {
      const out = [a];
      while (out.at(-1) < b) out.push(step(out.at(-1), 1));
      return out;
    },
    page = (id, title, examples) => ({
      id,
      title,
      text: '',
      visual: 'anatomy',
      anatomy: { ...base, examples, ...examples[0].show },
      quiz: choice(examples[0].answer, examples[0].choices),
    }),
    example = (dots, answer, choices, good, help, more = {}) => ({
      answer,
      choices,
      show: { dots, good, help, ...more },
    }),
    // Positions de cordes 1 à n, cases 0 à 5, qui vérifient test(k, c).
    spots = test =>
      Array.from({ length: n }, (_, i) => n - i).flatMap(k =>
        [0, 1, 2, 3, 4, 5].filter(c => test(k, c)).map(c => [k, c]),
      ),
    natural = m => NATURALS.includes(((m % 12) + 12) % 12),
    pick = (list, count = 3) => list.slice(0, count);
  return { midi, name, full, step, run, page, example, spots, natural, pick, n };
}
/** Animation 2 et ses trois questions : un nom, en comptant les cases depuis la corde à vide. */
function notesPages(profile, notation) {
  const Q = diagramQuiz(profile, notation),
    { midi, name, step, run, page, example, spots, natural, pick, n } = Q,
    nameChoice = (m, others) => [
      option(String(m % 12), name(m)),
      ...others.map(o => option(String(o % 12), name(o))),
    ];
  // Q1 : sur la corde grave (à vide naturelle), une note à quelques cases.
  const low = [n, n - 1, n - 2].find(k => natural(midi(k, 0))) || n,
    q1 = pick(
      [5, 3, 1, 4, 2]
        .filter(c => natural(midi(low, c)))
        .map(c => {
          const m = midi(low, c),
            seq = run(midi(low, 0), m).map(name);
          return example(
            [[low, c]],
            String(m % 12),
            nameChoice(m, [step(m, -1), step(m, 1)]),
            `${name(m)} : ${seq.join(', ')}, en remontant la corde ${low}.`,
            `Partez du ${name(midi(low, 0))} à vide et avancez dans l’ordre : ${seq.slice(0, 3).join(', ')}…`,
          );
        }),
    );
  // Q2 : deux cases après une corde à vide dont la suivante est à deux cases.
  const q2 = pick(
    spots((k, c) => c === 2 && natural(midi(k, 0)) && step(midi(k, 0), 1) === midi(k, 2))
      .sort((a, b) => (a[0] === n - 1 ? -1 : b[0] === n - 1 ? 1 : 0))
      .map(([k]) => {
        const o = midi(k, 0),
          m = midi(k, 2);
        return example(
          [[k, 2]],
          String(m % 12),
          nameChoice(m, [step(m, 1), o]),
          `${name(m)} : la corde ${k} donne ${name(o)}, et deux cases plus loin vient ${name(m)}.`,
          `La corde ${k} à vide est un ${name(o)}. Après ${name(o)}, deux cases.`,
        );
      }),
  );
  // Q3 : une seule case après Mi ou Si à vide.
  const q3 = pick(
    spots((k, c) => c === 1 && natural(midi(k, 0)) && step(midi(k, 0), 1) === midi(k, 1))
      .reverse()
      .map(([k]) => {
        const o = midi(k, 0),
          m = midi(k, 1);
        return example(
          [[k, 1]],
          String(m % 12),
          nameChoice(m, [step(m, 1), o]),
          `${name(m)} : de ${name(o)} à ${name(m)}, on avance d’une seule case.`,
          `La corde ${k} à vide est un ${name(o)}. De ${name(o)} à ${name(m)}, on avance d’une seule case.`,
        );
      }),
  );
  const ask = 'Quel est le nom de cette note ?';
  return [
    tourPage(profile, notation, 'notes', 'Sept noms pour tout le manche'),
    ...[q1, q2, q3].map((ex, i) => ex.length && page(`notes-q${i + 1}`, ask, ex)).filter(Boolean),
  ];
}
/** Animation 3 et ses quatre questions : hauteur, octave, nom complet avec son chiffre. */
function octavePages(profile, notation) {
  const Q = diagramQuiz(profile, notation),
    { midi, full, step, run, page, example, spots, natural, pick, n } = Q,
    fullChoice = (m, others) => [
      option(String(m), full(m)),
      ...others.map(o => option(String(o), full(o))),
    ];
  // Q1 : deux pastilles à une octave l'une de l'autre, sur deux cordes.
  const pairs = [];
  for (const [a, ca] of spots(() => true))
    for (const [b, cb] of spots(() => true))
      if (b < a && midi(b, cb) === midi(a, ca) + 12 && !pairs.some(p => p[0][0] === a))
        pairs.push([
          [a, ca],
          [b, cb],
        ]);
  const q1 = pick(
    pairs.map(([lo, hi], i) => {
      // Une fois sur deux, la plus aiguë porte le numéro 1.
      const first = i % 2 ? hi : lo,
        second = i % 2 ? lo : hi,
        h = i % 2 ? '1' : '2';
      return example(
        [
          [...first, '1'],
          [...second, '2'],
        ],
        h,
        [option('1', 'Pastille 1'), option('2', 'Pastille 2')],
        `La ${h} : c’est ${full(midi(...hi))}, une octave au-dessus de ${full(midi(...lo))}.`,
        'Écoutez-les l’une après l’autre : la plus haute est la plus aiguë.',
      );
    }),
  );
  // Q2 : le nom complet d'une corde à vide ; l'aide fait revenir les noms au sillet.
  const q2 = pick(
    [n - 1, n - 2, n - 3, 2, 1]
      .filter((k, i, all) => k >= 1 && k < n && all.indexOf(k) === i)
      .map(k => {
        const m = midi(k, 0);
        return example(
          [[k, 0]],
          String(m),
          fullChoice(m, [m + 12, midi(k - 1, 0)]),
          `${full(m)}, la note de votre corde ${k}.`,
          '',
          { openNames: true },
        );
      }),
  );
  // Q3 : deux cases après une corde à vide, sans passer par Do.
  const q3 = pick(
    spots(
      (k, c) =>
        c === 2 &&
        natural(midi(k, 0)) &&
        step(midi(k, 0), 1) === midi(k, 2) &&
        midi(k, 2) % 12 !== 0,
    )
      .sort((a, b) => (a[0] === n - 2 ? -1 : b[0] === n - 2 ? 1 : 0))
      .map(([k]) => {
        const o = midi(k, 0),
          m = midi(k, 2);
        return example(
          [[k, 2]],
          String(m),
          fullChoice(m, [m - 12, m + 12]),
          `${full(m)} : ${full(o)} à vide, deux cases plus loin.`,
          `Partez de la corde à vide : ${full(o)}.`,
        );
      }),
  );
  // Q4 : un Do atteint en montant depuis une corde à vide naturelle : le chiffre augmente.
  const q4 = pick(
    spots((k, c) => c > 0 && midi(k, c) % 12 === 0 && natural(midi(k, 0)))
      .sort((a, b) => (a[0] === n - 1 ? -1 : b[0] === n - 1 ? 1 : 0))
      .map(([k, c]) => {
        const m = midi(k, c),
          seq = run(midi(k, 0), m).slice(0, -1).map(full),
          C = Q.name(m);
        return example(
          [[k, c]],
          String(m),
          fullChoice(m, [m - 12, step(m, -1)]),
          `${full(m)} : le chiffre augmente en passant à ${C}.`,
          `${seq.join(', ')}… et au ${C}, le chiffre augmente.`,
        );
      }),
  );
  return [
    tourPage(profile, notation, 'octave', 'Même nom, autre hauteur'),
    ...[
      ['octave-q1', 'Laquelle est la plus aiguë ?', q1],
      ['octave-q2', 'Quel est son nom complet ?', q2],
      ['octave-q3', 'Quel est son nom complet ?', q3],
      ['octave-q4', 'Quel est son nom complet ?', q4],
    ]
      .filter(([, , ex]) => ex.length)
      .map(([id, title, ex]) => page(id, title, ex)),
  ];
}

/**
 * Animation 4 « Les notes du milieu » et ses trois questions : une note altérée nommée en dièse,
 * puis en bémol, puis une case sans note altérée (Mi–Fa, Si–Do). Préproduction validée par
 * Clément le 18 déc. 2026 (Q1-Q2 corrigées le 19 déc.) ; positions calculées par accordage.
 */
function sharpsPages(profile, notation) {
  const Q = diagramQuiz(profile, notation),
    { midi, name, step, page, example, spots, natural, pick, n } = Q,
    system = typeof notation === 'object' ? notation.system : notation,
    sharp = m => noteName(m, system, 'sharp'),
    flat = m => noteName(m, system, 'flat'),
    named = list => list.map(([value, label]) => option(value, label));
  // Q1 : une case au-dessus d'une note naturelle, de préférence sur la corde grave.
  const q1 = pick(
    spots((k, c) => c > 1 && !natural(midi(k, c)) && natural(midi(k, c - 1)))
      .sort((a, b) => b[0] - a[0] || b[1] - a[1])
      .map(([k, c]) => {
        const m = midi(k, c),
          below = natural(m - 2) ? m - 3 : m - 2;
        return example(
          [[k, c]],
          'a',
          named([
            ['a', sharp(m)],
            ['b', sharp(below)],
            ['c', name(m + 1)],
          ]),
          `${sharp(m)} : une case au-dessus de ${name(m - 1)}. Son autre nom est ${flat(m)}.`,
          `${name(m - 1)} est à la case ${c - 1}. Une case au-dessus, on ajoute un ♯.`,
        );
      }),
  );
  // Q2 : la case 1 d'une corde à vide naturelle suivie, deux cases plus loin, de la suivante.
  const q2 = pick(
    spots((k, c) => c === 1 && natural(midi(k, 0)) && step(midi(k, 0), 1) === midi(k, 2))
      .sort((a, b) => (a[0] === n - 1 ? -1 : b[0] === n - 1 ? 1 : 0))
      .map(([k]) => {
        const o = midi(k, 0),
          m = midi(k, 1);
        return example(
          [[k, 1]],
          'a',
          named([
            ['a', flat(m)],
            ['b', name(m + 1)],
            ['c', name(o)],
          ]),
          `${flat(m)} : une case au-dessous de ${name(m + 1)}. Son autre nom est ${sharp(m)}.`,
          `Votre corde ${k} donne ${name(o)}, et ${name(m + 1)} est deux cases plus loin. Cette case est juste avant ${name(m + 1)}.`,
        );
      }),
  );
  // Q3 : une seule case après Mi ou Si à vide : pas de note altérée entre les deux.
  const q3 = pick(
    spots((k, c) => c === 1 && natural(midi(k, 0)) && natural(midi(k, 1)))
      // Si–Do d'abord (corde 2 en standard), puis Mi–Fa.
      .sort((a, b) => (midi(b[0], 0) % 12 === 11) - (midi(a[0], 0) % 12 === 11) || a[0] - b[0])
      .map(([k]) => {
        const o = midi(k, 0),
          m = midi(k, 1);
        return example(
          [[k, 1]],
          'a',
          named([
            ['a', name(m)],
            ['b', sharp(m + 1)],
            ['c', name(o)],
          ]),
          `${name(m)} : entre ${name(o)} et ${name(m)}, pas de note altérée.`,
          `Votre corde ${k} donne ${name(o)}. Entre ${name(o)} et ${name(m)}, pas de case vide.`,
        );
      }),
  );
  const ask = 'Quel est le nom de cette note ?';
  return [
    tourPage(profile, notation, 'sharps', 'Les notes du milieu'),
    ...[q1, q2, q3].map((ex, i) => ex.length && page(`sharps-q${i + 1}`, ask, ex)).filter(Boolean),
  ];
}
/**
 * Animation 5 « Même son, autre corde » et ses quatre questions : la case de la corde voisine
 * (5 en général, l'exception de l'accordage sinon), puis la position nommée par la consigne.
 * Même validation que l'animation 4 ; positions calculées par accordage.
 */
function unisonPages(profile, notation) {
  const Q = diagramQuiz(profile, notation),
    { midi, full, page, example, pick, n } = Q,
    // Paires de cordes voisines : corde k (plus grave), corde k - 1, écart en cases.
    pairs = Array.from({ length: n - 1 }, (_, i) => n - i).map(k => [
      k,
      midi(k - 1, 0) - midi(k, 0),
    ]),
    usual = pairs.filter(([, d]) => d === 5),
    other = pairs.filter(([, d]) => d !== 5 && d > 0 && d <= 5),
    at = c => (c ? `Case ${c}` : 'À vide'),
    cases = d => [d, d === 5 ? 4 : 5, d === 3 ? 4 : 3].map(c => option(`c${c}`, at(c))),
    withTitle = (ex, title, text = '') => ({ ...ex, show: { ...ex.show, title, text } });
  // Q1 : la case 5 d'une corde donne la corde voisine à vide.
  const q1 = pick(
    usual.map(([k, d]) =>
      example(
        [[k, d]],
        'a',
        [
          option('a', `Corde ${k - 1} à vide`),
          option('b', k > 2 ? `Corde ${k - 2} à vide` : `Corde ${k} à vide`),
          option('c', `Corde ${k - 1} · case 1`),
        ],
        `Corde ${k - 1} à vide : la case ${d} rejoint la corde voisine.`,
        `Case ${d} : regardez la corde juste en dessous, à vide.`,
      ),
    ),
  );
  // Q2 : une corde à vide ; même son sur la corde voisine plus grave.
  const q2 = pick(
    usual
      .slice()
      // La corde avant-dernière d'abord (corde 4 à vide, sur la corde 5, en standard).
      .sort((a, b) => (b[0] === n - 1) - (a[0] === n - 1))
      .map(([k, d]) =>
        withTitle(
          example(
            [[k - 1, 0]],
            `c${d}`,
            cases(d),
            `Case ${d}, comme d’habitude.`,
            `D’une corde à la suivante, c’est la case ${d}.`,
          ),
          `Où trouver le même son sur la corde ${k} ?`,
        ),
      ),
  );
  // Q3 : l'exception de l'accordage (Sol–Si en standard), s'il y en a une.
  const q3 = pick(
    other.map(([k, d]) =>
      withTitle(
        example(
          [[k - 1, 0]],
          `c${d}`,
          cases(d),
          `Case ${d} : l’exception entre ${Q.name(midi(k, 0))} et ${Q.name(midi(k - 1, 0))}.`,
          `Entre votre corde de ${Q.name(midi(k, 0))} et celle de ${Q.name(midi(k - 1, 0))}, c’est la case ${d}.`,
        ),
        `Où trouver le même son sur la corde ${k} ?`,
      ),
    ),
  );
  // Q4 : deux positions du même son ; la consigne nomme la corde à jouer.
  const [k4, d4] = other[0] || usual.at(-1) || [2, 5],
    m4 = midi(k4 - 1, 0),
    high = `Corde ${k4 - 1} à vide`,
    low = `Corde ${k4} · case ${d4}`,
    q4 = [
      [k4 - 1, high],
      [k4, low],
    ].map(([named, label]) =>
      withTitle(
        example(
          [
            [k4 - 1, 0],
            [k4, d4],
          ],
          label === high ? 'a' : 'b',
          [option('a', high), option('b', low)],
          `${label} : la consigne nomme la corde ${named}.`,
          'Quand la consigne nomme une corde, on joue sur celle-là.',
        ),
        'Quelle position jouer ?',
        `Consigne : « Retrouvez ${full(m4)} sur la corde ${named} »`,
      ),
    );
  const pages = [
    ['unison-q1', 'Quelle autre position donne le même son ?', q1],
    ['unison-q2', '', q2],
    ['unison-q3', '', q3],
    ['unison-q4', '', q4],
  ]
    .filter(([, , ex]) => ex.length)
    .map(([id, title, ex]) => {
      const p = page(id, ex[0].show.title || title, ex);
      p.text = ex[0].show.text || '';
      return p;
    });
  return [tourPage(profile, notation, 'unison', 'Même son, autre corde'), ...pages];
}

/**
 * Instruments dessinés (anatomy-instruments.js) : visite animée de l'instrument, puis une question
 * par élément (moteur : anatomy-engine.js).
 */
function anatomyPages(instrument) {
  const { short, strings: n, parts } = anatomyInstrument(instrument);
  // Parties dessinées seulement : un instrument sans tête n'a ni question ni choix « Tête ».
  const shown = ['head', 'body', 'neck'].filter(p => parts?.[p]),
    partNames = { body: 'Corps', head: 'Tête', neck: 'Manche' };
  const quiz = (id, title, text, anatomy, answer, choices) => ({
    id,
    title,
    text,
    visual: 'anatomy',
    anatomy: { instrument, ...anatomy },
    quiz: choice(answer, choices),
  });
  const numbers = (prefix, label, count) =>
    Array.from({ length: count }, (_, i) => option(prefix + (i + 1), `${label} ${i + 1}`));
  return [
    {
      id: 'anatomy-tour',
      title: `Découvrez votre ${short}`,
      text: '',
      visual: 'anatomy-tour',
      instrument,
    },
    quiz(
      'anatomy-part',
      'Quelle partie est en surbrillance ?',
      '',
      {
        frame: 'full',
        kind: 'part',
        values: shown,
        answers: shown,
      },
      shown[0],
      ['body', 'head', 'neck'].filter(p => shown.includes(p)).map(p => option(p, partNames[p])),
    ),
    ...[
      ['string', [n, 2, 3, 1]],
      ['cell', [2, 4, 1, 3]],
      ['fret', [3, 1, 4, 2]],
      ['nut', [0]],
    ].map(([kind, values]) =>
      quiz(
        'anatomy-' + kind,
        'Quel élément est en surbrillance ?',
        '',
        { frame: 'start', kind, values },
        kind,
        ELEMENTS,
      ),
    ),
    quiz(
      'anatomy-string-number',
      'Quel est le numéro de cette corde ?',
      '',
      {
        frame: 'start',
        kind: 'string',
        values: [1, 3, n, 2],
        answers: ['s1', 's3', 's' + n, 's2'],
        recall: 'stringNumbers',
      },
      's1',
      numbers('s', 'Corde', n),
    ),
    quiz(
      'anatomy-cell-number',
      'Quel est le numéro de cette case ?',
      'Comptez à partir du sillet.',
      {
        frame: 'start',
        kind: 'cell',
        values: [3, 5, 2, 4],
        answers: ['c3', 'c5', 'c2', 'c4'],
        recall: 'cellNumbers',
      },
      'c3',
      numbers('c', 'Case', 5),
    ),
    quiz(
      'anatomy-twelve',
      'Ce repère à deux points marque quelle case ?',
      '',
      { frame: 'twelve', kind: 'inlay', values: [12] },
      'c12',
      [option('c5', 'Case 5'), option('c9', 'Case 9'), option('c12', 'Case 12')],
    ),
  ];
}

/** Visual, short courses. No course interaction is a timed practice answer. */
export function betaCourses(profile, catalog, notation = 'international') {
  const reentrant = profile.tuning.some((m, i) => i > 0 && m < profile.tuning[i - 1]);
  const n = profile.tuning.length,
    p = at(profile, 0, 0),
    pressed = at(profile, 0, 2),
    courses = new Map();
  const add = (id, title, goal, pages, scopeId = 'z1') =>
    courses.set(id, {
      id,
      title,
      goal,
      pages,
      scopeId,
      stringCount: profile.tuning.length,
      tuning: profile.tuning,
      notation,
      zone: catalog.byScope.get(scopeId)?.zone,
      strings: catalog.byScope.get(scopeId)?.plan.strings,
    });
  const features = [
    ['neck', 'manche', 'Voici le manche.'],
    ['string', 'corde', 'Une corde : une ligne sur le dessin.'],
    ['fret', 'frette', 'Une frette : la barre métallique.'],
    ['cell', 'case', 'Une case : l’espace entre deux frettes.'],
    ['nut', 'sillet', 'Le sillet : la barre verticale épaisse au début du manche.'],
  ];
  const elementPages = features.flatMap(([feature, label, text], i) => [
    {
      id: 'element-' + feature,
      title: (['corde', 'frette', 'case'].includes(label) ? 'La ' : 'Le ') + label,
      text,
      visual: 'feature',
      feature,
      photo: i === 0,
    },
    {
      id: 'check-' + feature,
      title: 'Quel élément est en couleur ?',
      text: 'Touchez son nom.',
      visual: 'feature',
      feature,
      quiz: choice(
        feature,
        features.map(([value, label]) => option(value, label)),
      ),
    },
  ]);
  const drawn = hasAnatomy(profile.instrumentId);
  add(
    'gd-01',
    'Votre instrument',
    drawn
      ? 'Reconnaître le corps, la tête, le manche, les cordes, les cases, les frettes, le sillet et les repères de touche.'
      : 'Reconnaître le manche, les cordes, les cases, les frettes et le sillet.',
    drawn ? anatomyPages(profile.instrumentId) : elementPages,
  );
  const coordinates = [
    at(profile, 0, 0),
    at(profile, n - 1, 2),
    at(profile, Math.min(1, n - 1), 3),
  ];
  if (drawn)
    add(
      'gd-02',
      'Où poser les doigts',
      'Note à vide, note frettée, position de note, aigu et grave, diagramme du manche.',
      fingersPages(profile),
    );
  else
    add(
      'gd-02',
      'Le diagramme du manche',
      'Lire une corde et une case ; distinguer les repères de touche des notes.',
      [
        {
          id: 'link',
          title: 'Votre manche, en dessin',
          text: 'Même corde en couleur. Le dessin commence au sillet, à gauche.',
          visual: 'instrument-link',
          photo: true,
          points: [at(profile, n - 1, 0)],
          showNames: false,
        },
        ...(reentrant
          ? [
              {
                id: 'reentrant',
                title: 'Les numéros suivent les cordes',
                text: 'Cet accordage ne va pas toujours du grave vers l’aigu. Gardez les numéros : la corde 1 reste en haut.',
                visual: 'neck',
                points: [],
                showNames: false,
              },
            ]
          : []),
        {
          id: 'address',
          title: 'Une corde + une case = une position',
          text: `Exemple : corde ${n}, case 2.`,
          visual: 'neck',
          points: [pressed],
          showNames: false,
        },
        ...coordinates.map((target, i) => ({
          id: 'coordinate-' + i,
          title: `Corde ${n - target.string} · ${target.fret ? 'case ' + target.fret : 'à vide'}`,
          text: 'Touchez cette position sur le dessin.',
          visual: 'neck',
          points: [],
          quiz: { kind: 'position', target },
        })),
        {
          id: 'markers',
          title: 'Un repère n’est pas une note',
          text: 'Le repère de touche aide à compter les cases. La pastille est posée sur une corde.',
          visual: 'markers',
          points: [pressed],
        },
        {
          id: 'markers-check',
          title: 'Quel point indique la note ?',
          text: 'Le petit repère reste fixe entre les cordes.',
          visual: 'markers',
          points: [pressed],
          quiz: choice('note', [
            option('inlay', 'Le repère de touche'),
            option('note', 'La pastille sur la corde'),
          ]),
        },
        {
          id: 'higher',
          title: 'Vers les numéros de case plus grands : plus aigu',
          text: 'Suivez la même corde vers la droite.',
          visual: 'direction',
          points: [at(profile, 0, 1), at(profile, 0, 4)],
        },
        {
          id: 'higher-check',
          title: 'Sur cette corde, vers où est-ce plus aigu ?',
          text: 'Regardez les numéros des cases.',
          visual: 'neck',
          points: [at(profile, 1, 2)],
          showNames: false,
          quiz: choice('right', [
            option('left', '← Vers le sillet'),
            option('right', 'Vers les numéros plus grands →'),
          ]),
        },
      ],
    );
  const altered = profile.tuning.find(m => !isNatural(m));
  add('gd-03', 'Les noms des notes', 'Reconnaître votre notation et votre accordage.', [
    {
      id: 'names',
      title: 'Sept notes, deux écritures',
      text: 'Do et C : deux noms pour la même note.',
      visual: 'notation',
    },
    ...NATURALS.map((pc, i) => ({
      id: 'name-' + pc,
      title: 'Quel nom manque ?',
      text: 'Complétez la ronde des sept notes.',
      visual: 'note-cycle',
      missing: pc,
      quiz: choice(
        String(pc),
        NATURALS.map(value => option(String(value), noteName(value, notation))),
      ),
    })),
    {
      id: 'tuning',
      title: 'Voici votre accordage',
      text: 'Du bas vers le haut : vos cordes réelles. Écoutez si vous le souhaitez.',
      visual: 'tuning',
      listen: profile.tuning,
    },
    ...(altered === undefined
      ? []
      : [
          {
            id: 'accidental',
            title: 'Ce signe fait partie de votre accordage',
            text: `${noteName(altered, notation)} se lit « ${noteName(altered, {
              system: 'latin',
              accidentals: typeof notation === 'object' ? notation.accidentals : 'sharp',
            })
              .replace('♯', ' dièse')
              .replace('♭', ' bémol')} ».`,
            visual: 'tuning',
            highlight: altered % 12,
          },
          {
            id: 'accidental-check',
            title: 'Quel est le nom complet de cette corde ?',
            text: 'Le signe fait partie du nom.',
            visual: 'single-note',
            points: [{ midi: altered }],
            quiz: choice('full', [
              option('plain', noteName(altered - 1, notation)),
              option('full', noteName(altered, notation)),
            ]),
          },
        ]),
  ]);
  const all = catalog.byScope.get('z1').plan.natural;
  const anchor = all.find(p => p.fret === 0) || all[0];
  const otherPitch = [1, 2].map(d => anchor.midi + d).find(isNatural);
  const octave = [anchor, at(profile, anchor.string, anchor.fret + 12)];
  let pair;
  for (const a of all) {
    const b = all.find(b => b.string !== a.string && b.midi === a.midi);
    if (b) {
      pair = [a, b];
      break;
    }
  }
  const nameTarget = anchor,
    findTarget =
      all.find(p => p.string !== anchor.string) || all.find(p => p.fret !== anchor.fret) || anchor;
  add('gd-04', 'Nom, hauteur et octave', 'Distinguer le nom, le chiffre d’octave et la position.', [
    {
      id: 'octave',
      title: 'Un nom, plusieurs hauteurs',
      text: `${pitchLabel(anchor.midi + 12, notation)} porte le même nom que ${pitchLabel(anchor.midi, notation)} et sonne une octave plus haut. Le chiffre indique l’octave. ${(typeof notation === 'object' ? notation.system : notation) === 'latin' ? 'En Do · Ré · Mi, le La du diapason (440 Hz) s’écrit La3.' : 'En C · D · E, le La du diapason (440 Hz) s’écrit A4.'}`,
      visual: 'pitch-cards',
      points: octave,
      listen: octave.map(p => p.midi),
    },
    {
      id: 'same-name',
      title: 'Quelles notes ont le même nom ?',
      text: 'Regardez les lettres, puis les chiffres.',
      visual: 'pitch-cards',
      points: [...octave, { midi: otherPitch }],
      quiz: choice('pair', [
        option(
          'pair',
          `${pitchLabel(anchor.midi, notation)} et ${pitchLabel(anchor.midi + 12, notation)}`,
        ),
        option(
          'other',
          `${pitchLabel(anchor.midi, notation)} et ${pitchLabel(otherPitch, notation)}`,
        ),
      ]),
    },
    {
      id: 'higher-pitch',
      title: 'Quelle note est la plus aiguë ?',
      text: 'Le chiffre indique l’octave.',
      visual: 'pitch-cards',
      points: octave,
      quiz: choice('higher', [
        option('lower', pitchLabel(anchor.midi, notation)),
        option('higher', pitchLabel(anchor.midi + 12, notation)),
      ]),
    },
    {
      id: 'actions-example',
      title: 'Une pastille à nommer, une note à retrouver',
      text: `Voici ${pitchLabel(nameTarget.midi, notation)} et ${pitchLabel(findTarget.midi, notation)}. Le nom dit quoi chercher ; le numéro dit sur quelle corde.`,
      visual: 'neck',
      points: [nameTarget, findTarget],
      showNames: true,
    },
    {
      id: 'name-point',
      title: 'Quel est le nom de cette pastille ?',
      text: 'Choisissez son nom avec le chiffre.',
      visual: 'neck',
      points: [nameTarget],
      showNames: false,
      quiz: choice(String(nameTarget.midi), [
        option(String(nameTarget.midi), pitchLabel(nameTarget.midi, notation)),
        option(String(nameTarget.midi + 12), pitchLabel(nameTarget.midi + 12, notation)),
      ]),
    },
    {
      id: 'find-point',
      title: `Retrouvez ${pitchLabel(findTarget.midi, notation)} · corde ${n - findTarget.string}`,
      text: 'Touchez sa position sur le dessin.',
      visual: 'neck',
      points: [],
      quiz: { kind: 'position', target: findTarget },
    },
    ...(pair
      ? [
          {
            id: 'same-height',
            title: 'Un même son, deux positions',
            text: `Ces deux positions donnent ${pitchLabel(pair[0].midi, notation)}. La consigne précise la corde.`,
            visual: 'neck',
            points: pair,
            showNames: true,
          },
          {
            id: 'same-height-check',
            title: `Retrouvez ${pitchLabel(pair[1].midi, notation)} · corde ${n - pair[1].string}`,
            text: 'Cette fois, choisissez bien la corde demandée.',
            visual: 'neck',
            points: [],
            quiz: { kind: 'position', target: pair[1] },
          },
        ]
      : []),
  ]);
  for (const scope of catalog.scopes) {
    if (scope.id !== 'z1') {
      const target = at(profile, scope.strings?.[0] ?? 0, scope.zone.start),
        isString = scope.kind === 'string',
        isZone = scope.kind === 'zone',
        lastString = scope.plan.strings.at(-1);
      const pages = isString
        ? [
            {
              id: 'string',
              title: `Voici la corde ${n - target.string}`,
              text: `À vide : ${pitchLabel(target.midi, notation)}. Nous gardons son numéro sur l’instrument.${reentrant ? ' Cet accordage ne suit pas toujours l’ordre des hauteurs.' : ''}`,
              visual: 'neck',
              points: [target],
              showNames: true,
              zone: { start: 0, end: 4 },
              strings: profile.tuning.map((_, s) => s),
            },
            {
              id: 'line',
              title: `Une seule corde, jusqu’à la case ${scope.zone.end}`,
              text:
                scope.zone.end > 12
                  ? 'Glissez le manche pour voir la suite. Toutes les cordes restent visibles ; seule la corde en couleur est demandée.'
                  : 'Suivez la corde en couleur. Toutes les cordes restent visibles.',
              visual: 'neck',
              points: [target, at(profile, target.string, scope.zone.end)],
              showNames: true,
            },
            ...[0, Math.floor(scope.zone.end / 2), scope.zone.end].map(fret => ({
              id: 'address-' + fret,
              title: `Corde ${n - target.string} · ${fret ? 'case ' + fret : 'à vide'}`,
              text: 'Touchez sa position. Les boutons restent disponibles.',
              visual: 'neck',
              points: [],
              quiz: {
                kind: 'position',
                target: at(profile, target.string, fret),
              },
            })),
          ]
        : [
            {
              id: 'boundary',
              title: isZone
                ? `Votre nouvelle zone : ${scope.zone.start} à ${scope.zone.end}`
                : scope.title,
              text: isZone
                ? scope.zone.start
                  ? `La case ${scope.zone.start} reste la même case dans les deux dessins.`
                  : 'Retrouvez les cordes à vide, puis suivez leurs cases.'
                : scope.kind === 'duo'
                  ? 'Deux cordes voisines. Regardez le numéro demandé avant de toucher une case.'
                  : 'Toutes les cordes jouent. Le numéro vous indique laquelle chercher.',
              visual: scope.zone.start ? 'boundary' : 'neck',
              points: [target],
            },
            {
              id: 'start',
              title: 'Où commence cette zone ?',
              text: scope.zone.start
                ? 'La première case affichée n’est pas une corde à vide.'
                : 'Les cordes à vide se jouent avant le sillet.',
              visual: 'neck',
              points: [],
              quiz: choice(String(scope.zone.start), [
                option(scope.zone.start ? '0' : '1', scope.zone.start ? 'À vide' : 'Case 1'),
                option(
                  String(scope.zone.start),
                  scope.zone.start ? 'Case ' + scope.zone.start : 'À vide',
                ),
              ]),
            },
            ...[target, at(profile, lastString, scope.zone.end)].map((target, i) => ({
              id: 'address-' + i,
              title: `Corde ${n - target.string} · ${target.fret ? 'case ' + target.fret : 'à vide'}`,
              text: 'Touchez cette position.',
              visual: 'neck',
              points: [],
              quiz: { kind: 'position', target },
            })),
          ];
      add(
        scope.id + '-entry',
        isString
          ? scope.title + ' : vos notes'
          : isZone
            ? 'Votre nouvelle zone'
            : scope.title + ' : vos notes',
        'Lire les cordes et les cases de cette nouvelle partie du manche.',
        pages,
        scope.id,
      );
    }
    for (const alteredOnly of [false, true]) {
      if (alteredOnly && !(scope.zone.end === 12 && scope.plan.altered.length)) continue;
      const pairs = [];
      if (!alteredOnly)
        for (const pc of scope.plan.order.filter(isNatural)) {
          const family = scope.plan.natural
            .filter(p => p.midi % 12 === pc)
            .sort((a, b) => a.midi - b.midi || a.string - b.string);
          for (let i = 1; i < family.length; i++) pairs.push([family[i - 1], family[i]]);
        }
      if (scope.zone.end === 12)
        for (const string of scope.plan.strings) {
          if (isNatural(profile.tuning[string]) === alteredOnly) continue;
          pairs.push([at(profile, string, 0), at(profile, string, 12)]);
        }
      const unique = [
        ...new Map(pairs.map(pair => [pair.map(positionKey).join('~'), pair])).values(),
      ];
      const id = scope.id + (alteredOnly ? '-altered-octaves' : '-co');
      const explained = new Set(),
        compared = new Set();
      const pages = unique.flatMap((pair, i) => {
        const steps = Math.abs(pair[1].midi - pair[0].midi) / 12;
        const relation = `${pair[0].midi % 12}:${steps}`;
        if (compared.has(relation)) return [];
        compared.add(relation);
        const key = 'oct-' + steps,
          answer = steps === 0 ? 'Même hauteur' : steps === 1 ? 'Une octave' : steps + ' octaves';
        const choices = [
          option('oct-0', 'Même hauteur'),
          option('oct-1', 'Une octave'),
          option(steps > 1 ? key : 'oct-2', steps > 1 ? answer : 'Deux octaves'),
        ];
        const visual = pair.some(p => p.fret < scope.zone.start) ? 'octave-ends' : 'neck';
        const teach = !explained.has(steps);
        explained.add(steps);
        return [
          ...(teach
            ? [
                {
                  id: 'relation-' + i,
                  title: `Les ${noteName(pair[0].midi, notation)} se retrouvent ici`,
                  text:
                    steps === 0
                      ? 'Même nom et même chiffre : exactement la même hauteur.'
                      : `Même nom, ${steps === 1 ? 'une octave' : steps + ' octaves'} d’écart. Regardez les chiffres.`,
                  visual,
                  points: pair,
                  showNames: true,
                  listen: pair.map(p => p.midi),
                },
              ]
            : []),
          {
            id: 'check-' + i,
            title: `Comparez ces deux ${noteName(pair[0].midi, notation)}`,
            text: 'Même hauteur ou autre octave ?',
            visual,
            points: pair,
            showNames: true,
            quiz: choice(key, choices),
          },
        ];
      });
      if (!pages.length)
        pages.push({
          id: 'one-place',
          title: 'Une seule position par nom ici',
          text: 'Ici, aucune paire de notes naturelles à comparer. Vous retrouverez ces notes dans les mélanges.',
          visual: 'neck',
          points: scope.plan.natural.slice(0, 1),
          showNames: true,
        });
      add(
        id,
        alteredOnly ? 'Vos cordes à la douzième case' : 'Un même nom, plusieurs positions',
        'Relier les noms, les hauteurs et les octaves réellement présents.',
        pages,
        scope.id,
      );
      courses.get(id).pairs = unique;
    }
  }
  const heightPages = [
    {
      id: 'height-frets',
      title: 'Grave et aigu sur une corde',
      text: 'Sur une même corde, chaque case vers le corps de l’instrument monte d’un demi-ton : c’est le plus petit écart entre deux notes. Vers le sillet et les petits numéros de case, la note devient plus grave. Écoutez les cases 0, 2 puis 4.',
      visual: 'neck',
      points: [0, 2, 4].map(f => at(profile, 0, f)),
      showNames: true,
      listen: [0, 2, 4].map(f => profile.tuning[0] + f),
    },
  ];
  if (ascendingTuning(profile))
    heightPages.push({
      id: 'height-strings',
      title: 'Grave et aigu entre les cordes',
      text: 'Dans cet accordage, à case égale, les cordes aux petits numéros sonnent plus aigu. Vers les grands numéros, le son devient plus grave. Comparez ces cordes à vide.',
      visual: 'neck',
      points: [0, 1, 2].map(s => at(profile, s, 0)),
      showNames: true,
      listen: profile.tuning.slice(0, 3),
    });
  if (standardGuitar(profile))
    heightPages.push({
      id: 'g-b-interval',
      title: 'Sol–Si : le petit décalage',
      text: `En accordage standard, les cordes voisines sont séparées par cinq demi-tons, sauf entre la corde 3 (Sol) et la corde 2 (Si) : quatre demi-tons. La corde 3, case 4, donne donc ${pitchLabel(59, notation)}, exactement comme la corde de Si à vide. Deux positions, un même son. Cette organisation facilite des doigtés d’accords usuels.`,
      visual: 'neck',
      points: [at(profile, 3, 4), at(profile, 4, 0)],
      showNames: true,
      listen: [59, 59],
    });
  courses.get('gd-04').pages.unshift(...heightPages);
  // Instruments dessinés : les animations 2 et 3 remplacent les deux cours (même place).
  if (drawn) {
    add(
      'gd-03',
      'Sept noms pour tout le manche',
      'Les notes naturelles et la règle Mi–Fa, Si–Do.',
      notesPages(profile, notation),
    );
    add(
      'gd-04',
      'Même nom, autre hauteur',
      'Hauteur, octave et chiffre d’octave.',
      octavePages(profile, notation),
    );
    // WIP aperçu (non commité) : animations 4 et 5 (niveau 1 ; place définitive à l'intégration).
    add(
      'alt-04',
      'Les notes du milieu',
      'Dièse, bémol, notes altérées.',
      sharpsPages(profile, notation),
    );
    add(
      'alt-05',
      'Même son, autre corde',
      'Deux positions, un même son.',
      unisonPages(profile, notation),
    );
  }
  return courses;
}

export function courseCompleted(course, record) {
  return (
    course.pages.filter(p => p.quiz).every(p => (record?.correct || []).includes(p.id)) &&
    course.pages.filter(p => !p.quiz).every(p => (record?.visited || []).includes(p.id))
  );
}

/** A missed concept is checked on a changed figure, not just the identical correction. */
export function coursePage(course, record) {
  const base = course.pages[Math.min(record.index, course.pages.length - 1)],
    variant = (record.variants?.[base.id] || 0) + (base.quiz && base.visual === 'feature' ? 1 : 0);
  if (!variant || !base.quiz) return { ...base, variant };
  const p = structuredClone(base);
  p.variant = variant;
  // La visite de la basse garde sa consigne : rien ne bouge autour de l'animation.
  if (p.visual !== 'anatomy') p.text = 'Un autre exemple. À vous de repérer !';
  if (p.quiz.kind === 'position') {
    const t = p.quiz.target,
      zone = p.zone || course.zone || { start: 0, end: course.id.startsWith('cs') ? 12 : 4 };
    p.quiz.target = { ...t };
    const strings =
      p.strings || course.strings || Array.from({ length: course.stringCount || 6 }, (_, i) => i);
    if (strings.length > 1 && t.fret === zone.start) {
      p.quiz.target.string = strings[(strings.indexOf(t.string) + variant) % strings.length];
    } else
      p.quiz.target.fret =
        zone.start + ((t.fret - zone.start + variant) % (zone.end - zone.start + 1));
    p.quiz.target.midi = (course.tuning || [])[p.quiz.target.string] + p.quiz.target.fret;
    p.title =
      course.id === 'gd-04'
        ? `Retrouvez ${pitchLabel(p.quiz.target.midi, course.notation)} · corde ${(course.stringCount || 6) - p.quiz.target.string}`
        : `Corde ${(course.stringCount || 6) - p.quiz.target.string} · ${p.quiz.target.fret ? 'case ' + p.quiz.target.fret : 'à vide'}`;
  }
  if (course.pairs?.length && p.quiz?.kind === 'choice') {
    const index = Number(base.id.split('-').at(-1)) || 0,
      pair = course.pairs[(index + variant) % course.pairs.length];
    p.points = pair;
    p.visual = pair.some(pt => pt.fret < (course.zone?.start || 0)) ? 'octave-ends' : 'neck';
    const steps = Math.abs(pair[1].midi - pair[0].midi) / 12;
    p.quiz.answer = 'oct-' + steps;
    p.title = `Comparez ces deux ${noteName(pair[0].midi, course.notation)}`;
    p.quiz.choices = [
      option('oct-0', 'Même hauteur'),
      option('oct-1', 'Une octave'),
      option(steps > 1 ? 'oct-' + steps : 'oct-2', steps > 1 ? steps + ' octaves' : 'Deux octaves'),
    ];
    if (course.pairs.length === 1 && variant % 2) p.visual = 'pitch-cards';
  }
  if (p.anatomy?.answers) p.quiz.answer = p.anatomy.answers[variant % p.anatomy.answers.length];
  if (p.anatomy?.examples) {
    const ex = p.anatomy.examples[variant % p.anatomy.examples.length];
    Object.assign(p.anatomy, ex.show);
    // Exemple qui change le titre ou la consigne de la question (animation 5).
    if (ex.show.title) p.title = ex.show.title;
    if (ex.show.text != null) p.text = ex.show.text;
    p.quiz.answer = ex.answer;
    p.quiz.choices = structuredClone(ex.choices);
  }
  if (p.quiz.kind === 'choice' && variant % 2) p.quiz.choices.reverse();
  if (p.visual === 'note-cycle') p.cycleOffset = variant;
  if (p.visual === 'pitch-cards' && variant % 2) {
    p.points = p.points.slice().reverse();
  }

  if (p.visual === 'markers')
    p.points = p.points.map(pt => ({
      ...pt,
      fret: 1 + ((pt.fret + variant) % 4),
      midi: course.tuning[pt.string] + 1 + ((pt.fret + variant) % 4),
    }));
  if (base.id === 'higher-check')
    p.points = p.points.map(pt => ({
      ...pt,
      string: (pt.string + variant) % course.stringCount,
      midi: course.tuning[(pt.string + variant) % course.stringCount] + pt.fret,
    }));
  return p;
}
