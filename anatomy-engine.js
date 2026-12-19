import { icon } from './ui-icons.js';
import { anatomyInstrument } from './anatomy-instruments.js';
import { esc } from './html.js';
import { noteName, octaveNumber } from './core.js';
import { noteDotRadius, noteTagBox } from './neck-view.js';
import { wheelChoices } from './answer-wheel.js';
/**
 * Moteur commun des visites animées « anatomie de l'instrument » (cours « Votre instrument »).
 * Trois couches (docs/ANIMATIONS.md, Template) :
 * - ce moteur : horloge, caméra, image pendant les mouvements, surbrillance, pastilles, légende,
 *   glissement entre pages ;
 * - les données d'un instrument (anatomy-<id>.js) : géométrie mesurée sur la photo, identifiants
 *   du dessin, cadrages ;
 * - le scénario (tour, dans les mêmes données ou DEFAULT_TOUR) : quoi montrer, pas comment.
 *
 * Coordonnées « monde » = unités du dessin instruments/<id>-anatomy.svg, photo d'origine : corps
 * à gauche, tête à droite, corde la plus grave en haut. Après la rotation de 180°, la tête est à
 * gauche et la corde 1 (la plus aiguë) en haut, comme sur les schémas de l'application.
 */
// Format large (2,39:1, retour du 14 déc.) : peu de hauteur perdue sur un téléphone tenu
// verticalement, assez pour les numéros de corde d'une guitare 8 cordes.
export const VIEW = { width: 1000, height: 418 };
const SVGNS = 'http://www.w3.org/2000/svg';
// Flash : courbe fournie par Clément, pic pointu (montée quad-in, retombée quad-out).
const FLASH_IN = 'cubic-bezier(.11,0,.5,0)';
const FLASH_OUT = 'cubic-bezier(.5,1,.89,1)';
// Zoom de l'onde : lent et très amorti (ease-out exponentiel).
const ZOOM_OUT = 'cubic-bezier(.16,1,.3,1)';
// Respiration des questions : sinusoïde (easeInOutSine), sans palier.
const BREATH = 'cubic-bezier(.37,0,.63,1)';
// Débord de l'onde, en pixels d'écran : le même à tout zoom.
const RIPPLE_PX = 18;
// Écart, en pixels d'écran, entre l'élément mis en avant et son contour (liseré blanc, trait
// orange, liseré blanc) : le même à tout zoom (retour du 14 déc. : contour trop serré).
const HL_PAD_PX = 2;
let padSeq = 0;
// Pendant la visite : toucher bref au centre = pause ou reprise ; toucher bref sur un bord = étape
// précédente ou suivante ; appui tenu sur un bord au-delà de ce délai = ×2 tant qu'on tient.
const HOLD_MS = 250;
// Largeur de chaque bord, en part de l'image (le centre garde le reste : 40 %).
const EDGE = 0.3;
// Au-delà de ce déplacement, l'appui n'est plus un toucher (le doigt glisse ou fait défiler).
const TAP_SLOP_PX = 12;
const SKIP_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.5v13l8.5-6.5zm9 0v13l8.5-6.5z"/></svg>';

/**
 * Scénario par défaut de la visite, décrit en données : chaque étape dit quoi montrer ; le moteur
 * sait comment (durées, courbes, +1 s de lecture). Un instrument peut fournir le sien (tour).
 */
export const DEFAULT_TOUR = [
  { show: 'intro' },
  { show: 'turn' },
  { show: 'parts', parts: ['body', 'head', 'neck'] },
  { show: 'closer', frame: 'zoom3' },
  {
    show: 'elements',
    items: [
      ['string', 'lowest'],
      ['cell', 2],
      ['fret', 2],
      ['nut', 0],
    ],
  },
  { show: 'frame', frame: 'start' },
  { show: 'stringNumbers' },
  { show: 'cellNumbers', count: 5 },
  { show: 'open' },
  { show: 'inlays', frame: 'inlays' },
  { show: 'twelve', frame: 'twelve' },
  { show: 'end' },
];
/**
 * Animation « Où poser les doigts » (Niveau 0, après « Votre instrument ») : note à vide, note
 * frettée, pastille, position, aigu et grave, puis le dessin devient le diagramme du manche.
 * Scénario validé par Clément le 17 déc. 2026 (doc « Protocole d'animation pédagogique… »).
 * Cordes : 'lowest' = la plus grave ; un nombre au-delà du nombre de cordes est ramené dedans.
 */
export const FINGERS_TOUR = [
  { show: 'resume' },
  { show: 'openString', frame: 'near', string: 'lowest' },
  { show: 'fretted', string: 'lowest', cell: 3 },
  { show: 'dot' },
  { show: 'countStrings', string: 2 },
  { show: 'countCells', cell: 3 },
  { show: 'position', string: 2, cell: 3 },
  { show: 'slide', string: 4, cell: 3, caption: 'otherString' },
  { show: 'slide', string: 'second', cell: 0, caption: 'openPosition' },
  { show: 'climb', string: 1, to: 5 },
  { show: 'extremes' },
  { show: 'diagram' },
];
/**
 * Animation 4 « Les notes du milieu » (Niveau 1, avant le 1er chapitre aux notes altérées).
 * Séquencier et découpage validés par Clément le 18 déc. 2026 (doc « Termes techniques… »,
 * onglet « Préproduction des animations 4 et 5 ») ; textes mot pour mot. Tempo : 90 BPM (BEAT).
 */
export const SHARPS_TOUR = [
  { show: 'naturals' },
  { show: 'gap', cell: 2 },
  { show: 'ownNote', cell: 2 },
  { show: 'sharp', from: 1, cell: 2 },
  { show: 'flat', from: 3, cell: 2 },
  { show: 'twoNames' },
  { show: 'sharp2', cell: 4 },
  { show: 'noGap' },
  { show: 'twelveNotes' },
  { show: 'wheel', optional: true },
  { show: 'diagram', caption: 'exercises' },
];
/** Animation 5 « Même son, autre corde » (Niveau 1). Même validation que l'animation 4. */
export const UNISON_TOUR = [
  { show: 'unisonOpen' },
  { show: 'unisonClimb' },
  { show: 'unisonTogether' },
  { show: 'unisonPairs' },
  { show: 'unisonException' },
  { show: 'diagram', caption: 'rule', keep: true },
];
/** Scénarios disponibles : page.anatomy.tour choisit le sien (par défaut, la visite). */
/**
 * Animation 2 « Sept noms pour tout le manche » (Niveau 0) : noms des cordes à vide, accordage,
 * notes naturelles de la corde grave de 0 à 12 (un temps par case, la case vide se tait), roue
 * fermée, Mi–Fa et Si–Do, retour à la case 12. Préproduction validée par Clément le 18 déc. 2026.
 */
export const NOTES_TOUR = [
  { show: 'notesIntro' },
  { show: 'openNames' },
  { show: 'tuningNames' },
  { show: 'followLowest' },
  { show: 'naturals' },
  { show: 'pair', which: 'EF' },
  { show: 'pair', which: 'BC' },
  { show: 'pairs' },
  { show: 'twoCells' },
  { show: 'again' },
  { show: 'notesEnd' },
];
/**
 * Animation 3 « Même nom, autre hauteur » (Niveau 0) : hauteur, octave (deux ondes), chiffre
 * d'octave, noms complets des cordes à vide, passage à Do, La du diapason. Préproduction validée
 * par Clément le 18 déc. 2026.
 */
export const OCTAVE_TOUR = [
  { show: 'twoSame' },
  { show: 'height' },
  { show: 'octaveRun' },
  { show: 'together' },
  { show: 'octaveDigits' },
  { show: 'openFull' },
  { show: 'toDo' },
  { show: 'diapason' },
  { show: 'octaveEnd' },
];
export const TOURS = {
  instrument: null,
  fingers: FINGERS_TOUR,
  notes: NOTES_TOUR,
  octave: OCTAVE_TOUR,
  sharps: SHARPS_TOUR,
  unison: UNISON_TOUR,
};
// Tempo des animations du manche (préproduction du 18 déc. : 90 BPM, un temps = 0,667 s). Tout ce
// qui sonne en série tombe sur un temps.
const BEAT = 667;
// Accent du premier temps (Downbeat accent) : pulsation × 1,5.
const DOWNBEAT = 1.675;
// Classes de hauteur des notes naturelles.
const NATURAL_PCS = [0, 2, 4, 5, 7, 9, 11];
// Noms des notes (notation latine) des animations 4 et 5, en dièses et en bémols.
const SHARP_NAMES = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'],
  FLAT_NAMES = ['Do', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
// Classes de hauteur des notes altérées.
const ALTERED_PCS = [1, 3, 6, 8, 10];

const line = ([a, b], x) => a * x + b;
/** Corde d'un scénario : 'lowest' = la plus grave, 'second' = l'avant-dernière, sinon ramenée. */
const stringOf = (inst, v) =>
  v === 'lowest'
    ? inst.strings
    : v === 'second'
      ? inst.strings - 1
      : Math.max(1, Math.min(inst.strings, v));
const list = cells =>
  cells.length > 1 ? cells.slice(0, -1).join(', ') + ' et ' + cells.at(-1) : String(cells[0]);
/**
 * Prépare les données d'un instrument (anatomy-<id>.js) : fonctions de géométrie, cadrages et
 * légendes générées (nombre de cordes, cases marquées).
 */
export function prepareInstrument(data) {
  const n = data.strings,
    frets = data.frets.map(f => (Array.isArray(f) ? f : [f, f])),
    neckTop = x => line(data.neck.top, x),
    neckBottom = x => line(data.neck.bottom, x),
    /** Ordonnée de la corde k (1 = aiguë … n = grave) à l'abscisse x. */
    stringY = (k, x) => line(data.stringLines[n - k], x),
    /** Bord côté sillet (k = 0) ou frette k ; side 1 = au bord bas de la touche (éventail). */
    // Sillet oblique (frette zéro en éventail) : nutLine = [x en haut, x en bas de la touche].
    nutLine = data.nutLine,
    fretX = (k, side = 0) =>
      k === 0 ? (nutLine ? nutLine[side] : data.nut[0]) : frets[k - 1][side],
    /** Abscisse où la corde k quitte le sillet (bord côté tête). */
    nutAt = k => {
      if (!nutLine) return data.nut[1];
      const xm = (nutLine[0] + nutLine[1]) / 2,
        f = (stringY(k, xm) - neckTop(xm)) / (neckBottom(xm) - neckTop(xm));
      return nutLine[0] + (nutLine[1] - nutLine[0]) * f;
    },
    /** Abscisse du pontet de la corde k : un nombre, ou un par corde (index 0 = corde du haut). */
    bridgeAt = k => (Array.isArray(data.bridge) ? data.bridge[n - k] : data.bridge),
    /** Milieu de la case k (entre la frette k−1 et la frette k). */
    cellX = (k, side = 0) => (fretX(k - 1, side) + fretX(k, side)) / 2,
    inlayCells = data.inlayCells || [3, 5, 7, 9],
    twelve = data.twelve || 12,
    lo = Math.min(...inlayCells),
    hi = Math.max(...inlayCells);
  const frames = {
    full: data.bounds,
    // Sillet et cases 1 à 3.
    zoom3: [fretX(3) - 6, neckTop(fretX(3)) - 10, data.nut[1] + 12, neckBottom(fretX(3)) + 10],
    // Sillet et cases 1 à 5, avec la place des numéros (cordes à gauche, en quinconce s'il le
    // faut ; cases dessous). Réglé sur le cas le plus exigeant, la guitare 8 cordes.
    start: [fretX(5) - 8, neckTop(fretX(5)) - 24, data.nut[1] + 52, neckBottom(fretX(5)) + 16],
    // Les repères de touche à un point (3, 5, 7, 9) et leurs numéros.
    inlays: [
      fretX(hi) - 10,
      neckTop(fretX(hi)) - 26,
      fretX(lo - 1) + 10,
      neckBottom(fretX(hi)) + 10,
    ],
    // Autour du repère à deux points.
    twelve: [
      fretX(twelve + 1) - 14,
      neckTop(fretX(twelve + 1)) - 26,
      fretX(twelve - 2) + 14,
      neckBottom(fretX(twelve + 1)) + 10,
    ],
    // Sillet et cases 1 à 12 (les douze notes de l'animation 4).
    twelveAll: [
      fretX(12) - 8,
      neckTop(fretX(12)) - 24,
      data.nut[1] + 52,
      neckBottom(fretX(12)) + 16,
    ],
    ...data.frames,
  };
  const short = data.short,
    captions = {
      intro: { text: `Voici une ${data.name} à ${n} cordes, vue de face.` },
      turn: { text: 'Tournons-la comme sur les schémas de l’application : la tête à gauche.' },
      body: {
        title: 'Le corps',
        text: 'Il porte les micros, qui captent la vibration des cordes.',
      },
      head: { title: 'La tête', text: 'Ses mécaniques servent à accorder les cordes.' },
      neck: { title: 'Le manche', text: 'C’est là que les doigts appuient sur les cordes.' },
      closer: { text: 'Regardons le début du manche de plus près.' },
      string: {
        title: 'Une corde',
        text: `Elle vibre et produit la note. Votre ${short} en a ${n}.`,
      },
      cell: {
        title: 'Une case',
        text: 'L’espace entre deux frettes. C’est là qu’il faut appuyer.',
      },
      fret: { title: 'Une frette', text: 'La barrette de métal qui sépare deux cases.' },
      nut: {
        title: 'Le sillet',
        text: 'La pièce claire au début du manche. Les cases partent de lui.',
      },
      stringNumbers: {
        title: 'Les numéros de corde',
        text: `De l’aiguë à la grave : corde 1 en haut, corde ${n} en bas.`,
      },
      cellNumbers: {
        title: 'Les numéros de case',
        text: 'Ils partent du sillet : case 1, case 2, case 3…',
      },
      open: {
        title: 'Le sillet, case 0',
        text: 'Une corde jouée sans appuyer sonne « à vide » : on dit qu’elle est jouée à la case 0.',
      },
      inlays: {
        title: 'Les repères de touche',
        text: `Ces points fixes incrustés aident à compter : ils marquent les cases ${list(inlayCells)}.`,
      },
      travel: { text: 'Plus loin sur le manche…' },
      twelve: {
        title: `Case ${twelve}`,
        text: 'Ce repère de touche a deux points : il marque le milieu de la corde.',
      },
      end: { text: `Voilà votre ${short}. À vous de repérer ces éléments !` },
      missing: { text: `Le dessin de la ${short} n’a pas pu être chargé.` },
      // « Où poser les doigts » : une phrase par étape, le mot nouveau entre ** (en couleur).
      fingers: {
        resume: `Voici votre ${short}, telle que vous la voyez en la prenant en mains.`,
        openString: 'On l’a vu : une corde jouée sans appuyer fait sonner une **note à vide**.',
        fretted:
          'Appuyer avec un doigt dans une case : la même corde donne une autre note. C’est une **note frettée**.',
        dot: 'Ce rond montre où poser le doigt : dans ce jeu c’est une **pastille**. Placer un doigt dans la case, tout près de la frette, du côté du corps.',
        countStrings:
          'Pour situer une note, deux repères suffisent.\nD’abord la corde : 1, 2, on compte depuis le haut.',
        countCells: 'Puis la case : 1, 2, 3, on compte depuis le sillet.',
        position: (k, c) =>
          `Corde ${k}, case ${c} : ce point précis du manche s’appelle une **position de note**.`,
        otherString: () => 'Même case, autre corde : autre position, autre note.',
        openPosition: k => `Une note à vide a aussi sa position : corde ${k}, à vide.`,
        climb:
          'Écoutez : à chaque case vers le corps, la note monte. Une note plus haute est plus **aiguë** ; une note plus basse, plus **grave**.',
        extremes: `D’une corde à l’autre, même logique : la corde ${n}, la plus épaisse, est la plus grave ; la corde 1, la plus fine, la plus aiguë.`,
        diagram:
          'Dans les exercices, votre manche se présente ainsi, épuré : c’est le **diagramme du manche**. Mêmes cordes, mêmes cases, même sens : il se lit exactement pareil.',
      },
      // « Sept noms pour tout le manche » : les noms suivent la notation de l'élève.
      notes: {
        intro: 'Chaque note a un nom. Commençons par ceux de vos cordes à vide.',
        tuning: names =>
          `Les notes données par vos cordes à vide s’appellent **l’accordage**. Il se règle avec les mécaniques. Le vôtre est ${names.join(', ')}.`,
        follow: (k, name) => `Suivons la corde ${k}, de case en case, à partir de son ${name}.`,
        naturals: (series, C) =>
          `${series.join(', ')} : voici les **notes naturelles**. Sept noms, toujours dans cet ordre. Vous les connaissez peut-être en partant de ${C} ; ici, la série part simplement de ${series[0]}.`,
        EF: (a, b) => `De ${a} à ${b}, on avance d’une seule case.`,
        BC: (a, b) => `Même chose de ${a} à ${b}.`,
        pairs: 'Ce sont les deux seules paires de notes juxtaposées.',
        twoCells:
          'Partout ailleurs, on avance de deux cases d’une note naturelle à la suivante. La case du milieu a aussi un nom, avec un ♯ ou un ♭ : vous la rencontrerez au Niveau 1.',
        again: (last, first) =>
          `Après ${last}, la série recommence : ${first} revient pile sur le repère à deux points.`,
        diagram: pc =>
          `Retenez la règle : ${pc(4)}–${pc(5)} et ${pc(11)}–${pc(0)} se touchent, les autres sont à deux cases. Avec elle, vous retrouvez toutes les notes naturelles.`,
      },
      // « Même nom, autre hauteur ».
      octave: {
        twoSame: name => `Deux ${name} sur la même corde. Même nom… mais écoutez.`,
        height:
          'Le second est plus aigu. Grave ou aiguë, c’est ce qu’on appelle **la hauteur de note**.',
        octave:
          'Douze cases plus loin, on retombe sur le même nom, plus haut. Cet écart s’appelle **une octave**.',
        together:
          'Joués ensemble, ils se fondent presque en un seul son : l’un vibre **au double de la fréquence** de l’autre. Voilà pourquoi ils portent le même nom.',
        digits:
          'Pour les distinguer, on ajoute un chiffre au nom : **le chiffre d’octave**. Plus il est grand, plus la note est aiguë.',
        openFull: names =>
          `Vos cordes à vide ont, elles aussi, leur chiffre. Les voici en entier : ${names.join(', ')}.`,
        toDo: (C, a, b) =>
          `Le chiffre d’octave augmente toujours en passant à ${C} : ${a}, puis ${b}.`,
        diapason: A =>
          `Ce ${A} a une place à part : il vibre 440 fois par seconde (440 Hz) et sert de référence pour s’accorder. On l’appelle **le ${A} du diapason**.`,
        diagram:
          'Un nom, un chiffre, une position : vous avez de quoi lire tout le manche. À vous.',
      },
      // Animation 4 : textes de Clément, mot pour mot (18 déc. 2026).
      sharps: {
        naturals: `Voici les premières **notes naturelles** de votre instrument, sur la corde ${n}.`,
        gap: 'Entre Fa et Sol, pourtant, une case est restée vide.',
        ownNote: 'Cette case contient sa propre note.',
        sharp: 'Une case au-dessus de Fa, la note s’appelle Fa **dièse**, et s’écrit Fa♯.',
        flat: 'Vue depuis Sol, elle est une case au-dessous : elle s’appelle alors Sol **bémol**, et s’écrit Sol♭.',
        twoNames: 'Fa♯ ou Sol♭ : deux noms, une seule case, un seul son.',
        sharp2: 'Même chose entre Sol et La : Sol♯, ou La♭.',
        noGap:
          'Entre Mi et Fa, pas de case vide, donc pas de note entre les deux. Pareil entre Si et Do.',
        twelveNotes:
          'Ces cinq notes s’appellent les **notes altérées**. Avec les sept naturelles, cela fait douze notes, puis Mi revient à la case 12.',
        wheel:
          'Ces cinq notes s’appellent les **notes altérées**. Avec les sept naturelles, cela fait douze notes, puis Mi revient à la case 12.',
        exercises:
          'Dans les exercices, elles s’affichent en dièses. Les réglages vous laissent choisir les bémols, ou les deux.',
      },
      // Animation 5 (guitare 6 cordes ; à calculer par accordage à l'intégration).
      unison: {
        unisonOpen: 'Votre corde 2 à vide donne un Si2. Gardez ce son en tête.',
        unisonClimb: 'Corde 3, case 4 : encore Si2. Le **même son**, à une autre position.',
        unisonTogether:
          'Joués ensemble, ils ne font qu’un. Beaucoup de notes se jouent ainsi à plusieurs positions.',
        unisonPairs:
          'D’une corde à la suivante, c’est la case 5 qui rejoint la corde voisine à vide.',
        unisonException:
          'Une exception : entre votre corde de Sol et celle de Si, c’est la case 4.',
        // Consigne générale : à l'infinitif (règle de Clément, 18 déc. 2026), formulation à valider.
        rule: 'Dans les exercices, si la consigne nomme une corde, il faut jouer sur celle-là. Sinon, les deux positions sont justes.',
      },
      ...data.captions,
    };
  const [x0, , x1] = data.bounds;
  return {
    ...data,
    neckTop,
    neckBottom,
    stringY,
    fretX,
    nutAt,
    bridgeAt,
    cellX,
    inlayCells,
    twelve,
    frames,
    captions,
    tour: (data.tour || DEFAULT_TOUR).filter(s => !(s.show === 'parts' && !s.parts.length)),
    tours: { ...TOURS, ...data.tours },
    rasters: (data.rasters || [1024, 2048, 4096]).map(width => ({
      width,
      src: `./instruments/${data.id}-anatomy-${width}.webp`,
    })),
    artWidth: x1 - x0,
    closeZoom: data.closeZoom || 4,
  };
}

/** Caméra qui cadre un rectangle du monde dans la vue. */
export function fit([x0, y0, x1, y1], rotation = 180, margin = 0.92) {
  return {
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
    z: Math.min(VIEW.width / (x1 - x0), VIEW.height / (y1 - y0)) * margin,
    r: rotation,
  };
}
/** Zoom maximal pour que tout le dessin tienne dans la vue quand il est tourné de r degrés. */
export function fitRotated(bounds, r, margin = 0.92) {
  const [x0, y0, x1, y1] = bounds,
    w = x1 - x0,
    h = y1 - y0,
    a = (r * Math.PI) / 180,
    c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  return Math.min(VIEW.width / (w * c + h * s), VIEW.height / (w * s + h * c)) * margin;
}
export const cameraTransform = ({ x, y, z, r }) =>
  `translate(${VIEW.width / 2} ${VIEW.height / 2}) scale(${+z.toFixed(5)}) rotate(${+r.toFixed(3)}) translate(${+(-x).toFixed(3)} ${+(-y).toFixed(3)})`;

const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeInOutQuint = t => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
// Entrée (cubic-bezier(.22,.61,.36,1) approchée) et long freinage (easeOutExpo).
const easeOutEntry = t => 1 - (1 - t) ** 2.6;
const easeOutExpo = t => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
/** Interpolation de caméra : zoom en échelle logarithmique, pour un mouvement régulier à l'œil. */
export function mixCamera(a, b, t) {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), t)),
    r: lerp(a.r, b.r, t),
  };
}
const instrumentOf = page => anatomyInstrument(page.anatomy?.instrument || page.instrument);

/** Rappel affiché après une bonne réponse : le terme et sa description. */
export function anatomyRecall(page) {
  const t = anatomyTarget(page),
    C = instrumentOf(page).captions,
    topic = page.anatomy?.recall;
  if (page.anatomy?.good) return { text: page.anatomy.good };
  if (topic === 'stringNumbers') return { title: `Corde ${t.value}`, text: C.stringNumbers.text };
  if (topic === 'cellNumbers') return { title: `Case ${t.value}`, text: C.cellNumbers.text };
  if (t.kind === 'part') return C[t.value];
  if (t.kind === 'inlay') return C.twelve;
  return C[t.kind] || null;
}

/** Ce que montre une page de question : cadrage et élément en surbrillance. */
export function anatomyTarget(page) {
  const a = page.anatomy || {},
    values = a.values || [null];
  return {
    frame: a.frame || 'full',
    kind: a.kind,
    value: values[(page.variant || 0) % values.length],
  };
}

/** Balisage de la scène. Son contenu appartient au script (data-children-owned). */
export function anatomyMarkup(page) {
  const tour = page.visual === 'anatomy-tour',
    t = anatomyTarget(page),
    inst = instrumentOf(page),
    key = `anatomy-${page.id}-${page.variant || 0}`,
    a = page.anatomy || {},
    tourName = a.tour && inst.tours[a.tour] ? a.tour : 'instrument',
    label = tour
      ? tourName === 'fingers'
        ? `Animation : où poser les doigts sur le manche de la ${inst.short}.`
        : tourName === 'notes'
          ? `Animation : les noms des notes sur le manche de la ${inst.short}.`
          : tourName === 'octave'
            ? `Animation : hauteur, octave et chiffre d’octave sur la ${inst.short}.`
            : `Animation : la ${inst.short}, puis chacune de ses parties en surbrillance.`
      : t.kind === 'diagram'
        ? 'Le diagramme du manche, avec des pastilles.'
        : `La ${inst.short}, avec un élément en surbrillance.`,
    // Pastilles d'une question sur le diagramme du manche : [corde, case, texte éventuel].
    extra = `data-anatomy-tour="${esc(tourName)}" data-anatomy-dots="${esc(JSON.stringify(a.dots || []))}" data-anatomy-tuning="${esc(JSON.stringify(a.tuning || []))}" data-anatomy-notation="${esc(a.notation?.system || a.notation || 'latin')}"${a.openNames ? ' data-anatomy-open-names' : ''}`;
  // Pause/lecture et bascule « ×2 » : deux boutons ronds côte à côte, sous la scène.
  // « Passer » et « Revoir » vivent dans la barre de navigation (anatomyNavigation).
  const controls = tour
    ? `<p class="anatomy-caption" aria-live="polite"></p><div class="anatomy-controls"><button type="button" class="icon-button" data-anatomy-action="pause" aria-label="Mettre en pause">${icon('pause')}</button><button type="button" class="icon-button anatomy-speed" data-anatomy-speed aria-pressed="false" aria-label="Vitesse double" title="Vitesse double">×2</button></div>`
    : '';
  return `<div class="anatomy${tour ? ' is-tour' : ''}" data-view-key="${esc(key)}" data-children-owned data-anatomy-instrument="${esc(inst.id)}" data-anatomy-mode="${tour ? 'tour' : 'quiz'}" data-anatomy-frame="${esc(t.frame)}" data-anatomy-kind="${esc(t.kind || '')}" data-anatomy-value="${esc(t.value ?? '')}" data-anatomy-variant="${esc(page.variant || 0)}" ${extra}><div class="anatomy-stage"><svg class="anatomy-svg anatomy-art-svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}" aria-hidden="true"><g class="anatomy-camera"><g class="anatomy-art"></g></g></svg><canvas class="anatomy-raster" aria-hidden="true"></canvas><svg class="anatomy-svg anatomy-fx" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-label="${esc(label)}"><defs><linearGradient id="anatomy-hl-grad" x1=".933" y1=".75" x2=".067" y2=".25"><stop class="anatomy-hl-from" offset="0"/><stop class="anatomy-hl-to" offset="1"/></linearGradient></defs><g class="anatomy-camera"><g class="anatomy-diagram"></g><g class="anatomy-overlay"></g><g class="anatomy-dots"></g><g class="anatomy-labels"></g></g><g class="anatomy-screen"></g></svg>${tour ? '<div class="anatomy-progress"></div>' : ''}</div>${controls}</div>`;
}

// Par instrument : le dessin, téléchargé une fois, puis analysé une fois (vectorNodes).
const artRequests = new Map();
function artText(inst) {
  if (!artRequests.has(inst.id))
    artRequests.set(
      inst.id,
      fetch(inst.art)
        .then(r => (r.ok ? r.text() : Promise.reject(new Error('Dessin introuvable'))))
        .catch(error => {
          artRequests.delete(inst.id);
          throw error;
        }),
    );
  return artRequests.get(inst.id);
}
const loadArt = inst =>
  artText(inst).then(text =>
    text.slice(text.indexOf('>', text.indexOf('<svg')) + 1, text.lastIndexOf('</svg>')),
  );

/**
 * Performance (téléphones d'entrée de gamme, Moto g35). Trois couches superposées :
 * - le dessin vectoriel (SVG), net à tout zoom mais lourd à redessiner : il n'est affiché qu'à
 *   l'arrêt, quand aucune image pré-calculée n'est assez fine pour le cadrage ;
 * - une image pré-calculée du dessin (WebP, 1024/2048/4096 px de large, décodée hors du fil
 *   principal), peinte dans un canvas : c'est elle qui bouge avec la caméra ;
 * - les surbrillances et pastilles (SVG transparent) : leurs animations ne redessinent plus
 *   l'instrument.
 * Régénérer les images après toute retouche du dessin : python tools/anatomy/raster.py <id>
 * Gros plans de la visite (cases 1 à 3, case 12) : zoom closeZoom (4 par défaut).
 */
const bitmaps = new Map();
function loadBitmap(src) {
  if (!bitmaps.has(src))
    bitmaps.set(
      src,
      fetch(src)
        .then(r => (r.ok ? r.blob() : Promise.reject(new Error(src))))
        .then(blob => {
          if (globalThis.createImageBitmap) return createImageBitmap(blob);
          const img = new Image();
          img.src = URL.createObjectURL(blob);
          return img.decode().then(() => img);
        })
        .catch(() => {
          bitmaps.delete(src);
          return null;
        }),
    );
  return bitmaps.get(src);
}
// Le dessin vectoriel de chaque instrument, analysé une seule fois puis passé de scène en scène.
// Une seule scène le détient (vectorOwner) : elle seule peut l'afficher ou le masquer. Sans cela,
// une scène quittée en plein mouvement (minuterie de 150 ms) ré-affichait le dessin dans la page
// suivante, par-dessus son image : deux instruments à l'écran (retour du 13 déc., v0.40.26).
const vectorNodes = new Map();
const vectorOwner = new Map();
function vectorNode(inst) {
  if (!vectorNodes.has(inst.id))
    vectorNodes.set(
      inst.id,
      loadArt(inst)
        .then(markup => {
          const node = document.createElementNS(SVGNS, 'g');
          node.setAttribute('class', 'anatomy-vector');
          node.innerHTML = markup;
          return node;
        })
        .catch(error => {
          vectorNodes.delete(inst.id);
          throw error;
        }),
    );
  return vectorNodes.get(inst.id);
}
// Scènes en cours : celle dont la page a été remplacée est arrêtée au montage suivant (dispose).
const live = new Set();

const ABORT = Symbol('abort');
const mounted = new WeakMap();
// Dernier cadrage filmé (et son instrument) : la question suivante repart de là, sans revenir à
// la vue d'ensemble.
let lastCamera = null;
const el = (name, attrs = {}, parent) => {
  const n = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
};

// Temps de lecture : une fois le mouvement d’une étape terminé, son texte reste affiché 200 ms par
// mot, titre compris (règle de Clément du 18 déc. 2026 ; avant : 1 s fixe par texte). Un « mot »
// contient au moins une lettre ou un chiffre : « : », « … » ou « ♯ » seuls ne comptent pas.
export const READ_PER_WORD = 200;
export function readTime(caption) {
  if (!caption) return 0;
  const { title = '', text = '' } = typeof caption === 'string' ? { text: caption } : caption;
  const words = `${title} ${text}`
    .replace(/\*\*/g, '')
    .split(/[\s\u00a0\u202f]+/)
    .filter(w => /[\p{L}\p{N}]/u.test(w));
  return words.length * READ_PER_WORD;
}
/**
 * Étapes du scénario (step.show). Durées et courbes validées sur la basse : un nouvel instrument
 * ne les change pas, il choisit seulement quoi montrer.
 */
/** Corde et case (le sillet pour une note à vide) surbrillent ensemble. */
function crossing(scene, k, c) {
  scene.highlight('string', k);
  if (c) scene.highlight('cell', c);
  else scene.highlight('nut', 0);
}

const TOUR_STEPS = {
  // Apparition, corps à gauche : zoom avant continu, sans temps mort, jusqu'à la rotation.
  async intro(gen) {
    const z0 = this.whole(0).z;
    this.say(this.inst.captions.intro);
    await this.tween(
      2400 + this.read(),
      t => {
        this.setArtOpacity(Math.min(1, t * 5));
        this.setCamera({ ...this.cam, z: z0 * lerp(0.82, 1, t) });
      },
      gen,
      t => 1 - (1 - t) ** 1.6,
    );
  },
  // Rotation de 180°.
  async turn(gen) {
    this.say(this.inst.captions.turn);
    await this.rotate(1700, gen);
    await this.wait(1300 + this.read(), gen);
  },
  // Corps, tête, manche (instrument sans tête : la tête est sautée).
  async parts(gen, { parts }) {
    for (const part of parts.filter(p => this.inst.parts[p])) {
      this.clear();
      this.highlight('part', part);
      await this.step(gen, this.inst.captions[part], 2800, true);
    }
    this.clear();
  },
  // Zoom sur les premières cases.
  async closer(gen, { frame }) {
    this.say(this.inst.captions.closer);
    await this.moveCamera(fit(this.inst.frames[frame]), 1500, gen);
    await this.wait(500 + this.read(), gen);
  },
  // Corde, case, frette, sillet : un élément à la fois.
  async elements(gen, { items }) {
    for (const [kind, raw] of items) {
      const value = raw === 'lowest' ? this.inst.strings : raw;
      this.clear();
      this.highlight(kind, value);
      await this.step(gen, this.inst.captions[kind], 3000, true);
    }
    this.clear();
  },
  // Changement de cadrage sans légende.
  async frame(gen, { frame }) {
    await this.moveCamera(fit(this.inst.frames[frame]), 1200, gen);
  },
  async stringNumbers(gen) {
    this.say(this.inst.captions.stringNumbers);
    for (let n = 1; n <= this.inst.strings; n++) {
      this.stringChip(n);
      const line = this.highlight('string', n, { thin: true });
      line.style.opacity = '.55';
      await this.wait(380, gen);
    }
    await this.wait(2600 + this.read(), gen);
    this.clear('overlay');
  },
  async cellNumbers(gen, { count }) {
    this.say(this.inst.captions.cellNumbers);
    // Les numéros de corde s'effacent : le « 0 » du sillet ne doit pas se mêler à eux.
    const strings = [...this.labels.querySelectorAll('.anatomy-string-chip')];
    await this.tween(300, t => strings.forEach(n => (n.style.opacity = String(1 - t))), gen);
    strings.forEach(n => n.remove());
    for (let k = 1; k <= count; k++) {
      this.cellChip(k);
      await this.wait(300, gen);
    }
    await this.wait(2300 + this.read(), gen);
  },
  // Le sillet, case 0.
  async open(gen) {
    const { nut, neckTop, nutLine } = this.inst;
    this.say(this.inst.captions.open);
    this.highlight('nut', 0);
    const x = nutLine ? nutLine[0] : (nut[0] + nut[1]) / 2;
    this.chip(x, neckTop(x) - this.chipGap(), '0');
    await this.wait(3200 + this.read(), gen);
  },
  // Repères de touche : les numéros s'effacent, la caméra recule, puis chaque repère s'allume
  // avec le numéro de sa case.
  async inlays(gen, { frame }) {
    this.say(this.inst.captions.inlays);
    await this.fadeOut('labels', 300, gen);
    this.clear();
    await this.moveCamera(fit(this.inst.frames[frame]), 1400, gen);
    for (const k of this.inst.inlayCells) {
      this.highlight('inlay', k);
      this.cellChip(k);
      await this.wait(420, gen);
    }
    await this.wait(3000 + this.read(), gen);
  },
  // Déplacement jusqu'au repère à deux points.
  async twelve(gen, { frame }) {
    this.say(this.inst.captions.travel);
    await this.fadeOut('labels', 300, gen);
    this.clear();
    await this.moveCamera(fit(this.inst.frames[frame]), 1900, gen);
    this.highlight('inlay', this.inst.twelve);
    this.cellChip(this.inst.twelve);
    await this.step(gen, this.inst.captions.twelve, 3600, true);
  },
  // ---- « Où poser les doigts » (FINGERS_TOUR) ----
  // L'instrument entier : il apparaît en fondu (1,2 s) pendant un zoom lent et continu, parti de
  // loin, qui s'achève sur le cadrage où la visite l'a laissé (tête à gauche, corde 1 en haut).
  // On le voit en entier du début à la fin.
  async resume(gen) {
    const to = this.whole(180),
      from = { ...to, z: to.z * 0.55 },
      total = 4000 + readTime(this.lines.resume);
    this.setArtOpacity(0);
    this.setCamera(from);
    this.say(this.lines.resume);
    await this.tween(
      total,
      t => {
        this.setArtOpacity(Math.min(1, (t * total) / 1200));
        this.setCamera(mixCamera(from, to, 1 - (1 - t) ** 2));
      },
      gen,
      t => t,
    );
  },
  // Zoom sur les cases 0 à 5 ; la corde la plus grave surbrille sans sonner puis s'éteint, et
  // la pastille de cette corde se pose sur le sillet : elle sonne à vide.
  async openString(gen, { frame, string }) {
    const k = this.stringOf(string);
    // « near » : du sillet à la case 5 dans la largeur, pour que la pastille garde la taille du jeu.
    await this.moveCamera(
      frame === 'near' ? this.octaveCam(5) : fit(this.inst.frames[frame]),
      1500,
      gen,
    );
    this.clear();
    this.say(this.lines.openString);
    this.highlight('string', k);
    await this.wait(1600, gen);
    await this.fadeOut('overlay', 300, gen);
    this.dot = this.placeDot(k, 0);
    this.sound(k, 0);
    await this.wait(1800 + this.read(), gen);
  },
  // La pastille à vide disparaît, une autre se pose sur la case et sonne (sans alternance).
  async fretted(gen, { string, cell }) {
    const k = this.stringOf(string);
    this.say(this.lines.fretted);
    this.dropDot(this.dot);
    this.dot = this.placeDot(k, cell);
    this.sound(k, cell);
    await this.wait(1400 + this.read(), gen);
  },
  // La pastille pulse deux fois, comme une surbrillance de la visite : son fond part en onde.
  async dot(gen) {
    this.say(this.lines.dot);
    await this.wait(300, gen);
    for (let i = 0; i < 2; i++) {
      this.rippleDot(this.dot);
      await this.wait(1300, gen);
    }
    await this.wait(2600 + this.read(), gen);
  },
  // La corde : les numéros 1, 2… s'allument devant les cordes, puis la corde surbrille.
  async countStrings(gen, { string }) {
    const k = this.stringOf(string);
    this.say(this.lines.countStrings);
    await this.fadeDots(gen);
    this.counted = { strings: {}, cells: {} };
    for (let n = 1; n <= k; n++) {
      this.counted.strings[n] = this.stringChip(n).parentNode;
      await this.wait(450, gen);
    }
    this.highlight('string', k);
    await this.wait(2600 + this.read(), gen);
  },
  // Puis la case : les numéros 1, 2, 3 s'allument au-dessus des cases (ceux des cordes restent).
  async countCells(gen, { cell }) {
    this.say(this.lines.countCells);
    this.clear('overlay');
    for (let c = 1; c <= cell; c++) {
      this.counted.cells[c] = this.cellChip(c);
      await this.wait(380, gen);
    }
    this.highlight('cell', cell);
    await this.wait(2400 + this.read(), gen);
  },
  // Seuls restent les numéros de la corde 2 et de la case 3. La corde et la case surbrillent,
  // la pastille se pose à leur croisement et sonne, puis la surbrillance s'efface (pas les
  // numéros).
  async position(gen, { string, cell }) {
    const k = this.stringOf(string),
      { strings = {}, cells = {} } = this.counted || {};
    this.say(this.lines.position(k, cell));
    for (const [n, node] of Object.entries(strings)) if (+n !== k) this.dropLabel(node);
    for (const [c, node] of Object.entries(cells)) if (+c !== cell) this.dropLabel(node);
    this.marks = { k, c: cell, string: strings[k], cell: cells[cell] };
    this.clear('overlay');
    crossing(this, k, cell);
    await this.wait(900, gen);
    this.dot = this.placeDot(k, cell);
    this.sound(k, cell);
    await this.wait(1500, gen);
    await this.fadeOut('overlay', 400, gen);
    await this.wait(1000 + this.read(), gen);
  },
  // La pastille glisse jusqu'à une autre position et sonne ; les numéros suivent, sa corde et
  // sa case surbrillent puis s'effacent.
  async slide(gen, { string, cell, caption }) {
    const k = this.stringOf(string);
    this.say(this.lines[caption](k, cell));
    this.clear('overlay');
    this.positionLabels(k, cell);
    await this.glideDot(this.dot, k, cell, 750, gen);
    this.sound(k, cell);
    crossing(this, k, cell);
    await this.wait(1600, gen);
    await this.fadeOut('overlay', 400, gen);
    await this.wait(900 + this.read(), gen);
  },
  // Les numéros précédents s'effacent ; ceux des cases restent affichés pendant que la pastille
  // avance de case en case sur la corde 1 ; chaque case sonne un peu plus haut.
  async climb(gen, { string, to }) {
    const k = this.stringOf(string);
    this.say(this.lines.climb);
    await this.fadeOut('labels', 300, gen);
    this.marks = null;
    for (let c = 1; c <= to; c++) this.cellChip(c);
    await this.glideDot(this.dot, k, 0, 650, gen);
    this.sound(k, 0);
    await this.wait(550, gen);
    for (let c = 1; c <= to; c++) {
      await this.glideDot(this.dot, k, c, 260, gen);
      this.sound(k, c);
      await this.wait(330, gen);
    }
    await this.wait(2600 + this.read(), gen);
  },
  // Les numéros de corde restent affichés pendant que chaque corde, de la plus grave à la plus
  // aiguë, surbrille et sonne à vide.
  async extremes(gen) {
    const n = this.inst.strings;
    this.say(this.lines.extremes);
    await Promise.all([this.fadeDots(gen), this.fadeOut('labels', 300, gen)]);
    for (let k = 1; k <= n; k++) this.stringChip(k);
    for (let k = n; k >= 1; k--) {
      this.clear('overlay');
      this.highlight('string', k);
      this.sound(k, 0);
      await this.wait(850, gen);
    }
    await this.wait(2400 + this.read(), gen);
  },
  // Le dessin devient le diagramme du manche, au même cadrage : la tête disparaît, le bois devient
  // uni (frettes et cordes restent à leur place), puis le diagramme s'élargit verticalement.
  async diagram(gen, { caption = 'diagram', keep = false } = {}) {
    this.clear('overlay');
    this.clearHud();
    if (this.tourName === 'sharps') {
      // Les noms de la roue regagnent leurs pastilles (sans leurs encarts), puis toutes s'en vont.
      if (this.wheel) {
        for (const node of this.dotsLayer.children) if (node._tag) this.rename(node, '');
        await this.hideWheel(gen);
      }
      for (const node of [...this.dotsLayer.children]) this.dropDot(node);
      this.dot = null;
      this.setArtOpacity(1);
      await this.moveCamera(fit(this.inst.frames.start), 1100, gen);
    }
    this.forceRaster = true;
    this.useArt(false);
    // Numéros et pastilles disparaissent en même temps que la tête (sauf keep : pastilles gardées).
    if (!keep)
      for (const node of [...this.dotsLayer.children]) if (node.tagName === 'g') this.dropDot(node);
    if (!keep) this.dot = null;
    const labels = this.labels;
    await this.tween(
      700,
      t => {
        this.headAlpha = 1 - t;
        labels.style.opacity = String(1 - t);
        this.draw();
      },
      gen,
    );
    this.clear('labels');
    labels.style.opacity = '';
    const cap = this.lines[caption];
    this.say(typeof cap === 'function' ? cap(pc => this.pcName(pc)) : cap);
    this.buildDiagram();
    await this.tween(
      900,
      t => {
        this.diagramNode.style.opacity = String(t);
        this.setArtOpacity(1 - t * t);
      },
      gen,
    );
    this.setArtOpacity(0);
    await this.wait(300, gen);
    await this.tween(1300, t => this.layoutDiagram(t), gen);
    if (this.tourName === 'unison') return this.unisonRule(gen);
    await this.wait(3400 + this.read(), gen);
  },
  // ---- « Sept noms pour tout le manche » (NOTES_TOUR) ----
  // Le dessin entre sur le sillet, au cadrage des notes : entrée de l'app (fondu, 97 → 100 %).
  async notesIntro(gen) {
    const to = this.nearCam(0),
      from = { ...to, z: to.z * 0.97 };
    this.setCamera(from);
    this.setArtOpacity(0);
    this.say(this.lines.intro);
    await this.tween(
      500,
      t => {
        this.setArtOpacity(t);
        this.setCamera(mixCamera(from, to, t));
      },
      gen,
      t => 1 - (1 - t) ** 3,
    );
    await this.wait(this.read(), gen);
  },
  // Sans texte : chaque corde, de la plus grave à la plus aiguë, surbrille ; sa pastille se pose
  // au sillet, son nom à côté (sans chiffre d'octave), et sa note sonne. Deux temps par corde.
  async openNames(gen) {
    const n = this.inst.strings;
    this.say('');
    this.openDots = {};
    for (let k = n; k >= 1; k--) {
      this.clear('overlay');
      this.highlight('string', k);
      await this.wait(BEAT, gen);
      this.openDots[k] = this.nameDot(k, 0, this.nameOf(k, 0));
      this.sound(k, 0);
      await this.wait(BEAT, gen);
    }
    this.clear('overlay');
    await this.wait(400, gen);
  },
  // Les noms s'effacent, la caméra recule jusqu'à la tête, qui surbrille ; elle revient au
  // sillet, les noms reparaissent et l'accordage sonne en arpège.
  async tuningNames(gen) {
    const n = this.inst.strings,
      names = [],
      dots = Object.values(this.openDots || {});
    for (let k = n; k >= 1; k--) names.push(this.nameOf(k, 0).name);
    this.say(this.lines.tuning(names));
    this.fadeTo(dots, 0, gen, 300);
    await this.moveCamera(fit(this.headFrame()), 1100, gen);
    this.highlight('part', 'head');
    await this.wait(2200, gen);
    await this.fadeOut('overlay', 300, gen);
    await this.travel(0, 1100, gen);
    this.fadeTo(dots, 1, gen, 300);
    await this.wait(300, gen);
    for (let k = n; k >= 1; k--) {
      this.pulseDot(this.openDots?.[k]);
      this.sound(k, 0);
      await this.wait(BEAT, gen);
    }
    await this.wait(this.read(), gen);
  },
  // Seule reste la pastille de la corde grave.
  async followLowest(gen) {
    const { k } = this.lowestPlan();
    this.say(this.lines.follow(k, this.nameOf(k, 0).name));
    for (const [s, node] of Object.entries(this.openDots || {})) if (+s !== k) this.dropDot(node);
    this.dot = this.openDots?.[k];
    this.openDots = null;
    await this.wait(700, gen);
    this.pulseDot(this.dot);
    this.sound(k, 0);
    await this.wait(this.read(), gen);
  },
  // Un temps par case : une pastille sur chaque note naturelle, la case vide se tait ; la caméra
  // suit le long du manche. Puis la roue des jeux se forme, se parcourt depuis la note à vide et
  // se referme.
  async naturals(gen) {
    const { k, cells } = this.lowestPlan(),
      seven = cells.slice(0, 7),
      series = seven.map(c => this.nameOf(k, c).name);
    this.say(this.lines.naturals(series, this.pcName(0)));
    this.runDots = { [seven[0]]: this.dot };
    this.pulseDot(this.dot);
    this.sound(k, seven[0]);
    await this.wait(BEAT, gen);
    for (let c = seven[0] + 1; c <= seven[6]; c++) {
      this.pan(this.nearCam(c, 0.66), BEAT, gen);
      if (seven.includes(c)) {
        this.runDots[c] = this.nameDot(k, c, this.nameOf(k, c));
        this.sound(k, c);
      }
      await this.wait(BEAT, gen);
    }
    // Recul : la série entière dans la même image, du sillet à la case 12.
    await this.moveCamera(this.octaveCam(), 1000, gen);
    await this.wait(2 * BEAT, gen);
    await this.showWheel(
      seven.map(c => this.midiAt(k, c) % 12),
      gen,
      { from: seven.map(c => this.runDots[c]) },
    );
    await this.wait(300, gen);
    for (const [i, c] of seven.entries()) {
      this.pulseWheel(i);
      this.sound(k, c);
      await this.wait(BEAT, gen);
    }
    await this.closeWheel(gen);
    this.pulseWheel(0, DOWNBEAT);
    this.sound(k, seven[0] + 12);
    await this.wait(this.read(), gen);
  },
  // Mi–Fa, puis Si–Do : la caméra s'y rend, les deux cases surbrillent, les deux notes sonnent.
  async pair(gen, { which }) {
    const P = this.lowestPlan(),
      c = P[which],
      k = P.k;
    // La roue n'est encore là qu'au début de Mi–Fa.
    if (which === 'EF') await this.hideWheel(gen);
    this.clear('overlay');
    this.dropHops(gen);
    this.say(this.lines[which](this.nameOf(k, c).name, this.nameOf(k, c + 1).name));
    const dots = this.runDots || {};
    this.fadeTo(
      Object.entries(dots).map(([x, n]) => (+x === c || +x === c + 1 ? null : n)),
      0.4,
      gen,
    );
    this.fadeTo([dots[c], dots[c + 1]], 1, gen);
    await this.travel(c, 1100, gen, 0.45);
    await this.wait(300, gen);
    // Une flèche d'une pastille à l'autre : on avance d'une case (pas de case en surbrillance).
    this.pulseDot(dots[c]);
    this.sound(k, c);
    await this.hop(k, c, c + 1, gen, BEAT);
    this.pulseDot(dots[c + 1]);
    this.sound(k, c + 1);
    await this.wait(this.read(), gen);
  },
  // Les deux paires surbrillent ; la caméra revient lentement de l'une à l'autre, sans son.
  async pairs(gen) {
    const P = this.lowestPlan(),
      keep = [P.EF, P.EF + 1, P.BC, P.BC + 1],
      dots = this.runDots || {};
    this.clear('overlay');
    this.dropHops(gen);
    this.say(this.lines.pairs);
    this.fadeTo(
      Object.entries(dots).map(([x, n]) => (keep.includes(+x) ? null : n)),
      0.4,
      gen,
    );
    this.fadeTo(
      keep.map(x => dots[x]),
      1,
      gen,
    );
    for (const x of keep) this.highlight(x ? 'cell' : 'nut', x);
    await this.wait(900, gen);
    await this.moveCamera(this.octaveCam(), 1400, gen);
    await this.wait(this.read(), gen);
  },
  // Ailleurs, deux cases : Fa, la case vide (un temps muet), Sol.
  async twoCells(gen) {
    const P = this.lowestPlan(),
      c = P.two,
      k = P.k,
      dots = this.runDots || {};
    this.clear('overlay');
    this.say(this.lines.twoCells);
    this.fadeTo(
      Object.entries(dots).map(([x, n]) => (+x === c || +x === c + 2 ? null : n)),
      0.4,
      gen,
    );
    this.fadeTo([dots[c], dots[c + 2]], 1, gen);
    await this.travel(c + 1, 900, gen, 0.5);
    await this.wait(300, gen);
    // Deux flèches, une par case : la case du milieu, vide, se tait.
    this.pulseDot(dots[c]);
    this.sound(k, c);
    await this.hop(k, c, c + 1, gen, BEAT);
    await this.hop(k, c + 1, c + 2, gen, BEAT);
    this.pulseDot(dots[c + 2]);
    this.sound(k, c + 2);
    await this.wait(this.read(), gen);
  },
  // Après la dernière note de la série, la première revient sur le repère à deux points.
  async again(gen) {
    const { k, cells } = this.lowestPlan(),
      T = this.inst.twelve,
      last = cells.filter(c => c < T).at(-1),
      dots = this.runDots || {};
    this.clear('overlay');
    this.say(this.lines.again(this.nameOf(k, last).name, this.nameOf(k, T).name));
    this.dropHops(gen);
    this.fadeTo(Object.values(dots), 0.4, gen);
    await this.moveCamera(this.octaveCam(), 1200, gen);
    this.highlight('inlay', T);
    await this.wait(700, gen);
    this.fadeTo([dots[last]], 1, gen);
    this.pulseDot(dots[last]);
    this.sound(k, last);
    await this.wait(BEAT, gen);
    dots[T] = this.nameDot(k, T, this.nameOf(k, T));
    this.pulseDot(dots[T], DOWNBEAT);
    this.sound(k, T);
    await this.wait(this.read(), gen);
  },
  // Les noms s'effacent, retour aux cases 0 à 5, puis le passage au diagramme de l'animation 1.
  async notesEnd(gen) {
    this.clear('overlay');
    await this.fadeDots(gen);
    this.runDots = null;
    await this.moveCamera(fit(this.inst.frames.start), 1100, gen);
    await TOUR_STEPS.diagram.call(this, gen);
  },
  // ---- « Même nom, autre hauteur » (OCTAVE_TOUR) ----
  // Le dessin entre sur le sillet ; une pastille s'y pose, la caméra file jusqu'à la case 12,
  // une seconde pastille du même nom s'y pose. Sans son.
  async twoSame(gen) {
    const k = this.inst.strings,
      T = this.inst.twelve,
      to = this.octaveCam(),
      from = { ...to, z: to.z * 0.97 },
      label = this.nameOf(k, 0);
    this.setCamera(from);
    this.setArtOpacity(0);
    this.say(this.lines.twoSame(label.name));
    await this.tween(
      500,
      t => {
        this.setArtOpacity(t);
        this.setCamera(mixCamera(from, to, t));
      },
      gen,
      t => 1 - (1 - t) ** 3,
    );
    this.low = this.nameDot(k, 0, label);
    await this.wait(2 * BEAT, gen);
    this.high = this.nameDot(k, T, this.nameOf(k, T));
    await this.wait(this.read(), gen);
  },
  // Retour au sillet : la note à vide sonne ; la caméra repart, celle de la case 12 sonne.
  async height(gen) {
    const k = this.inst.strings,
      T = this.inst.twelve;
    this.say(this.lines.height);
    await this.wait(600, gen);
    this.pulseDot(this.low);
    this.sound(k, 0);
    await this.wait(2 * BEAT, gen);
    this.pulseDot(this.high);
    this.sound(k, T);
    await this.wait(this.read(), gen);
  },
  // Une pastille glisse du sillet à la case 12, deux cases par temps : chaque case sonne, son
  // numéro s'allume sous le manche et la caméra suit. À l'arrivée, le repère à deux points
  // surbrille. Puis plan large, le seul de l'animation : les deux notes dans la même image, et
  // l'arc de l'octave se trace de l'une à l'autre.
  async octaveRun(gen) {
    const k = this.inst.strings,
      T = this.inst.twelve,
      half = BEAT / 2,
      lift = this.chipPx() + 2;
    this.say(this.lines.octave);
    this.dropDot(this.high);
    await this.moveCamera(this.nearCam(0, 0.5, lift), 1100, gen);
    const runner = this.placeDot(k, 0);
    runner._low = true;
    await this.wait(400, gen);
    for (let c = 1; c <= T; c++) {
      this.cellChip(c);
      this.pan(this.nearCam(c, 0.6, lift), half, gen);
      await this.glideDot(runner, k, c, half * 0.75, gen);
      this.sound(k, c);
      await this.wait(half * 0.25, gen);
    }
    this.high = runner;
    this.setDotText(runner, this.nameOf(k, T), { fade: true });
    this.pulseDot(runner, DOWNBEAT);
    this.highlight('inlay', T);
    await this.wait(900, gen);
    await this.fadeOut('labels', 300, gen);
    await this.moveCamera(this.octaveCam(), 1000, gen);
    await this.linkDots(k, 0, T, gen);
    await this.wait(this.read(), gen);
  },
  // Les deux notes sonnent ensemble ; puis leurs deux ondes se tracent, l'une sous l'autre.
  async together(gen) {
    const k = this.inst.strings,
      T = this.inst.twelve;
    this.clear('overlay');
    this.say(this.lines.together);
    this.pulseDot(this.high, DOWNBEAT);
    this.chord([k, 0], [k, T]);
    await this.wait(2000, gen);
    await this.showWaves(
      [
        { label: this.nameOf(k, 0), periods: 3 },
        { label: this.nameOf(k, T), periods: 6 },
      ],
      gen,
    );
    await this.wait(this.read(), gen);
  },
  // Les ondes et le trait s'effacent, les deux pastilles restent : un chiffre s'ajoute à
  // chaque nom, sur un temps.
  async octaveDigits(gen) {
    const k = this.inst.strings,
      T = this.inst.twelve;
    this.say(this.lines.digits);
    await this.hideWaves(gen);
    for (const [i, c] of [0, T].entries()) {
      this.setWaveLabel(i, this.nameOf(k, c, true));
      this.sound(k, c);
      await this.wait(BEAT, gen);
    }
    this.setDotText(this.low, this.nameOf(k, 0, true));
    this.setDotText(this.high, this.nameOf(k, T, true));
    await this.wait(this.read(), gen);
  },
  // Retour au sillet : les noms complets des cordes à vide s'y posent, un par temps.
  async openFull(gen) {
    const n = this.inst.strings,
      names = [];
    for (let k = n; k >= 1; k--) {
      const { name, digit } = this.nameOf(k, 0, true);
      names.push(name + digit);
    }
    this.say(this.lines.openFull(names));
    await this.clearScreen(gen);
    this.dropDot(this.high);
    this.high = null;
    await this.travel(0, 1500, gen);
    this.openDots = { [n]: this.low };
    this.pulseDot(this.low);
    this.sound(n, 0);
    await this.wait(BEAT, gen);
    for (let k = n - 1; k >= 1; k--) {
      this.openDots[k] = this.nameDot(k, 0, this.nameOf(k, 0, true));
      this.sound(k, 0);
      await this.wait(BEAT, gen);
    }
    await this.wait(this.read(), gen);
  },
  // Sur la corde de La : la pastille avance à Si1, puis à Do2 ; le chiffre qui change passe à
  // la couleur d'accent, sur un temps appuyé.
  async toDo(gen) {
    const P = this.doPlan();
    if (!P) return this.wait(this.read(), gen);
    const { k, b, c } = P,
      B = this.nameOf(k, b, true),
      C = this.nameOf(k, c, true),
      dots = this.openDots || {},
      node = dots[k];
    this.say(this.lines.toDo(this.pcName(0), B.name + B.digit, C.name + C.digit));
    this.fadeTo(
      Object.entries(dots).map(([x, d]) => (+x === k ? null : d)),
      0.4,
      gen,
    );
    this.pan(this.nearCam(c, 0.72), 600, gen);
    await this.wait(600, gen);
    await this.glideDot(node, k, b, 400, gen);
    this.setDotText(node, B, { fade: true });
    this.pulseDot(node);
    this.sound(k, b);
    await this.wait(BEAT - 400 + BEAT, gen);
    await this.glideDot(node, k, c, 400, gen);
    this.setDotText(node, C, { fade: true, accent: true });
    this.pulseDot(node, DOWNBEAT);
    this.sound(k, c);
    this.doDot = node;
    await this.wait(this.read(), gen);
  },
  // Le La du diapason : une pastille se pose et sonne.
  async diapason(gen) {
    const at = this.diapasonAt();
    if (!at) return this.wait(this.read(), gen);
    const label = this.nameOf(at.k, at.c, true);
    this.say(this.lines.diapason(label.name));
    this.fadeTo([this.doDot], 0.4, gen);
    await this.travel(at.c, 900, gen, 0.72);
    const node = this.nameDot(at.k, at.c, label);
    this.pulseDot(node);
    this.sound(at.k, at.c);
    await this.wait(this.read(), gen);
  },
  // Les noms s'effacent, retour aux cases 0 à 5, puis le passage au diagramme de l'animation 1.
  async octaveEnd(gen) {
    this.clear('overlay');
    await this.fadeDots(gen);
    this.openDots = null;
    await this.moveCamera(fit(this.inst.frames.start), 1100, gen);
    await TOUR_STEPS.diagram.call(this, gen);
  },
  // ---- Animation 4 « Les notes du milieu » (SHARPS_TOUR), à 90 BPM ----
  // Le dessin entre (fondu et montée de 97 à 100 %) sur les cases 0 à 5, le numéro de la corde la
  // plus grave s'allume, puis ses notes naturelles se posent une par temps, avec leur nom.
  async naturals(gen) {
    const k = this.stringOf('lowest'),
      to = fit(this.inst.frames.start),
      from = { ...to, z: to.z * 0.97 };
    this.notes = {};
    this.say(this.lines.naturals);
    this.setCamera(from);
    await this.tween(
      500,
      t => {
        this.setArtOpacity(t);
        this.setCamera(mixCamera(from, to, t));
      },
      gen,
      easeOutEntry,
    );
    this.stringChip(k);
    await this.wait(250, gen);
    for (const c of this.naturalCells(k, 5)) {
      this.note(k, c);
      await this.wait(BEAT, gen);
    }
    await this.wait(readTime(this.lines.naturals), gen);
  },
  // Léger zoom (×1,15) centré sur la case vide, qui surbrille ; puis un temps de silence.
  async gap(gen, { cell }) {
    const k = this.stringOf('lowest');
    this.say(this.lines.gap);
    this.dropLabels();
    const p = this.spot(k, cell),
      to = { ...this.cam, x: p.x, z: this.cam.z * 1.15 };
    this.highlight('cell', cell);
    await this.moveCamera(to, 1100, gen);
    await this.wait(BEAT + readTime(this.lines.gap), gen);
  },
  // Une pastille se pose dans la case vide (sans son), puis Fa, la case, Sol sonnent tour à tour.
  async ownNote(gen, { cell }) {
    const k = this.stringOf('lowest');
    this.say(this.lines.ownNote);
    await this.fadeOut('overlay', 300, gen);
    this.notes[cell] = this.pill(k, cell, '');
    await this.wait(BEAT, gen);
    for (const c of [cell - 1, cell, cell + 1]) {
      this.beatPulse(this.notes[c]);
      this.sound(k, c);
      await this.wait(BEAT, gen);
    }
    await this.wait(readTime(this.lines.ownNote), gen);
  },
  // Fa sonne ; un arc se trace de Fa à la case ; la pastille prend le nom Fa♯ et sonne.
  async sharp(gen, { from, cell }) {
    const k = this.stringOf('lowest');
    this.say(this.lines.sharp);
    this.beatPulse(this.notes[from]);
    this.sound(k, from);
    await this.wait(2 * BEAT - 500, gen);
    this.arc = this.link(this.notes[from], this.notes[cell], 1);
    await this.wait(500, gen);
    this.rename(this.notes[cell], this.noteName(k, cell));
    this.beatPulse(this.notes[cell]);
    this.sound(k, cell);
    await this.wait(readTime(this.lines.sharp), gen);
  },
  // Même chose depuis Sol, par-dessous : la pastille devient Sol♭.
  async flat(gen, { from, cell }) {
    const k = this.stringOf('lowest');
    this.say(this.lines.flat);
    this.dropLink(this.arc);
    this.beatPulse(this.notes[from]);
    this.sound(k, from);
    await this.wait(2 * BEAT - 500, gen);
    this.arc = this.link(this.notes[from], this.notes[cell], -1);
    await this.wait(500, gen);
    this.rename(this.notes[cell], this.noteName(k, cell, true));
    this.beatPulse(this.notes[cell]);
    this.sound(k, cell);
    await this.wait(readTime(this.lines.flat), gen);
  },
  // Les deux noms alternent sur la même pastille (fondu croisé de 0,4 s, tenue de 1 s).
  async twoNames(gen) {
    const k = this.stringOf('lowest'),
      node = this.notes[2];
    this.say(this.lines.twoNames);
    this.dropLink(this.arc);
    this.rename(node, this.noteName(k, 2));
    this.sound(k, 2);
    await this.wait(1400, gen);
    this.rename(node, this.noteName(k, 2, true));
    await this.wait(1400, gen);
    this.rename(node, this.noteName(k, 2));
    await this.wait(readTime(this.lines.twoNames), gen);
  },
  // Retour aux cases 0 à 5 ; Sol♯ se pose à la case 4 et devient La♭.
  async sharp2(gen, { cell }) {
    const k = this.stringOf('lowest');
    this.say(this.lines.sharp2);
    await this.moveCamera(fit(this.inst.frames.start), 1100, gen);
    this.notes[cell] = this.pill(k, cell, this.noteName(k, cell));
    this.sound(k, cell);
    await this.wait(1500, gen);
    this.rename(this.notes[cell], this.noteName(k, cell, true));
    await this.wait(readTime(this.lines.sharp2), gen);
  },
  // Fa♯ et Sol♯ s'estompent. Mi–Fa surbrillent et sonnent ; puis Si et Do sur la corde voisine.
  async noGap(gen) {
    const k = this.stringOf('lowest'),
      j = k - 1;
    this.say(this.lines.noGap);
    for (const c of [2, 4]) this.dim(this.notes[c], 0.4);
    this.highlight('span', { k, c0: 0, c1: 1 });
    for (const c of [0, 1]) {
      this.beatPulse(this.notes[c]);
      this.sound(k, c);
      await this.wait(BEAT, gen);
    }
    await this.fadeOut('overlay', 300, gen);
    await this.wait(BEAT - 300, gen);
    const [si, doo] = this.naturalPair(j, 11, 0);
    this.extra = [];
    for (const c of [si, doo]) {
      this.extra.push(this.pill(j, c, this.noteName(j, c)));
      this.sound(j, c);
      await this.wait(BEAT, gen);
    }
    this.highlight('span', { k: j, c0: si, c1: doo });
    await this.wait(readTime(this.lines.noGap), gen);
  },
  // Dézoom sur les cases 0 à 12 (Clément, 19 déc. : la pastille n'est plus l'information
  // principale de ce plan, elle peut descendre sous les 8 px du jeu). Les noms sortent des
  // pastilles et se rangent sous le manche, dans l'encart du jeu : naturelles sur une rangée,
  // altérées sur la suivante. Les naturelles restantes se posent, puis les cinq altérées, une par
  // temps ; Mi revient à la case 12 sur un temps fort.
  async twelveNotes(gen) {
    const k = this.stringOf('lowest');
    this.say(this.lines.twelveNotes);
    for (const node of this.extra || []) this.dropDot(node);
    this.extra = [];
    await this.fadeOut('overlay', 300, gen);
    this.dropLabels();
    for (const node of Object.values(this.notes)) if (node?.isConnected) this.rename(node, '');
    await this.moveCamera(fit(this.inst.frames.twelveAll), 1900, gen);
    // Naturelles au premier rang sous le manche, altérées au second.
    for (const c of this.naturalCells(k, 11)) {
      if (!this.notes[c]?.isConnected) this.notes[c] = this.pill(k, c, '');
      this.rename(this.notes[c], this.noteName(k, c), 0);
    }
    for (const c of this.alteredCells(k, 11)) {
      if (this.notes[c]?.isConnected) {
        this.dim(this.notes[c], 1);
        this.beatPulse(this.notes[c]);
        this.rename(this.notes[c], this.noteName(k, c), 1);
      } else this.notes[c] = this.pill(k, c, this.noteName(k, c), 1);
      this.sound(k, c);
      await this.wait(BEAT, gen);
    }
    this.notes[12] = this.pill(k, 12, this.noteName(k, 12), 0);
    this.beatPulse(this.notes[12], true);
    this.sound(k, 12);
    await this.wait(readTime(this.lines.twelveNotes), gen);
  },
  // Plan 9b : la roue commune aux animations 2 et 3 (showWheel, choisie par Clément le 19 déc.),
  // à deux anneaux : les sept naturelles depuis la note de la corde, puis, un temps plus tard, les
  // cinq altérées. Chaque anneau pulse une fois, sur un temps.
  async wheel(gen) {
    this.say(this.lines.wheel);
    const k = this.stringOf('lowest'),
      open = this.tuning[this.inst.strings - k],
      // Rang d'une classe de hauteur à partir de la corde à vide (open est un numéro MIDI).
      cell = pc => (((pc - open) % 12) + 12) % 12,
      from = list => [...list].sort((a, b) => cell(a) - cell(b));
    const nat = from(NATURAL_PCS),
      alt = from(ALTERED_PCS);
    // Chaque pastille de la corde se change en son bouton (même transition que l'animation 2).
    await this.showWheel(nat, gen, {
      altered: alt,
      from: [...nat, ...alt].map(pc => this.notes[cell(pc)]),
    });
    for (let i = 0; i < 7; i++) this.pulseWheel(i);
    await this.wait(BEAT, gen);
    for (let i = 7; i < 12; i++) this.pulseWheel(i);
    await this.wait(BEAT, gen);
  },
  // ---- Animation 5 « Même son, autre corde » (UNISON_TOUR) ----
  async unisonOpen(gen) {
    const to = fit(this.inst.frames.start),
      from = { ...to, z: to.z * 0.97 };
    this.say(this.lines.unisonOpen);
    this.setCamera(from);
    await this.tween(
      500,
      t => {
        this.setArtOpacity(t);
        this.setCamera(mixCamera(from, to, t));
      },
      gen,
      easeOutEntry,
    );
    this.pair = [this.placeDot(2, 0)];
    this.beatPulse(this.pair[0]);
    this.sound(2, 0);
    await this.wait(readTime(this.lines.unisonOpen), gen);
  },
  // Une pastille part de la corde 3 à vide et monte case par case jusqu'à la case 4 (un temps par
  // case) ; les deux pastilles pulsent ensemble et une liaison les relie.
  async unisonClimb(gen) {
    this.say(this.lines.unisonClimb);
    const dot = this.placeDot(3, 0);
    this.sound(3, 0);
    for (let c = 1; c <= 4; c++) {
      await this.wait(BEAT - 400, gen);
      await this.glideDot(dot, 3, c, 400, gen);
      this.sound(3, c);
    }
    await this.wait(BEAT, gen);
    this.pair.push(dot);
    for (const node of this.pair) this.beatPulse(node);
    this.sound(2, 0);
    await this.wait(BEAT, gen);
    this.pairLink = this.link(this.pair[1], this.pair[0], 1);
    await this.wait(readTime(this.lines.unisonClimb), gen);
  },
  async unisonTogether(gen) {
    this.say(this.lines.unisonTogether);
    for (const node of this.pair) this.beatPulse(node, true);
    // Les deux Si2 ensemble : chord, pour que l'une ne coupe pas l'autre.
    this.chord([2, 0], [3, 4]);
    await this.wait(BEAT + readTime(this.lines.unisonTogether), gen);
  },
  // Les paires de la case 5, une après l'autre ; la précédente s'estompe.
  async unisonPairs(gen) {
    this.say(this.lines.unisonPairs);
    let prev = [...this.pair, this.pairLink];
    this.others = [];
    for (const node of prev) this.dim(node, 0.4);
    for (const k of this.fifthStrings()) {
      const a = this.placeDot(k + 1, 5);
      this.sound(k + 1, 5);
      await this.wait(BEAT, gen);
      const b = this.placeDot(k, 0);
      this.sound(k, 0);
      const l = this.link(a, b, 1);
      for (const node of prev)
        if (!this.pair.includes(node) && node !== this.pairLink) this.dim(node, 0.4);
      prev = [a, b, l];
      this.others.push(a, b, l);
      await this.wait(BEAT, gen);
    }
    await this.wait(readTime(this.lines.unisonPairs), gen);
  },
  // La paire Si2 revient ; à côté, « case 5 » se barre et « case 4 » entre.
  async unisonException(gen) {
    this.say(this.lines.unisonException);
    for (const node of this.others || [])
      node.classList?.contains('anatomy-link') ? this.dropLink(node) : this.dropDot(node);
    for (const node of [...this.pair, this.pairLink]) this.dim(node, 1);
    this.strike = this.replaceLabel(3, 4.5, 'case 5', 'case 4');
    this.sound(2, 0);
    await this.wait(BEAT, gen);
    this.sound(3, 4);
    await this.wait(readTime(this.lines.unisonException), gen);
  },
  // Dézoom sur l'instrument entier, puis le bouton Suivant (finish).
  async end(gen) {
    await this.fadeOut('labels', 250, gen);
    this.clear();
    await this.moveCamera(this.whole(180), 1900, gen);
  },
};

// Aides déjà montrées (questions du nom complet d'une corde à vide), par exemple.
const helpShown = new Set();
// Méthodes sans dessin, que la mesure des durées exécute pour de bon (boucles sur les cases).
const PURE = [
  'midiAt',
  'pcName',
  'nameOf',
  'lowestPlan',
  'doPlan',
  'diapasonAt',
  'noteName',
  'naturalCells',
  'alteredCells',
  'naturalPair',
  'fifthStrings',
  'unisonRule',
];
// Objet muet : absorbe tout ce qu'une étape dessine pendant la mesure de sa durée.
const MUTE = new Proxy(function () {}, {
  get: (_, k) =>
    k === Symbol.iterator
      ? () => [][Symbol.iterator]()
      : k === Symbol.toPrimitive
        ? () => 0
        : k === 'then'
          ? undefined
          : MUTE,
  apply: () => MUTE,
  set: () => true,
});
/**
 * Durée nominale (ms, vitesse 1) de chaque étape du scénario, sans rien dessiner : les étapes ne
 * mesurent le temps qu'avec wait, tween et leurs dérivés, que l'on additionne ici.
 */
async function tourDurations(inst, tour, ctx = {}) {
  const out = [];
  for (const step of tour) {
    let ms = 0,
      said = null;
    const add = n => ((ms += n), Promise.resolve()),
      timers = {
        say: c => void (said = c),
        read: () => readTime(said),
        wait: add,
        tween: add,
        rotate: add,
        moveCamera: (_, n) => add(n),
        fadeOut: (_, n) => add(n),
        step: (_, c, n, read) => ((said = c || said), add(n + (read ? readTime(c) : 0))),
        glideDot: (_, __, ___, n) => add(n),
        travel: (_, n) => add(n),
        fadeDots: () => add(300),
        showWheel: (pcs, _, { from = [], altered } = {}) =>
          add(
            600 +
              250 * pcs.length +
              (from.length ? 650 : 300) +
              (altered ? BEAT + 250 * altered.length + (from.length ? 650 : 300) : 0),
          ),
        linkDots: () => add(500),
        hop: (_, __, ___, ____, n = BEAT) => add(n),
        closeWheel: () => add(500),
        hideWheel: () => add(900),
        hideWaves: () => add(300),
        showWaves: () => add(600 + 250 + 700),
        clearScreen: () => add(300),
        guard: () => {},
        stringOf: v => stringOf(inst, v),
        lines: ctx.lines || inst.captions.fingers,
        tuning: ctx.tuning || [],
        notation: ctx.notation || 'latin',
        tourName: ctx.tourName,
      },
      dry = new Proxy(
        {},
        {
          get: (_, k) =>
            k === 'inst'
              ? inst
              : (timers[k] ?? (PURE.includes(k) ? AnatomyScene.prototype[k].bind(dry) : MUTE)),
        },
      );
    await TOUR_STEPS[step.show].call(dry, 0, step);
    out.push(ms);
  }
  return out;
}

class AnatomyScene {
  constructor(root, { onDone, onStart, reduced, playNote }) {
    Object.assign(this, { root, onDone, onStart, reduced, playNote });
    this.inst = anatomyInstrument(root.dataset.anatomyInstrument);
    this.mode = root.dataset.anatomyMode;
    this.tourName = root.dataset.anatomyTour || 'instrument';
    this.tour = this.inst.tours[this.tourName] || this.inst.tour;
    this.lines = this.inst.captions[this.tourName] || this.inst.captions.fingers;
    const json = v => {
      try {
        return JSON.parse(v || '[]');
      } catch {
        return [];
      }
    };
    this.tuning = json(root.dataset.anatomyTuning);
    this.notation = root.dataset.anatomyNotation || 'latin';
    this.quizDots = json(root.dataset.anatomyDots);
    this.headAlpha = 1;
    this.svg = root.querySelector('.anatomy-fx');
    this.artSvg = root.querySelector('.anatomy-art-svg');
    [this.artCamera, this.camera] = root.querySelectorAll('.anatomy-camera');
    this.art = root.querySelector('.anatomy-art');
    this.canvas = root.querySelector('.anatomy-raster');
    this.levels = [];
    this.overlay = root.querySelector('.anatomy-overlay');
    this.diagramLayer = root.querySelector('.anatomy-diagram');
    this.dotsLayer = root.querySelector('.anatomy-dots');
    this.labels = root.querySelector('.anatomy-labels');
    this.screen = root.querySelector('.anatomy-screen');
    this.caption = root.querySelector('.anatomy-caption');
    this.progress = root.querySelector('.anatomy-progress');
    // Pendant la visite : disque Lecture au centre quand l'image est en pause, pastille « ×2 » sous
    // la barre tant qu'un bord est tenu (gestes : bindHold). Purement visuels : les boutons sous la scène restent.
    this.progress?.insertAdjacentHTML(
      'afterend',
      `<span class="anatomy-paused" aria-hidden="true">${icon('play')}</span><span class="anatomy-boost" aria-hidden="true">×2<svg viewBox="0 0 24 24"><path d="M3 6l8 6-8 6zM12 6l8 6-8 6z"/></svg></span>`,
    );
    this.time = 0;
    this.paused = false;
    this.gen = 0;
    this.tasks = [];
    this.anims = [];
    this.speed = 1;
    this.baseSpeed = 1;
    this.prevCamera = lastCamera?.id === this.inst.id ? lastCamera.cam : null;
    this.cam = { ...this.whole(0) };
    root.addEventListener('click', e => {
      if (e.target.closest('[data-anatomy-speed]'))
        return this.setSpeed(this.baseSpeed === 2 ? 1 : 2);
      const b = e.target.closest('[data-anatomy-action]');
      if (!b) return;
      e.preventDefault();
      const action = b.dataset.anatomyAction;
      if (action === 'pause') this.togglePause();
    });
    if (this.mode === 'tour') this.bindHold(root.querySelector('.anatomy-stage'));
  }
  /**
   * Gestes sur l'image, pendant la visite seulement (décision de Clément, 18 décembre 2026) :
   * - centre (40 %), appui bref ou tenu : pause ou reprise ;
   * - bord gauche ou droit (30 % chacun), appui bref : étape précédente ou suivante ;
   * - bord tenu au-delà de HOLD_MS : ×2 jusqu'au relâcher, sans changer d'étape. Si le bouton ×2
   *   est déjà allumé, ou si la visite est en pause, un bord tenu ne fait rien.
   * Un doigt qui glisse (défilement) ne déclenche rien. Rien non plus une fois la visite finie.
   */
  bindHold(stage) {
    if (!stage) return;
    let down = null;
    const release = e => {
      clearTimeout(this.holdTimer);
      const d = down;
      down = null;
      if (!d) return;
      if (this.held) {
        this.held = false;
        this.root.classList.remove('is-boosted');
        return this.applySpeed();
      }
      if (e.type !== 'pointerup' || this.done || !this.alive()) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP_PX) return;
      if (!d.side) return this.togglePause();
      if (performance.now() - d.t < HOLD_MS) this.stepBy(d.side);
    };
    stage.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button > 0 || this.done) return;
      if (e.target.closest('.is-touchable')) return;
      clearTimeout(this.holdTimer);
      const r = stage.getBoundingClientRect(),
        side =
          e.clientX < r.left + r.width * EDGE ? -1 : e.clientX > r.right - r.width * EDGE ? 1 : 0;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), side };
      if (!side || this.paused || this.baseSpeed === 2) return;
      this.holdTimer = setTimeout(() => {
        if (!this.alive() || this.done || this.paused || !down) return;
        this.held = true;
        this.root.classList.add('is-boosted');
        this.applySpeed();
      }, HOLD_MS);
    });
    stage.addEventListener('pointerup', release);
    for (const type of ['pointercancel', 'pointerleave']) stage.addEventListener(type, release);
    stage.addEventListener('contextmenu', e => down && e.preventDefault());
  }
  async start() {
    live.add(this);
    this.measure();
    if (globalThis.ResizeObserver) {
      this.resizer = new ResizeObserver(() => {
        if (!this.alive()) return;
        this.sizeProgress();
        if (this.measure()) this.draw();
        if (this.diagramParts) this.layoutDiagram(this.diagT);
      });
      this.resizer.observe(this.canvas);
    }
    this.setArtOpacity(0);
    this.setCamera(this.cam);
    // La première image arrive vite (36 Ko) : la visite démarre dessus, sans à-coup.
    const first = this.prepareRaster();
    let node;
    try {
      node = await vectorNode(this.inst);
    } catch {
      if (!this.alive()) return;
      if (this.caption) this.caption.textContent = this.inst.captions.missing.text;
      this.onDone?.();
      return;
    }
    // Page déjà remplacée pendant le chargement : le dessin reste à la scène suivante.
    if (!this.alive()) return;
    this.vector = node;
    vectorOwner.set(this.inst.id, this);
    this.art.replaceChildren(node);
    this.usingRaster = undefined;
    this.useArt(true);
    await Promise.race([first, new Promise(r => setTimeout(r, 1500))]);
    if (!this.alive()) return;
    if (this.mode !== 'tour') return this.showQuiz();
    // « Passer » touché pendant le chargement : la visite finit au lieu de repartir du début.
    if (this.skipFirst) {
      this.started = true;
      return this.finish();
    }
    this.play();
  }
  /** Scène encore à l'écran et pas arrêtée. */
  alive() {
    return !this.disposed && this.root.isConnected;
  }
  ownsVector() {
    return !!this.vector && vectorOwner.get(this.inst.id) === this;
  }
  /**
   * Arrêt définitif (page remplacée) : horloge, attentes, minuteries, animations et observateur
   * s'arrêtent ; le dessin partagé est rendu. Les étapes en attente reçoivent ABORT et sortent.
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.holdTimer);
    this.gen++;
    for (const task of [...this.tasks]) task(this.time);
    this.tasks = [];
    cancelAnimationFrame(this.raf);
    this.raf = null;
    clearTimeout(this.restTimer);
    this.resizer?.disconnect();
    for (const a of this.anims) a.cancel();
    this.anims = [];
    if (vectorOwner.get(this.inst.id) === this) vectorOwner.delete(this.inst.id);
    live.delete(this);
  }
  /** Instrument entier, tourné de r degrés. */
  whole(r) {
    return { ...fit(this.inst.frames.full, r), z: fitRotated(this.inst.bounds, r) };
  }
  // ---- horloge : avance seulement quand la scène est visible et pas en pause ----
  loop(now) {
    if (!this.alive()) {
      this.raf = null;
      this.dispose();
      return;
    }
    if (this.last != null && !this.paused) this.time += Math.min(now - this.last, 64) * this.speed;
    this.last = now;
    for (const task of [...this.tasks]) task(this.time);
    this.drawProgress();
    this.raf = requestAnimationFrame(t => this.loop(t));
  }
  ensureLoop() {
    if (!this.raf) {
      this.last = null;
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
  }
  guard(gen) {
    if (gen !== this.gen || !this.alive()) throw ABORT;
  }
  wait(ms, gen) {
    if (this.skipping) return gen === this.gen ? Promise.resolve() : Promise.reject(ABORT);
    this.ensureLoop();
    const end = this.time + ms;
    return new Promise((resolve, reject) => {
      const task = time => {
        if (gen !== this.gen) {
          this.tasks.splice(this.tasks.indexOf(task), 1);
          return reject(ABORT);
        }
        if (time >= end) {
          this.tasks.splice(this.tasks.indexOf(task), 1);
          resolve();
        }
      };
      this.tasks.push(task);
    });
  }
  tween(ms, apply, gen, ease = easeInOut) {
    if (this.skipping && gen !== this.gen) return Promise.reject(ABORT);
    if (this.reduced || this.skipping || ms <= 0) {
      apply(1);
      return Promise.resolve();
    }
    this.ensureLoop();
    const start = this.time;
    return new Promise((resolve, reject) => {
      const task = time => {
        if (gen !== this.gen) {
          this.tasks.splice(this.tasks.indexOf(task), 1);
          return reject(ABORT);
        }
        const t = Math.min(1, (time - start) / ms);
        apply(ease(t));
        if (t >= 1) {
          this.tasks.splice(this.tasks.indexOf(task), 1);
          resolve();
        }
      };
      this.tasks.push(task);
    });
  }
  /** Taille du canvas et correspondance viewBox → pixels physiques (comme le SVG, « meet »). */
  measure() {
    const c = this.canvas,
      ratio = globalThis.devicePixelRatio || 1,
      w = Math.round((c.clientWidth || VIEW.width) * ratio),
      h = Math.round((c.clientHeight || VIEW.height) * ratio);
    if (this.box && c.width === w && c.height === h) return false;
    c.width = w;
    c.height = h;
    const k = Math.min(w / VIEW.width, h / VIEW.height);
    this.box = { k, ratio, ox: (w - VIEW.width * k) / 2, oy: (h - VIEW.height * k) / 2 };
    this.ctx = c.getContext('2d');
    return true;
  }
  /** Pixels d'écran physiques par unité du dessin, à zoom 1. */
  devicePx() {
    return this.box?.k || 1;
  }
  /** Largeur d'image qu'il faut pour le zoom z, en pixels physiques. */
  need(z = this.cam.z) {
    return this.inst.artWidth * this.devicePx() * z;
  }
  /** Images du dessin : d'abord celle de la vue d'ensemble, puis celle des gros plans. */
  prepareRaster() {
    const R = this.inst.rasters,
      pick = z => R.find(l => l.width >= this.need(z)) || R.at(-1),
      wanted = [...new Set([pick(fitRotated(this.inst.bounds, 0)), pick(this.inst.closeZoom)])];
    const load = level =>
      loadBitmap(level.src).then(bitmap => {
        if (!bitmap || !this.alive()) return;
        this.levels = [...this.levels, { width: level.width, bitmap }].sort(
          (a, b) => a.width - b.width,
        );
        this.usingRaster = undefined;
        this.useArt(!this.moving);
      });
    const first = load(wanted[0]);
    first.then(() => wanted.slice(1).forEach(load));
    return first;
  }
  /** Image pendant les mouvements ; à l'arrêt, image si elle est assez fine, sinon vectoriel. */
  useArt(rest) {
    if (!this.alive()) return;
    const own = this.ownsVector(),
      best = this.levels.at(-1),
      raster = !!best && (this.forceRaster || !rest || !own || this.need() <= best.width * 1.02);
    if (raster === this.usingRaster) return;
    this.usingRaster = raster;
    this.canvas.style.visibility = raster ? '' : 'hidden';
    if (own) this.vector.style.display = raster ? 'none' : '';
    if (raster) this.draw();
    else this.artCamera.setAttribute('transform', cameraTransform(this.cam));
  }
  /** Peint l'image la plus petite qui couvre le cadrage (la plus grande sinon). */
  draw() {
    if (!this.usingRaster || !this.ctx) return;
    const { ctx, box, cam } = this,
      need = this.need(),
      level = this.levels.find(l => l.width >= need) || this.levels.at(-1),
      [x0, y0, x1, y1] = this.inst.bounds;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(
      new DOMMatrix()
        .translate(box.ox, box.oy)
        .scale(box.k)
        .translate(VIEW.width / 2, VIEW.height / 2)
        .scale(cam.z)
        .rotate(cam.r)
        .translate(-cam.x, -cam.y),
    );
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (this.headAlpha >= 1) return ctx.drawImage(level.bitmap, x0, y0, x1 - x0, y1 - y0);
    // La tête s'efface (passage au diagramme) : le dessin est peint en deux, coupé au sillet.
    const cut = this.inst.nutLine ? Math.max(...this.inst.nutLine) + 3 : this.inst.nut[1];
    for (const [a, b, alpha] of [
      [x0, cut, 1],
      [cut, x1, this.headAlpha],
    ]) {
      if (alpha <= 0) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.rect(a, y0, b - a, y1 - y0);
      ctx.clip();
      ctx.drawImage(level.bitmap, x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
    }
  }
  setArtOpacity(v) {
    this.canvas.style.opacity = this.artSvg.style.opacity = String(v);
  }
  setCamera(c) {
    if (this.disposed) return;
    this.cam = c;
    lastCamera = { id: this.inst.id, cam: c };
    this.camera.setAttribute('transform', cameraTransform(c));
    this.rowTags();
    for (const node of this.dotsLayer?.children || [])
      if (node._at) this.positionDot(node, node._at);
    if (!this.levels.length) {
      this.artCamera.setAttribute('transform', cameraTransform(c));
      return;
    }
    // La caméra bouge : image. Elle s'arrête depuis 150 ms : choix de l'arrêt.
    this.moving = true;
    this.useArt(false);
    this.draw();
    clearTimeout(this.restTimer);
    this.restTimer = setTimeout(() => {
      this.moving = false;
      this.useArt(true);
    }, 150);
  }
  moveCamera(to, ms, gen, ease = easeInOut) {
    const from = { ...this.cam };
    return this.tween(ms, t => this.setCamera(mixCamera(from, to, t)), gen, ease);
  }
  /** Rotation de 180° sur place, sans changer de zoom : l'instrument peut sortir du cadre en tournant. */
  rotate(ms, gen) {
    const from = { ...this.cam };
    return this.tween(
      ms,
      t => this.setCamera({ ...from, r: lerp(from.r, 180, t) }),
      gen,
      easeInOutQuint,
    );
  }
  animate(node, frames, options) {
    if (this.reduced || !node.animate) return null;
    const a = node.animate(frames, {
      fill: 'forwards',
      easing: 'cubic-bezier(.2,.8,.2,1)',
      ...options,
    });
    a.playbackRate = this.speed;
    if (this.paused) a.pause();
    this.anims.push(a);
    a.finished.then(
      () => (this.anims = this.anims.filter(x => x !== a)),
      () => {},
    );
    return a;
  }
  /** Pixels d'écran par unité du monde, au zoom courant. */
  px(z = this.cam.z) {
    const w = this.svg.getBoundingClientRect().width || VIEW.width;
    return (w / VIEW.width) * z;
  }
  say(caption) {
    this.said = caption;
    if (!this.caption) return;
    const { title, text } = typeof caption === 'string' ? { text: caption } : caption;
    this.caption.replaceChildren();
    if (title) {
      const term = document.createElement('strong');
      term.className = 'anatomy-term';
      term.textContent = title;
      this.caption.append(term);
    }
    // Légende en une phrase : le mot nouveau, écrit **ainsi**, s'affiche en couleur dans la phrase.
    const body = document.createElement('span');
    // « \n » = retour à la ligne voulu par le scénario ; les insécables viennent de typography.js.
    const plain = part =>
      part.split('\n').forEach((line, j) => {
        if (j) body.append(document.createElement('br'));
        if (line) body.append(line);
      });
    String(text)
      .split(/\*\*(.+?)\*\*/)
      .forEach((part, i) => {
        if (!(i % 2)) return plain(part);
        const word = document.createElement('strong');
        word.className = 'anatomy-word';
        word.textContent = part;
        body.append(word);
      });
    this.caption.append(body);
    this.caption.animate?.(
      [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: this.reduced ? 0 : 320, easing: 'ease-out' },
    );
  }
  clear(layer = 'both') {
    for (const a of this.anims) a.cancel();
    this.anims = [];
    if (layer !== 'labels') this.overlay.replaceChildren();
    if (layer !== 'overlay') this.labels.replaceChildren();
  }
  fadeOut(layer, ms, gen) {
    const g = layer === 'labels' ? this.labels : this.overlay;
    return this.tween(ms, t => (g.style.opacity = String(1 - t)), gen).then(() => {
      this.clear(layer);
      g.style.opacity = '';
    });
  }
  // ---- pastilles de note, son et diagramme du manche (« Où poser les doigts ») ----
  stringOf(v) {
    return stringOf(this.inst, v);
  }
  /** Fait entendre la note de la corde k à la case c (0 = à vide), sauf pendant un saut. */
  sound(k, c) {
    if (this.skipping) return;
    const open = this.tuning[this.inst.strings - k];
    if (Number.isFinite(open)) this.playNote?.(open + c);
  }
  /** Plusieurs notes ensemble ([corde, case]…) : un seul appel, pour qu'aucune ne coupe l'autre. */
  chord(...notes) {
    if (this.skipping) return;
    const midis = notes
      .map(([k, c]) => this.tuning[this.inst.strings - k] + c)
      .filter(Number.isFinite);
    if (midis.length) this.playNote?.(midis);
  }
  /** Retour à l'état de départ du scénario : dessin entier, ni diagramme, ni pastille. */
  resetLesson() {
    this.headAlpha = 1;
    this.forceRaster = false;
    this.diagT = 0;
    this.diagramNode = null;
    this.dot = null;
    this.marks = this.counted = null;
    this.openDots = this.runDots = this.wheel = this.low = this.high = this.hops = null;
    this.screen?.replaceChildren();
    this.root?.querySelector('.anatomy-wheel-layer')?.remove();
    if (this.camera) this.camera.style.opacity = '';
    this.diagramLayer?.replaceChildren();
    this.dotsLayer?.replaceChildren();
    if (this.dotsLayer) this.dotsLayer.style.opacity = '';
    this.usingRaster = undefined;
    this.useArt(true);
  }
  /** Bord haut et bas de la touche, et ordonnée des cordes : dessin, puis diagramme étiré. */
  edge(x, side) {
    const I = this.inst,
      y = side ? I.neckBottom(x) : I.neckTop(x);
    if (!this.diagT || !this.rect) return y;
    return lerp(y, side ? this.rect.bottom : this.rect.top, this.diagT);
  }
  sy(k, x) {
    const y = this.inst.stringY(k, x);
    if (!this.diagT || !this.rect) return y;
    const { top, bottom, f } = this.rect;
    return lerp(y, top + f[k] * (bottom - top), this.diagT);
  }
  /** Point d'une position : milieu de la case, ou sur le sillet pour une note à vide. */
  spot(k, c) {
    const I = this.inst,
      // Comme dans les exercices (core.js, centers) : aux deux tiers de la case, près de la frette.
      x = c
        ? I.fretX(c - 1) + ((I.fretX(c) - I.fretX(c - 1)) * 2) / 3
        : I.nutLine
          ? I.nutAt(k) - 1.5
          : (I.nut[0] + I.nut[1]) / 2;
    return { x, y: this.sy(k, x) };
  }
  /**
   * Cadrage rapproché sur la case c : le manche occupe les deux tiers de la hauteur de la scène
   * (écart entre cordes de 16 px au moins sur téléphone, donc la pastille exacte du jeu) ; la case
   * se tient aux trois quarts droits du cadre pour garder les notes précédentes en vue.
   */
  dotR(numbered = false) {
    const gap = this.gapPx();
    return (numbered ? Math.max(10, Math.min(12, gap * 0.3)) : noteDotRadius(gap)) / this.px();
  }
  /** Écart entre deux cordes à l'écran (px), là où la caméra regarde le manche. */
  gapPx() {
    const I = this.inst,
      a = I.fretX(I.twelve),
      b = I.nut[1],
      x = Math.max(Math.min(a, b), Math.min(Math.max(a, b), this.cam.x));
    return Math.abs(this.sy(1, x) - this.sy(2, x)) * this.px();
  }
  placeDot(k, c, text = '') {
    const outer = el(
        'g',
        { class: text ? 'anatomy-note is-numbered' : 'anatomy-note' },
        this.dotsLayer,
      ),
      inner = el('g', {}, outer);
    el('circle', { class: 'anatomy-dot' }, inner);
    if (text)
      el('text', { 'text-anchor': 'middle', 'font-weight': '700' }, inner).textContent = text;
    Object.assign(outer, { k, c });
    this.positionDot(outer);
    // Apparition des jeux (interaction.css, dot-enter) : le même « pop », partout.
    this.animate(
      inner,
      [
        { opacity: 0, transform: 'scale(0.18)' },
        { opacity: 1, transform: 'scale(1.28)', offset: 0.6 },
        { transform: 'scale(0.94)', offset: 0.82 },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.18, 0.8, 0.3, 1)' },
    );
    return outer;
  }
  /** Disparition des jeux (interaction.css, dot-leave) : la pastille grandit en s'effaçant. */
  dropDot(node) {
    if (!node?.isConnected) return;
    if (node._tag)
      this.animate(node._tag, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 300,
        fill: 'forwards',
      });
    const a = this.animate(
      node.firstChild,
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.65)' },
      ],
      { duration: 560, easing: 'cubic-bezier(0.18, 0.6, 0.3, 1)' },
    );
    if (a) a.onfinish = a.oncancel = () => node.remove();
    else node.remove();
  }
  positionDot(node, at = this.spot(node.k, node.c)) {
    const s = 1 / this.px(),
      circle = node.querySelector('circle'),
      text = node.firstChild.querySelector('text'),
      r = this.dotR(!!text);
    // Position retenue : la caméra peut bouger ensuite, la pastille garde sa taille à l'écran.
    node._at = at;
    node.setAttribute('transform', `translate(${at.x} ${at.y}) rotate(${-this.cam.r})`);
    circle.setAttribute('r', r.toFixed(3));
    circle.setAttribute('stroke-width', (2 * s).toFixed(3));
    if (text) {
      text.setAttribute('font-size', (r * 1.15).toFixed(3));
      text.setAttribute('y', (r * 0.4).toFixed(3));
    }
    this.layoutTag(node, r, s);
  }
  pulseDot(node, peak = 1.45) {
    if (!node) return;
    this.animate(
      node.firstChild,
      [
        { transform: 'scale(1)' },
        { transform: `scale(${peak})`, offset: 0.4 },
        { transform: 'scale(1)' },
      ],
      { duration: 700, easing: 'cubic-bezier(.65,0,.35,1)' },
    );
  }
  /**
   * Onde de la pastille, comme celle d'une surbrillance de la visite (reveal) : son fond s'étend
   * de RIPPLE_PX pixels d'écran en s'effaçant, la pastille reste en place.
   */
  rippleDot(node) {
    if (!node) return;
    const dot = node.querySelector('.anatomy-dot'),
      ring = dot.cloneNode(),
      wave = { duration: 2300, fill: 'none', easing: 'linear' };
    ring.setAttribute('class', 'anatomy-dot-ripple');
    ring.setAttribute('stroke-width', '0');
    dot.before(ring);
    this.animate(
      ring,
      [{ strokeWidth: 0, easing: ZOOM_OUT }, { strokeWidth: (2 * RIPPLE_PX) / this.px() }],
      wave,
    );
    const fade = this.animate(ring, [{ opacity: 0.35, easing: FLASH_OUT }, { opacity: 0 }], wave);
    if (fade) fade.onfinish = fade.oncancel = () => ring.remove();
    else ring.remove();
  }
  /** La pastille glisse d'une position à l'autre (ease-in-out). */
  glideDot(node, k, c, ms, gen) {
    if (!node) return Promise.resolve();
    const a = node._at || this.spot(node.k, node.c),
      b = this.spot(k, c);
    Object.assign(node, { k, c });
    return this.tween(
      ms,
      t => this.positionDot(node, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }),
      gen,
    );
  }
  fadeDots(gen) {
    for (const node of [...this.dotsLayer.children]) if (node.tagName === 'g') this.dropDot(node);
    this.dot = null;
    return this.wait(300, gen);
  }
  // ---- noms des notes, roue, liaisons et ondes (« Sept noms… », « Même nom, autre hauteur ») ----
  /** Note (midi) de la corde k à la case c. */
  midiAt(k, c) {
    return this.tuning[this.inst.strings - k] + c;
  }
  /** Nom d'une classe de hauteur (0 = Do) dans la notation de l'élève. */
  pcName(pc) {
    return noteName(pc, this.notation);
  }
  /** Nom de la note de la corde k à la case c ; avec son chiffre d'octave si full. */
  nameOf(k, c, full = false) {
    const m = this.midiAt(k, c);
    return { name: noteName(m, this.notation), digit: full ? octaveNumber(m, this.notation) : '' };
  }
  /** Corde la plus grave de 0 à 12 : cases des notes naturelles et paires qui se touchent. */
  lowestPlan() {
    const k = this.inst.strings,
      open = this.midiAt(k, 0),
      nat = c => NATURAL_PCS.includes((open + c) % 12),
      cells = [];
    for (let c = 0; c <= 12; c++) if (nat(c)) cells.push(c);
    const pair = pc => cells.find(c => (open + c) % 12 === pc && nat(c + 1)),
      two = cells.find(c => c > 0 && nat(c + 2) && !nat(c + 1));
    return { k, cells, EF: pair(4), BC: pair(11), two };
  }
  /** Corde dont la série croise Do dans les cases 1 à 5 (Si1 puis Do2 sur la corde de La). */
  doPlan() {
    for (let k = this.inst.strings; k >= 1; k--) {
      const open = this.midiAt(k, 0);
      if (!NATURAL_PCS.includes(open % 12)) continue;
      for (let c = 1; c <= 5; c++)
        if ((open + c) % 12 === 0 && (open + c - 1) % 12 === 11) return { k, b: c - 1, c };
    }
    return null;
  }
  /** Position du La du diapason (La 440 Hz, midi 69) dans les cases 0 à 5, corde la plus aiguë. */
  diapasonAt() {
    for (let k = 1; k <= this.inst.strings; k++) {
      const c = 69 - this.midiAt(k, 0);
      if (c >= 0 && c <= 5) return { k, c };
    }
    return null;
  }
  /**
   * Cadrage des notes. Comme le manche des jeux, celui du dessin remplit la scène en hauteur
   * (les deux tiers) et ne rétrécit jamais pour montrer plus de cases : la pastille et l'encart
   * y gardent les mesures des jeux. Quand la suite est plus loin, la caméra s'y déplace le long
   * du manche (travel, pan), comme le manche défilant des jeux. La case c vient à la fraction
   * `at` de la largeur ; la caméra ne dépasse pas le sillet, où reste la place des encarts.
   */
  nearCam(c = 0, at = 0.5, lift = 0) {
    const I = this.inst,
      xc = c ? I.cellX(Math.min(c, I.twelve)) : I.nut[1],
      z = (0.66 * VIEW.height) / Math.abs(I.neckBottom(xc) - I.neckTop(xc)),
      dir = Math.sign(I.nut[1] - I.fretX(I.twelve)) || 1,
      // Place à gauche du sillet : une pastille, son écart et l'encart le plus long (« Sol2 »).
      room = (8 + 6 + 42 + 10) * this.unit(),
      edge = I.nut[1] + (dir * (room - VIEW.width / 2)) / z,
      want = xc + (dir * (at - 0.5) * VIEW.width) / z,
      x = dir > 0 ? Math.min(want, edge) : Math.max(want, edge);
    // Le manche un peu plus bas que le milieu : la barre de progression est en haut.
    return {
      x,
      y: (I.neckTop(xc) + I.neckBottom(xc)) / 2 + ((5 - lift) * this.unit()) / z,
      z,
      r: 180,
    };
  }
  /**
   * Plan large de l'octave : du sillet à la case 12 dans la largeur de la scène, la place de
   * l'encart à gauche. Le manche y est plus petit : la pastille et l'encart le suivent, dans la
   * proportion des jeux (noteDotRadius).
   */
  octaveCam(to) {
    const I = this.inst,
      u = this.unit(),
      left = (8 + 6 + 30 + 10) * u,
      right = 22 * u,
      xa = I.nut[1],
      xb = to ? I.fretX(to) : I.cellX(I.twelve),
      dir = Math.sign(xa - xb) || 1,
      z = (VIEW.width - left - right) / Math.abs(xa - xb),
      xm = (xa + xb) / 2;
    return {
      x: xa - (dir * (VIEW.width / 2 - left)) / z,
      y: (I.neckTop(xm) + I.neckBottom(xm)) / 2 - (4 * u) / z,
      z,
      r: 180,
    };
  }
  /** La caméra se rend à la case c, au cadrage des notes. */
  travel(c, ms, gen, at = 0.5) {
    return this.moveCamera(this.nearCam(c, at), ms, gen);
  }
  /** Déplacement d'accompagnement, à vitesse constante, sans attendre (la caméra suit). */
  pan(cam, ms, gen) {
    const from = this.cam;
    this.tween(
      ms,
      t => this.setCamera(mixCamera(from, cam, t)),
      gen,
      t => t,
    ).catch(() => {});
  }
  /** Sillet, cases 0 à 5 et tête entière (les mécaniques). */
  headFrame() {
    const s = this.inst.frames.start,
      h = this.inst.headBox;
    if (h)
      return [s[0], Math.min(s[1], h[1] - 6), Math.max(s[2], h[2] + 6), Math.max(s[3], h[3] + 6)];
    try {
      const probe = el('use', { href: '#' + this.inst.parts.head }, this.overlay),
        b = probe.getBBox();
      probe.remove();
      if (b.width)
        return [
          s[0],
          Math.min(s[1], b.y - 6),
          Math.max(s[2], b.x + b.width + 6),
          Math.max(s[3], b.y + b.height + 6),
        ];
    } catch {
      // Dessin pas encore chargé : cadrage par défaut.
    }
    return [s[0], s[1], this.inst.bounds[2], s[3]];
  }
  /** Pastille de note et son nom à côté, comme en jeu (chiffre d'octave à la suite du nom). */
  nameDot(k, c, label, side) {
    const node = this.placeDot(k, c);
    node._low = k === this.inst.strings;
    if (side) node._side = side;
    this.setDotText(node, label);
    return node;
  }
  /**
   * Écrit ou change le nom d'une pastille. Comme en jeu (neck-view.js, noteTagSVG) : la pastille
   * reste vide, son nom s'écrit à côté dans un petit encart. accent : le chiffre d'octave est
   * mis en avant.
   */
  setDotText(node, { name = '', digit = '' } = {}, { accent = false, fade = false } = {}) {
    if (!node) return;
    const fresh = !node._tag,
      tag = (node._tag ||= this.tagNode(node)),
      text = tag.querySelector('text');
    text.replaceChildren(name);
    if (digit) {
      const t = el('tspan', { class: accent ? 'anatomy-digit is-accent' : 'anatomy-digit' }, text);
      t.textContent = digit;
    }
    node.dataset.len = String((name + digit).length);
    // Côté de l'encart, choisi une fois : à gauche comme en jeu, à droite si le bord est trop près.
    if (fresh && !node._side && node._at) {
      const m = noteTagBox(Number(node.dataset.len), this.gapPx()),
        left = this.worldToView(node._at).x / this.unit();
      node._side = left - this.dotR() * this.px() - m.gap - m.w < 4 ? 'right' : 'left';
    }
    this.rowTags();
    for (const n of this.dotsLayer.children)
      if (n._low && n._tag && n._at) this.positionDot(n, n._at);
    this.positionDot(node, node._at);
    if (fresh || fade)
      this.animate(tag, [{ opacity: 0 }, { opacity: 1 }], { duration: fade ? 400 : 240 });
  }
  /** Rang des encarts rangés sous le manche : le second de deux voisins descend d'un rang. */
  rowTags() {
    if (!this.dotsLayer) return;
    const gap = this.gapPx(),
      low = [...this.dotsLayer.children]
        .filter(n => n._low && n._tag && n._at)
        .map(n => [n, this.worldToView(n._at).x / this.unit()])
        .sort((a, b) => a[1] - b[1]);
    let prev = null;
    for (const [n, x] of low) {
      const w = noteTagBox(Number(n.dataset.len || 1), gap).w;
      n._row = n._rowFixed ?? (prev && x - prev.x < (w + prev.w) / 2 + 2 && !prev.row ? 1 : 0);
      prev = { x, w, row: n._row };
    }
  }
  tagNode(parent) {
    const tag = el('g', { class: 'anatomy-tag' }, parent);
    el('rect', {}, tag);
    el(
      'text',
      { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-weight': '650' },
      tag,
    );
    return tag;
  }
  /** Taille et place de l'encart : les mesures des jeux (noteTagBox), en unités du dessin. */
  layoutTag(node, r, s, gap = this.gapPx()) {
    const tag = node._tag;
    if (!tag) return;
    const m = noteTagBox(Number(node.dataset.len || 1), gap),
      // Plan large (cordes à moins de 12 px) : les noms de la corde grave se rangent sous le
      // manche, sur deux rangs quand deux cases voisines sont nommées.
      below = node._rowFixed != null || (node._low && gap < 12),
      dx = below ? 0 : (node._side === 'right' ? 1 : -1) * (r / s + m.gap + m.w / 2),
      dy = below ? r / s + 7 + m.h / 2 + (node._row || 0) * (m.h + 2) : 0,
      rect = tag.firstChild;
    tag.setAttribute('transform', `translate(${(dx * s).toFixed(3)} ${(dy * s).toFixed(3)})`);
    [
      ['x', -m.w / 2],
      ['y', -m.h / 2],
      ['width', m.w],
      ['height', m.h],
      ['rx', m.rx],
    ].forEach(([a, v]) => rect.setAttribute(a, (v * s).toFixed(3)));
    rect.nextSibling.setAttribute('font-size', (m.font * s).toFixed(3));
  }
  /** Fondu d'opacité de plusieurs éléments (pastilles, calques), sans attendre. */
  fadeTo(nodes, to, gen, ms = 400) {
    const list = nodes.filter(Boolean).map(n => [n, Number(n.style.opacity || 1)]);
    return this.tween(
      ms,
      t => list.forEach(([n, a]) => (n.style.opacity = String(lerp(a, to, t)))),
      gen,
      t => 1 - (1 - t) ** 3,
    ).catch(() => {});
  }
  /** Unités de la vue (viewBox) par pixel d'écran. */
  unit() {
    return VIEW.width / (this.svg.getBoundingClientRect().width || VIEW.width);
  }
  /** Point du dessin (unités du manche) vu dans la vue, caméra comprise. */
  worldToView(p) {
    const a = this.dotsLayer.getScreenCTM?.(),
      b = this.screen.getScreenCTM?.();
    if (!a || !b) return { x: VIEW.width / 2, y: VIEW.height / 2 };
    const q = new DOMPoint(p.x, p.y).matrixTransform(a).matrixTransform(b.inverse());
    return { x: q.x, y: q.y };
  }
  /** Trait qui se dessine le long de son tracé (Write-on), 0,5 s. */
  writeOn(path, gen, ms = 500) {
    path.setAttribute('pathLength', '1');
    path.style.strokeDasharray = '1';
    path.style.strokeDashoffset = '1';
    return this.tween(
      ms,
      t => (path.style.strokeDashoffset = String(1 - t)),
      gen,
      t => 1 - (1 - t) ** 3,
    );
  }
  /**
   * La roue des jeux (« Nommez ! ») : le composant .answer-wheel lui-même, placé par
   * wheelChoices, le nom dans chaque bouton. Elle tient dans la scène, donc réduite sur un
   * téléphone (boutons de 30 px au moins, même rapport entre le bouton et son texte), jamais plus
   * grande qu'en jeu. Les boutons entrent un à un depuis la première note de la série ; le dessin
   * passe à 40 % derrière elle. from : les pastilles du manche, dans l'ordre de pcs ; chacune
   * se change en son bouton (Shared element transition, 0,9 s, Stagger de 0,25 s) et le reprend
   * quand la roue s'en va (hideWheel).
   */
  async showWheel(pcs, gen, { from = [], altered = null } = {}) {
    const box = this.svg.getBoundingClientRect(),
      room = box.height - 30,
      // Deux anneaux (animation 4) : naturelles à 40 %, altérées à 25 % du diamètre ; deux boutons
      // voisins restent séparés tant que le bouton ne dépasse pas 0,2057 × la taille de la roue.
      // Pas de plancher de 30 px ici : il ferait se chevaucher les deux anneaux dans une scène basse.
      size = altered ? Math.min(346, room / (0.8 + 0.2057)) : 0,
      b = altered ? Math.min(48, 0.2057 * size) : Math.max(30, Math.min(56, room * 0.25)),
      wheelSize = altered ? size : Math.min(312, (room - b) / 0.76),
      layer = document.createElement('div'),
      label = pc => esc(noteName(pc, this.notation));
    layer.className = 'anatomy-wheel-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = `<div class="answer-wheel anatomy-wheel${altered ? ' dual-wheel' : ''}" style="--wheel-size:${wheelSize.toFixed(1)}px"><div class="wheel-orbit"></div>${altered ? '<div class="wheel-orbit outer"></div>' : ''}${wheelChoices(
      altered ? [NATURAL_PCS, ALTERED_PCS] : [NATURAL_PCS],
      { dual: !!altered },
    )
      .map(
        ({ n, x, y }) =>
          `<button type="button" tabindex="-1" data-pc="${n}" style="left:${x}%;top:${y}%;width:${b.toFixed(1)}px;height:${b.toFixed(1)}px;font-size:${(b * 0.375).toFixed(1)}px;opacity:0">${label(n)}</button>`,
      )
      .join('')}</div>`;
    this.svg.parentNode.append(layer);
    const wheel = layer.firstChild,
      [orbit, inner] = wheel.querySelectorAll('.wheel-orbit'),
      pick = list => list.map(pc => wheel.querySelector(`[data-pc="${pc}"]`)),
      buttons = pick(pcs),
      // from : une pastille par note de pcs, puis de altered (même ordre).
      sources = [...pcs, ...(altered || [])].map((_, i) => (from[i]?.isConnected ? from[i] : null));
    orbit.style.opacity = '0';
    if (inner) inner.style.opacity = '0';
    this.wheel = { layer, wheel, orbit, inner, buttons, size: wheelSize, b, sources };
    this.fadeTo([orbit], 1, gen, 600);
    // Les autres pastilles s'effacent ; celles de la série restent, le temps de rejoindre la roue.
    this.fadeTo(
      [...this.dotsLayer.children].filter(n => !sources.includes(n)),
      0,
      gen,
      600,
    );
    this.fadeTo([this.camera], 0.4, gen, 600);
    this.tween(600, t => this.setArtOpacity(lerp(1, 0.4, t)), gen).catch(() => {});
    await this.wait(600, gen);
    // Fade in + Scale-up depuis la place de la pastille, Stagger de 0,25 s.
    for (const [i, button] of buttons.entries()) {
      button.style.opacity = '1';
      const start = this.wheelOffset(button, sources[i]);
      if (sources[i]) sources[i].style.opacity = '0';
      this.animate(button, [start, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }], {
        duration: sources[i] ? 900 : 300,
        easing: 'cubic-bezier(.16,1,.3,1)',
      });
      await this.wait(250, gen);
    }
    await this.wait(sources.some(Boolean) ? 650 : 300, gen);
    if (!altered) return;
    // Un temps plus tard, l'anneau intérieur et les notes altérées (rangs suivants de buttons).
    await this.wait(BEAT, gen);
    const more = pick(altered);
    this.wheel.buttons.push(...more);
    this.fadeTo([inner], 1, gen, 400);
    for (const [j, button] of more.entries()) {
      const src = sources[pcs.length + j];
      button.style.opacity = '1';
      const start = this.wheelOffset(button, src);
      if (src) src.style.opacity = '0';
      this.animate(button, [start, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }], {
        duration: src ? 900 : 300,
        easing: 'cubic-bezier(.16,1,.3,1)',
      });
      await this.wait(250, gen);
    }
    await this.wait(sources.some(Boolean) ? 650 : 300, gen);
  }
  /**
   * Image de départ d'un bouton de la roue : à la place et à la taille de sa pastille (aplat de
   * la pastille), ou, sans pastille, un peu réduit à sa place.
   */
  wheelOffset(button, node) {
    const circle = node?.querySelector('circle');
    if (!circle) return { opacity: 0, transform: 'translate(-50%, -50%) scale(0.6)' };
    const d = circle.getBoundingClientRect(),
      r = button.getBoundingClientRect(),
      dx = d.left + d.width / 2 - (r.left + r.width / 2),
      dy = d.top + d.height / 2 - (r.top + r.height / 2),
      k = Math.max(0.05, d.width / (r.width || 1));
    return {
      opacity: 1,
      color: 'transparent',
      backgroundColor: getComputedStyle(circle).fill,
      transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(${k.toFixed(3)})`,
    };
  }
  /** Beat pulse d'un bouton de la roue (i : rang dans la série). */
  pulseWheel(i, peak = 1.18) {
    const button = this.wheel?.buttons[i];
    if (!button) return;
    this.animate(
      button,
      [
        { transform: 'translate(-50%, -50%) scale(1)' },
        { transform: `translate(-50%, -50%) scale(${peak})`, offset: 0.4 },
        { transform: 'translate(-50%, -50%) scale(1)' },
      ],
      { duration: 500, easing: 'cubic-bezier(.65,0,.35,1)' },
    );
  }
  /** Flèche qui referme la roue, de la dernière note de la série à la première (Write-on). */
  async closeWheel(gen) {
    const w = this.wheel;
    if (!w) return;
    const S = w.size,
      R = 0.38 * S + w.b / 2 + 7,
      c = S / 2,
      ang = b => Math.atan2(parseFloat(b.style.top) - 50, parseFloat(b.style.left) - 50),
      a0 = ang(w.buttons.at(-1)) + 0.1,
      a1 = ang(w.buttons[0]) + (ang(w.buttons[0]) < a0 ? 2 * Math.PI : 0) - 0.1,
      pt = a => `${(c + R * Math.cos(a)).toFixed(2)} ${(c + R * Math.sin(a)).toFixed(2)}`,
      svg = el('svg', { class: 'anatomy-wheel-arrow', viewBox: `0 0 ${S} ${S}` }, null),
      path = el('path', { class: 'anatomy-link', d: `M${pt(a0)}A${R} ${R} 0 0 1 ${pt(a1)}` }, svg),
      p = { x: c + R * Math.cos(a1), y: c + R * Math.sin(a1) },
      d = { x: -Math.sin(a1), y: Math.cos(a1) },
      n = { x: Math.cos(a1), y: Math.sin(a1) },
      L = 6,
      head = el(
        'path',
        {
          class: 'anatomy-link',
          d: `M${p.x - d.x * L + n.x * L * 0.6} ${p.y - d.y * L + n.y * L * 0.6}L${p.x} ${p.y}L${p.x - d.x * L - n.x * L * 0.6} ${p.y - d.y * L - n.y * L * 0.6}`,
        },
        svg,
      );
    head.style.opacity = '0';
    w.wheel.append(svg);
    await this.writeOn(path, gen);
    head.style.opacity = '1';
    this.animate(head, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  }
  /** La roue s'efface ; le dessin revient à 100 %. */
  async hideWheel(gen) {
    const w = this.wheel;
    if (!w) return;
    this.wheel = null;
    const back = w.sources || [];
    // Chaque nom regagne sa pastille (même transition, en sens inverse), la flèche s'efface.
    w.wheel.querySelector('.anatomy-wheel-arrow')?.remove();
    this.fadeTo([w.orbit, w.inner], 0, gen, 400);
    for (const [i, button] of w.buttons.entries()) {
      if (!back[i]) continue;
      const end = this.wheelOffset(button, back[i]);
      this.animate(button, [{ opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }, end], {
        duration: 900,
        easing: 'cubic-bezier(.16,1,.3,1)',
        fill: 'forwards',
      });
    }
    this.fadeTo(
      w.buttons.filter((_, i) => !back[i]),
      0,
      gen,
      400,
    );
    this.fadeTo([this.camera], 1, gen, 900);
    this.tween(900, t => this.setArtOpacity(lerp(0.4, 1, t)), gen).catch(() => {});
    await this.wait(900, gen);
    for (const n of this.dotsLayer.children) n.style.opacity = '1';
    this.dotsLayer.style.opacity = '1';
    w.layer.remove();
  }
  /**
   * Arc qui relie deux pastilles d'une même corde, du côté libre (sous la corde grave) : il part
   * de la première, longe le manche et remonte à la seconde. Il appartient au dessin.
   */
  startLink(k, c0, c1) {
    const I = this.inst,
      a = this.spot(k, c0),
      b = this.spot(k, c1),
      px = this.px(),
      side = Math.sign(I.stringY(k, a.x) - I.stringY(k === 1 ? I.strings : 1, a.x)) || 1,
      r = this.dotR() + 3 / px,
      off = r + 9 / px,
      bend = 9 / px,
      dir = Math.sign(b.x - a.x) || 1,
      y = x => this.sy(k, x) + side * off,
      path = el('path', { class: 'anatomy-link' }, null);
    this.dotsLayer.prepend(path);
    const link = { path, a, b, k, side, r, bend, dir, y, at: a.x + dir * bend };
    this.setLink(link, link.at);
    return link;
  }
  setLink(L, x, closed = false) {
    const { a, b, side, r, bend, dir, y } = L,
      x0 = a.x + dir * bend,
      xe = b.x - dir * bend,
      xx = dir > 0 ? Math.min(Math.max(x, x0), xe) : Math.max(Math.min(x, x0), xe);
    L.at = xx;
    L.path.setAttribute(
      'd',
      `M${a.x} ${a.y + side * r}Q${a.x} ${y(a.x)} ${x0} ${y(x0)}L${xx} ${y(xx)}` +
        (closed ? `Q${b.x} ${y(b.x)} ${b.x} ${b.y + side * r}` : ''),
    );
  }
  /** L'arc se trace d'une pastille à l'autre (Write-on, 0,5 s). */
  async linkDots(k, c0, c1, gen) {
    const L = (this.link = this.startLink(k, c0, c1));
    this.setLink(L, L.b.x, true);
    await this.writeOn(L.path, gen);
  }
  /**
   * Flèche d'une case à la suivante sur la corde k (Write-on, puis la pointe) : un arc du côté
   * libre de la corde, d'un bord de case à l'autre. Elle dure ms en tout (un temps).
   */
  async hop(k, c0, c1, gen, ms = BEAT) {
    const I = this.inst,
      px = this.px(),
      a = this.spot(k, c0),
      b = this.spot(k, c1),
      side = Math.sign(I.stringY(k, a.x) - I.stringY(k === 1 ? I.strings : 1, a.x)) || 1,
      r = this.dotR() + 3 / px,
      lift = r + 12 / px,
      p0 = { x: a.x, y: this.sy(k, a.x) + side * r },
      p1 = { x: b.x, y: this.sy(k, b.x) + side * r },
      q = { x: (a.x + b.x) / 2, y: (p0.y + p1.y) / 2 + side * lift },
      g = el('g', { class: 'anatomy-hop' }, null),
      w = (2 / px).toFixed(3),
      path = el(
        'path',
        {
          class: 'anatomy-link',
          d: `M${p0.x} ${p0.y}Q${q.x} ${q.y} ${p1.x} ${p1.y}`,
          'stroke-width': w,
        },
        g,
      ),
      dx = p1.x - q.x,
      dy = p1.y - q.y,
      l = Math.hypot(dx, dy) || 1,
      u = { x: dx / l, y: dy / l },
      L = 7 / px,
      head = el(
        'path',
        {
          class: 'anatomy-link',
          'stroke-width': w,
          d: `M${p1.x - u.x * L - u.y * L * 0.6} ${p1.y - u.y * L + u.x * L * 0.6}L${p1.x} ${p1.y}L${p1.x - u.x * L + u.y * L * 0.6} ${p1.y - u.y * L - u.x * L * 0.6}`,
        },
        g,
      );
    head.style.opacity = '0';
    this.dotsLayer.prepend(g);
    (this.hops ||= []).push(g);
    await this.writeOn(path, gen, ms * 0.7);
    head.style.opacity = '1';
    this.animate(head, [{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    await this.wait(ms * 0.3, gen);
  }
  /** Les flèches s'effacent (sans attendre). */
  dropHops(gen) {
    const hops = this.hops || [];
    this.hops = [];
    this.fadeTo(hops, 0, gen, 300).then(() => hops.forEach(h => h.remove()));
  }
  /**
   * Pastille de la vue (les deux ondes) : la pastille et l'encart des jeux, hors du dessin.
   * Encart à droite.
   */
  screenDot(at, { name = '', digit = '' }, parent = this.screen) {
    const outer = el('g', { class: 'anatomy-note' }, parent),
      inner = el('g', {}, outer),
      u = this.unit(),
      r = noteDotRadius(28) * u;
    el(
      'circle',
      { class: 'anatomy-dot', r: r.toFixed(2), 'stroke-width': (1.33 * u).toFixed(2) },
      inner,
    );
    outer._tag = this.tagNode(outer);
    outer._side = 'right';
    outer._r = r;
    outer.setAttribute('transform', `translate(${at.x} ${at.y})`);
    this.setScreenText(outer, { name, digit });
    return outer;
  }
  setScreenText(node, { name = '', digit = '' }) {
    const text = node._tag.querySelector('text');
    text.replaceChildren(name);
    if (digit) {
      const t = el('tspan', { class: 'anatomy-digit' }, text);
      t.textContent = digit;
      // Fade in + Scale-up du chiffre, 0,25 s.
      this.animate(t, [{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    }
    node.dataset.len = String((name + digit).length);
    this.layoutTag(node, node._r, this.unit(), 28);
  }
  /**
   * Deux ondes, l'une sous l'autre (Waveform, Write-on) : la note aiguë vibre deux fois plus vite,
   * son onde est deux fois plus serrée. Le dessin passe à 40 % derrière elles.
   */
  async showWaves(rows, gen) {
    const W = VIEW.width,
      H = VIEW.height,
      u = this.unit(),
      g = el('g', { class: 'anatomy-waves' }, this.screen),
      x0 = W * 0.26,
      x1 = W * 0.92,
      amp = H * 0.075,
      labels = [],
      waves = [];
    // Les pastilles du manche s'effacent : la roue les reprend, seule à l'écran.
    this.fadeTo([this.dotsLayer], 0, gen, 600);
    this.fadeTo([this.camera], 0.4, gen, 600);
    this.tween(600, t => this.setArtOpacity(lerp(1, 0.4, t)), gen).catch(() => {});
    await this.wait(600, gen);
    this.waves = { g, labels, waves };
    const done = rows.map(({ label, periods }, i) => {
      const y = H * (i ? 0.72 : 0.38),
        node = this.screenDot({ x: W * 0.07, y }, label, g);
      let d = '';
      for (let j = 0; j <= 240; j++) {
        const x = x0 + ((x1 - x0) * j) / 240,
          v = y - amp * Math.sin((2 * Math.PI * periods * j) / 240);
        d += `${j ? 'L' : 'M'}${x.toFixed(1)} ${v.toFixed(1)}`;
      }
      const wave = el('path', { class: 'anatomy-wave', d, 'stroke-width': (2 * u).toFixed(2) }, g);
      wave.setAttribute('pathLength', '1');
      wave.style.strokeDasharray = '1';
      wave.style.strokeDashoffset = '1';
      node.style.opacity = '0';
      labels.push(node);
      waves.push(wave);
      return this.wait(250 * i, gen).then(() => {
        node.style.opacity = '1';
        this.animate(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        return this.writeOn(wave, gen, 700);
      });
    });
    await Promise.all(done);
  }
  /** Les ondes et le trait de l'octave s'effacent ; les deux pastilles nommées restent. */
  async hideWaves(gen) {
    const w = this.waves;
    if (!w) return;
    const link = this.link?.path;
    this.link = null;
    await this.fadeTo([...w.waves, link], 0, gen, 300);
    w.waves.forEach(n => n.remove());
    link?.remove();
  }
  /** Nom complet d'une des deux pastilles des ondes : le chiffre arrive, la pastille bat. */
  setWaveLabel(i, label) {
    const node = this.waves?.labels[i];
    if (!node) return;
    this.setScreenText(node, label);
    this.pulseDot(node);
  }
  /** Ce qui est dessiné dans la vue (ondes, pastilles nommées) s'efface ; le dessin revient. */
  async clearScreen(gen) {
    const kids = [...this.screen.children];
    this.waves = null;
    if (!kids.length) return;
    this.fadeTo([this.dotsLayer], 1, gen, 400);
    this.fadeTo([this.camera], 1, gen, 400);
    this.tween(
      400,
      t => this.setArtOpacity(Math.max(Number(this.canvas.style.opacity || 1), t)),
      gen,
    ).catch(() => {});
    await this.fadeTo(kids, 0, gen, 300);
    kids.forEach(n => n.remove());
  }
  // ---- animations 4 et 5 : notes nommées, liaisons, calage sur le tempo ----
  /** Nom (notation latine) de la note de la corde k à la case c ; flat : en bémol. */
  noteName(k, c, flat = false) {
    const open = this.tuning[this.inst.strings - k];
    return (flat ? FLAT_NAMES : SHARP_NAMES)[(((open + c) % 12) + 12) % 12];
  }
  /** Cases 0…last de la corde k dont la note est naturelle (ou altérée). */
  naturalCells(k, last) {
    const open = this.tuning[this.inst.strings - k];
    return Array.from({ length: last + 1 }, (_, c) => c).filter(c =>
      [0, 2, 4, 5, 7, 9, 11].includes((open + c) % 12),
    );
  }
  alteredCells(k, last) {
    const nat = this.naturalCells(k, last);
    return Array.from({ length: last + 1 }, (_, c) => c).filter(c => !nat.includes(c));
  }
  /** Cases de Si et Do (pc a, b) sur la corde k, entre 0 et 5. */
  naturalPair(k, a, b) {
    const open = this.tuning[this.inst.strings - k],
      c = [0, 1, 2, 3, 4, 5].find(c => (open + c) % 12 === a);
    return [c, c + 1];
  }
  /** Cordes k dont la corde k + 1, case 5, donne la note de k à vide (paires de la case 5). */
  fifthStrings() {
    const out = [];
    for (let k = this.inst.strings - 1; k >= 1; k--) {
      const lo = this.tuning[this.inst.strings - k - 1],
        hi = this.tuning[this.inst.strings - k];
      if (hi - lo === 5) out.push(k);
    }
    return out;
  }
  /** Pastille nommée (forme de pilule, comme dans l'Explorer) qui se pose et sonne. */
  note(k, c) {
    const node = this.pill(k, c, this.noteName(k, c));
    this.notes[c] = node;
    this.sound(k, c);
    return node;
  }
  /**
   * Pastille de note des jeux, son nom (s'il y en a un) dans l'encart posé à côté : les helpers
   * communs nameDot et setDotText (encart du jeu, rangé sous le manche en plan large).
   */
  pill(k, c, name, row) {
    if (name) {
      const node = this.placeDot(k, c);
      node._low = k === this.inst.strings;
      if (row != null) node._rowFixed = row;
      this.setDotText(node, { name });
      return node;
    }
    const node = this.placeDot(k, c);
    node._low = k === this.inst.strings;
    return node;
  }
  /**
   * Le nom change par fondu croisé (Cross dissolve, 0,4 s) : l'ancien encart s'efface pendant que
   * le nouveau entre ; '' retire l'encart. row : rang imposé sous le manche (0 ou 1).
   */
  rename(node, name, row) {
    if (!node?.isConnected) return;
    const old = node._tag;
    if (old) {
      node._tag = null;
      const a = this.skipping
        ? null
        : this.animate(
            old,
            [{ opacity: 1 }, { opacity: 0 }],
            name ? { duration: 400, easing: 'linear' } : { duration: 300, easing: 'ease-out' },
          );
      if (a) a.onfinish = a.oncancel = () => old.remove();
      else old.remove();
    }
    if (row !== undefined) node._rowFixed = row;
    if (name) this.setDotText(node, { name }, { fade: !!old });
    else this.rowTags();
  }
  /** Pulsation sur un temps (Beat pulse) ; accent : premier temps, amplitude × 1,5. */
  beatPulse(node, accent = false) {
    if (!node?.firstChild) return;
    const s = accent ? 1.27 : 1.18;
    this.animate(
      node.firstChild,
      [
        { transform: 'scale(1)', easing: 'cubic-bezier(.2,.8,.2,1)' },
        { transform: `scale(${s})`, offset: 0.15, easing: 'cubic-bezier(.33,1,.68,1)' },
        { transform: 'scale(1)' },
      ],
      { duration: BEAT, fill: 'none' },
    );
  }
  /** Ce qui a servi passe à une opacité réduite (un seul accent), ou revient à 100 %. */
  dim(node, to, ms = 400) {
    if (!node) return;
    const from = Number(getComputedStyle(node).opacity) || 1;
    // L'opacité finale va dans le style (pas de fill) : fadeTo et la roue peuvent la reprendre.
    node.style.opacity = String(to);
    this.animate(node, [{ opacity: from }, { opacity: to }], {
      duration: ms,
      easing: 'ease-out',
      fill: 'none',
    });
  }
  /**
   * Liaison entre deux pastilles : arc tracé de a vers b (Write-on, 0,5 s), trait de 2 px à
   * l'encre du mode sur un liseré couleur de surface. bend : côté du
   * bombé (1 = vers le haut de l'écran, -1 = vers le bas).
   */
  link(a, b, bend = 1) {
    const g = el('g', { class: 'anatomy-link' }, this.labels),
      p = this.spot(a.k, a.c),
      q = this.spot(b.k, b.c),
      s = 1 / this.px(),
      r = this.cam.r * (Math.PI / 180),
      up = { x: -Math.sin(r), y: -Math.cos(r) },
      d = Math.hypot(q.x - p.x, q.y - p.y),
      lift = this.dotR(true) + 3 * s,
      same = a.k === b.k;
    let path;
    if (same) {
      // Même corde : arc posé sur le haut des deux pastilles.
      const h = Math.max(0.7 * d, 32 * s) * bend,
        p1 = { x: p.x + up.x * lift * bend, y: p.y + up.y * lift * bend },
        q1 = { x: q.x + up.x * lift * bend, y: q.y + up.y * lift * bend },
        m = { x: (p1.x + q1.x) / 2 + up.x * h, y: (p1.y + q1.y) / 2 + up.y * h };
      path = `M${p1.x} ${p1.y}Q${m.x} ${m.y} ${q1.x} ${q1.y}`;
    } else {
      // Deux cordes : courbe douce d'un bord de pastille à l'autre.
      const ux = (q.x - p.x) / d,
        uy = (q.y - p.y) / d,
        gap = this.dotR() + 3 * s,
        p1 = { x: p.x + ux * gap, y: p.y + uy * gap },
        q1 = { x: q.x - ux * gap, y: q.y - uy * gap },
        m = {
          x: (p1.x + q1.x) / 2 - uy * 0.18 * d * bend,
          y: (p1.y + q1.y) / 2 + ux * 0.18 * d * bend,
        };
      path = `M${p1.x} ${p1.y}Q${m.x} ${m.y} ${q1.x} ${q1.y}`;
    }
    for (const [cls, w] of [
      ['anatomy-link-halo', 5],
      ['anatomy-link-ink', 2],
    ]) {
      // Épaisseur fixe à l'écran au zoom courant (pas de non-scaling-stroke : il fausse le tracé
      // progressif, mesuré alors à l'écran et non sur pathLength).
      const attrs = {
        class: cls,
        fill: 'none',
        'stroke-width': (w * s).toFixed(3),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      };
      const arc = el('path', { ...attrs, d: path, pathLength: 1, 'stroke-dasharray': '1 1' }, g);
      this.animate(arc, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 500,
        easing: 'cubic-bezier(.22,.61,.36,1)',
      }) || arc.removeAttribute('stroke-dasharray');
    }
    return g;
  }
  /** La liaison s'efface en 0,3 s. */
  dropLink(g) {
    if (!g?.isConnected) return;
    const a = this.animate(
      g,
      [{ opacity: Number(getComputedStyle(g).opacity) || 1 }, { opacity: 0 }],
      {
        duration: 300,
        easing: 'cubic-bezier(.32,0,.67,0)',
      },
    );
    if (a) a.onfinish = a.oncancel = () => g.remove();
    else g.remove();
  }
  dropLabels() {
    for (const node of [...this.labels.children])
      if (!node.classList.contains('anatomy-link')) this.dropLabel(node);
  }
  /**
   * Remplacer plutôt qu'effacer (Strikethrough replace) : au-dessus de la touche, à la case cell,
   * l'ancien texte se grise et se barre, le nouveau entre à côté (fondu et montée).
   */
  replaceLabel(k, cell, before, after) {
    const I = this.inst,
      x = I.fretX(Math.floor(cell)),
      y = I.neckTop(x) - this.chipGap() * 1.1,
      s = 1 / this.px(),
      fs = 15 * s,
      g = el(
        'g',
        { class: 'anatomy-replace', transform: `translate(${x} ${y}) rotate(${-this.cam.r})` },
        this.labels,
      ),
      old = el(
        'text',
        {
          class: 'anatomy-label is-old',
          'text-anchor': 'end',
          x: -6 * s,
          y: fs * 0.35,
          'font-size': fs,
          'stroke-width': 4 * s,
        },
        g,
      );
    old.textContent = before;
    const w = old.getComputedTextLength?.() || 40 * s,
      bar = el(
        'line',
        {
          class: 'anatomy-strike',
          x1: -6 * s - w,
          x2: -6 * s,
          y1: 0,
          y2: 0,
          'stroke-width': 1.6 * s,
        },
        g,
      ),
      neu = el(
        'text',
        {
          class: 'anatomy-label',
          'text-anchor': 'start',
          x: 6 * s,
          y: fs * 0.35,
          'font-size': fs,
          'stroke-width': 4 * s,
        },
        g,
      );
    neu.textContent = after;
    this.animate(old, [{ opacity: 1 }, { opacity: 0.55 }], { duration: 400 });
    this.animate(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: 400,
      easing: 'cubic-bezier(.22,.61,.36,1)',
    });
    bar.style.transformBox = 'fill-box';
    bar.style.transformOrigin = 'left';
    this.animate(
      neu,
      [
        { opacity: 0, transform: 'scale(0.97) translateY(6px)' },
        { opacity: 0, transform: 'scale(0.97) translateY(6px)', offset: 0.4 },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 900, easing: 'cubic-bezier(.22,.61,.36,1)' },
    );
    return g;
  }
  /** Point de la scène (pixels d'écran) exprimé dans le monde (pour une transition partagée). */
  screenToWorld(x, y) {
    const ctm = this.dotsLayer.getScreenCTM();
    const p = new DOMPoint(x, y).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }
  /** Couche hors caméra (consigne de l'animation 5), en unités de la vue. */
  hud() {
    if (!this.hudLayer?.isConnected) this.hudLayer = el('g', { class: 'anatomy-hud' }, this.svg);
    return this.hudLayer;
  }
  clearHud() {
    this.hudLayer?.replaceChildren();
    for (const n of this.hudNodes || []) n.remove();
    this.hudNodes = [];
  }
  /** Consigne posée au-dessus de la scène, comme celle de « Retrouvez ! » (sans la déplacer). */
  consigne(text) {
    const stage = this.root.querySelector('.anatomy-stage'),
      p = document.createElement('p');
    p.className = 'anatomy-consigne';
    p.textContent = text;
    stage.before(p);
    this.animate(
      p,
      [
        { opacity: 0, transform: 'translate(-50%, 6px)' },
        { opacity: 1, transform: 'translate(-50%, 0)' },
      ],
      { duration: 500, easing: 'cubic-bezier(.22,.61,.36,1)' },
    );
    this.hudNodes = [...(this.hudNodes || []), p];
    return p;
  }
  /** Fin de l'animation 5 : consigne, la pastille de la corde nommée respire, l'autre pâlit. */
  async unisonRule(gen) {
    const [open, fretted] = this.pair;
    this.consigne('Retrouvez Si2 sur la corde 3');
    this.dim(open, 0.35);
    if (fretted?.firstChild)
      this.animate(fretted.firstChild, [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], {
        duration: 2800,
        delay: 1050,
        iterations: Infinity,
        easing: 'cubic-bezier(.37,0,.63,1)',
      });
    await this.wait(readTime(this.lines.rule), gen);
  }
  /** Efface un numéro (pastille de corde avec son trait, ou de case). */
  dropLabel(node) {
    if (!node?.isConnected) return;
    const a = this.animate(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    if (a) a.onfinish = a.oncancel = () => node.remove();
    else node.remove();
  }
  /** Numéros de la position (k, c) seuls : celui de la corde, celui de la case (0 au sillet). */
  positionLabels(k, c) {
    const keep = this.marks || {};
    if (keep.k !== k) {
      this.dropLabel(keep.string);
      keep.string = this.stringChip(k).parentNode;
      keep.k = k;
    }
    if (keep.c !== c) {
      this.dropLabel(keep.cell);
      const { cellX, neckTop, nut } = this.inst,
        x = c ? cellX(c) : (nut[0] + nut[1]) / 2;
      keep.cell = c ? this.cellChip(c) : this.chip(x, neckTop(x) - this.chipGap(), '0');
      keep.c = c;
    }
    this.marks = keep;
  }
  /**
   * Diagramme du manche, au cadrage courant : touche unie, frettes, sillet, cordes et repères de
   * touche aux couleurs du manche des exercices (neck.css). D'abord posé sur le dessin, il
   * s'étire ensuite verticalement (layoutDiagram) jusqu'à une touche droite qui remplit la scène.
   */
  buildDiagram() {
    const I = this.inst,
      g = el('g', { class: 'anatomy-board' }, this.diagramLayer),
      last = Math.min(12, I.frets.length),
      xm = I.cellX(3),
      t0 = I.neckTop(xm),
      b0 = I.neckBottom(xm),
      half = (0.38 * VIEW.height) / this.cam.z,
      f = {};
    for (let k = 1; k <= I.strings; k++) f[k] = (I.stringY(k, xm) - t0) / (b0 - t0);
    this.rect = { top: this.cam.y - half, bottom: this.cam.y + half, f };
    g.style.opacity = '0';
    this.diagramNode = g;
    this.diagramParts = {
      xa: I.fretX(last) - 6,
      board: el('path', { class: 'neck-board' }, g),
      inlays: I.inlays
        .filter(i => i[3] <= last)
        .map(i => [i, el('circle', { class: 'neck-inlay' }, g)]),
      frets: Array.from({ length: last }, (_, i) => [
        i + 1,
        el('line', { class: 'neck-fret', 'stroke-linecap': 'round' }, g),
      ]),
      nut: el('path', { class: 'anatomy-board-nut' }, g),
      strings: Array.from({ length: I.strings }, (_, i) => [
        i + 1,
        el('line', { class: 'neck-string', 'stroke-linecap': 'butt' }, g),
      ]),
    };
    this.layoutDiagram(0);
    return g;
  }
  /** Place le diagramme à l'étirement t (0 = sur le dessin, 1 = forme des exercices). */
  layoutDiagram(t) {
    this.diagT = t;
    const P = this.diagramParts;
    if (!P) return;
    const I = this.inst,
      s = 1 / this.px(),
      xb = I.nut[0],
      nb = I.nutLine ? Math.max(...I.nutLine) : I.nut[1],
      top = x => this.edge(x, 0),
      bottom = x => this.edge(x, 1);
    P.board.setAttribute(
      'd',
      `M${P.xa} ${top(P.xa)}L${xb} ${top(xb)}L${xb} ${bottom(xb)}L${P.xa} ${bottom(P.xa)}Z`,
    );
    P.nut.setAttribute(
      'd',
      `M${xb} ${top(xb)}L${nb} ${top(nb)}L${nb} ${bottom(nb)}L${xb} ${bottom(xb)}Z`,
    );
    for (const [k, line] of P.frets) {
      const x = I.fretX(k);
      Object.entries({ x1: x, x2: x, y1: top(x), y2: bottom(x), 'stroke-width': 2.4 * s }).forEach(
        ([a, v]) => line.setAttribute(a, (+v).toFixed(3)),
      );
    }
    for (const [k, line] of P.strings) {
      const w = 1.3 + (1.5 * (k - 1)) / Math.max(1, I.strings - 1);
      // Comme dans les exercices : la corde s'arrête là où commence le sillet.
      Object.entries({
        x1: P.xa,
        x2: xb,
        y1: this.sy(k, P.xa),
        y2: this.sy(k, xb),
        'stroke-width': w * s,
      }).forEach(([a, v]) => line.setAttribute(a, (+v).toFixed(3)));
    }
    for (const [[x, y, r], dot] of P.inlays) {
      const f = (y - I.neckTop(x)) / (I.neckBottom(x) - I.neckTop(x));
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', (top(x) + f * (bottom(x) - top(x))).toFixed(3));
      dot.setAttribute('r', (r * (1 + 0.15 * t)).toFixed(3));
    }
    for (const node of this.dotsLayer.children) if (node._at) this.positionDot(node);
  }
  // ---- surbrillances ----
  /**
   * Couleurs de la scène, lues dans l'apparence choisie (tokens.css, --anatomy-*) : le moteur
   * n'en contient aucune (règle du 14 déc. 2026, docs/ANIMATIONS.md « Modes d'apparence »).
   * hl : surbrillance (couleur ou url(#dégradé) suivie d'une couleur de secours) ; line : trait
   * fin et pastille, en aplat (un trait ne porte pas de dégradé, un chiffre doit rester lisible) ;
   * halo : liseré et texte des pastilles.
   */
  colors() {
    const css = getComputedStyle(this.overlay),
      v = name => css.getPropertyValue(name).trim(),
      hl = v('--anatomy-hl');
    return {
      hl,
      line: v('--anatomy-hl-line') || hl,
      halo: v('--anatomy-halo'),
      chip: v('--anatomy-chip') || v('--anatomy-hl-line') || hl,
    };
  }
  highlight(kind, value, { pulse = false, thin = false } = {}) {
    const I = this.inst,
      C = this.colors(),
      HL = kind === 'string' ? C.line : C.hl,
      { neckTop, neckBottom, stringY, fretX } = I,
      s = 1 / this.px(),
      g = el('g', { class: 'anatomy-hl', 'data-kind': kind }, this.overlay),
      stroke = (node, w) => {
        node.setAttribute('stroke', HL);
        node.setAttribute('stroke-width', (w * s).toFixed(3));
        node.setAttribute('stroke-linejoin', 'round');
        node.setAttribute('stroke-linecap', 'round');
      },
      halo = (node, w) => {
        const h = node.cloneNode();
        h.classList.replace('hl-main', 'hl-halo');
        h.setAttribute('stroke', C.halo);
        h.setAttribute('stroke-opacity', '.9');
        h.setAttribute('fill', 'none');
        h.setAttribute('stroke-width', ((w + 3) * s).toFixed(3));
        g.insertBefore(h, node);
      },
      // Contour écarté : le trait (orange puis blanc) est élargi et masqué du côté intérieur, si
      // bien qu'il ne commence qu'à HL_PAD_PX pixels du bord de l'élément, à tout zoom. Seules
      // les formes fermées en ont besoin ; une corde garde son trait posé dessus.
      padded = (node, w) => {
        const P = HL_PAD_PX,
          [x0, y0, x1, y1] = I.bounds,
          box = { x: x0 - 60, y: y0 - 60, width: x1 - x0 + 120, height: y1 - y0 + 120 },
          mask = inner => {
            const id = `anatomy-pad-${++padSeq}`,
              m = el('mask', { id, class: 'hl-mask', maskUnits: 'userSpaceOnUse', ...box }, g);
            el('rect', { ...box, fill: '#fff' }, m);
            const c = node.cloneNode();
            c.removeAttribute('class');
            c.setAttribute('fill', '#000');
            c.setAttribute('fill-opacity', '1');
            c.setAttribute('stroke', '#000');
            c.setAttribute('stroke-opacity', '1');
            c.setAttribute('stroke-width', (2 * inner * s).toFixed(3));
            m.append(c);
            return `url(#${id})`;
          },
          h = node.previousSibling;
        // trait orange : de P + 1,5 à P + 1,5 + w ; liseré blanc : de P à P + w + 3
        node.setAttribute('stroke-width', (2 * (P + 1.5 + w) * s).toFixed(3));
        node.setAttribute('data-pad-mask', mask(P + 1.5));
        h.setAttribute('stroke-width', (2 * (P + 3 + w) * s).toFixed(3));
        h.setAttribute('mask', mask(P));
      };
    let shape,
      w = 3;
    if (kind === 'part') {
      const id = I.parts[value];
      shape = el('use', { href: '#' + id, fill: HL, 'fill-opacity': '.14' }, g);
    } else if (kind === 'string') {
      // Tracée depuis le sillet : la partie visible de près s'allume d'abord.
      const x0 = I.nutLine ? I.nutAt(value) : I.nut[0],
        x1 = I.bridgeAt(value);
      shape = el(
        'path',
        { d: `M${x0} ${stringY(value, x0)}L${x1} ${stringY(value, x1)}`, fill: 'none' },
        g,
      );
      // Trait épais : la couleur de la corde doit se voir sur toutes les touches (retour du 14 déc.).
      // Toutes les cordes à la fois (numéros de corde) : trait fin, sinon elles se touchent.
      w = thin ? 4 : 7;
    } else if (kind === 'cell') {
      // Frettes en éventail : chaque bord de case a son abscisse en haut et en bas.
      const pad = value === 1 ? 0 : 1,
        a = fretX(value - 1) - pad,
        b = fretX(value) + 1,
        a2 = fretX(value - 1, 1) - pad,
        b2 = fretX(value, 1) + 1;
      shape = el(
        'path',
        {
          d: `M${a} ${neckTop(a)}L${b} ${neckTop(b)}L${b2} ${neckBottom(b2)}L${a2} ${neckBottom(a2)}Z`,
          fill: HL,
          'fill-opacity': '.18',
        },
        g,
      );
      w = 2;
    } else if (kind === 'fret') {
      const x = fretX(value),
        x2 = fretX(value, 1);
      shape =
        x === x2
          ? el(
              'rect',
              {
                x: x - 1.6,
                y: neckTop(x) - 1,
                width: 3.2,
                height: neckBottom(x) - neckTop(x) + 2,
                rx: 1,
                fill: HL,
                'fill-opacity': '.3',
              },
              g,
            )
          : el(
              'path',
              {
                d: `M${x - 1.6} ${neckTop(x) - 1}L${x + 1.6} ${neckTop(x) - 1}L${x2 + 1.6} ${neckBottom(x2) + 1}L${x2 - 1.6} ${neckBottom(x2) + 1}Z`,
                fill: HL,
                'fill-opacity': '.3',
              },
              g,
            );
      w = 2;
    } else if (kind === 'nut' && I.nutLine) {
      // Frette zéro oblique : parallélogramme le long de la frette, comme une frette.
      const [x, x2] = I.nutLine,
        h = 2.2;
      shape = el(
        'path',
        {
          d: `M${x - h} ${neckTop(x) - 1.6}L${x + h} ${neckTop(x) - 1.6}L${x2 + h} ${neckBottom(x2) + 1.6}L${x2 - h} ${neckBottom(x2) + 1.6}Z`,
          fill: HL,
          'fill-opacity': '.25',
        },
        g,
      );
      w = 2;
    } else if (kind === 'nut') {
      const [a, b] = I.nut;
      shape = el(
        'rect',
        {
          x: a - 1.2,
          y: neckTop(a) - 1.6,
          width: b - a + 2.4,
          height: neckBottom(a) - neckTop(a) + 3.2,
          rx: 1.2,
          fill: HL,
          'fill-opacity': '.25',
        },
        g,
      );
      w = 2;
    } else if (kind === 'span') {
      // Une portion de corde, de la case c0 à la case c1 (pilule autour des pastilles).
      const a = this.spot(value.k, value.c0),
        b = this.spot(value.k, value.c1),
        rr = this.dotR(true) + 5 * s,
        x0 = Math.min(a.x, b.x) - rr * 1.6,
        x1 = Math.max(a.x, b.x) + rr * 1.6,
        y = (a.y + b.y) / 2;
      shape = el(
        'rect',
        {
          x: x0,
          y: y - rr,
          width: x1 - x0,
          height: 2 * rr,
          rx: rr,
          fill: HL,
          'fill-opacity': '.14',
        },
        g,
      );
      w = 3;
    } else if (kind === 'ring') {
      // Anneau autour d'une pastille (questions sur le diagramme du manche).
      shape = el(
        'circle',
        { cx: value.x, cy: value.y, r: value.r, fill: HL, 'fill-opacity': '.14' },
        g,
      );
      w = 3;
    } else if (kind === 'inlay') {
      for (const [x, y, r] of I.inlays.filter(i => i[3] === value)) {
        const c = el(
          'circle',
          { cx: x, cy: y, r: r + 2.2, fill: HL, 'fill-opacity': '.14', class: 'hl-main' },
          g,
        );
        stroke(c, 3);
        halo(c, 3);
        padded(c, 3);
        shape ||= c;
      }
      this.reveal(g, pulse);
      return g;
    }
    shape.classList.add('hl-main');
    stroke(shape, w);
    halo(shape, w);
    if (kind !== 'string') padded(shape, w);
    if (kind === 'string')
      for (const p of g.querySelectorAll('path')) {
        p.setAttribute('pathLength', '1');
        p.setAttribute('stroke-dasharray', '1');
        this.animate(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 650 }) ||
          p.removeAttribute('stroke-dasharray');
      }
    this.reveal(g, pulse);
    return g;
  }
  /**
   * Surbrillance dynamique. Le flash suit la courbe fournie par Clément (vidéo « easing flash
   * rouge ») : montée quad-in jusqu'à un pic pointu. Au pic, l'onde part : elle grandit
   * lentement, très amortie, en s'effaçant. En question, la surbrillance « respire » ensuite en
   * continu, sans palier ni onde (retours du 13 déc.) : 100 % → 35 % → 100 % en ease-in-out
   * sinusoïdal.
   */
  reveal(g, pulse) {
    const { hl } = this.colors(),
      big = g.dataset.kind === 'part',
      line = g.dataset.kind === 'string',
      rise = 300,
      zoom = 2300,
      beat = 2800;
    this.animate(g, [{ opacity: 0 }, { opacity: 1 }], { duration: rise, easing: FLASH_IN });
    // La bordure reste en place, à son épaisseur (retour du 13 déc.) : seul le fond fait le
    // « plouf » d'apparition, et l'onde grandit sans épaissir son trait.
    if (!line)
      for (const main of g.querySelectorAll('.hl-main')) {
        const fill = main.cloneNode();
        fill.classList.replace('hl-main', 'hl-fill');
        fill.setAttribute('stroke', 'none');
        fill.removeAttribute('data-pad-mask');
        main.setAttribute('fill', 'none');
        if (main.dataset.padMask) main.setAttribute('mask', main.dataset.padMask);
        // Le fond passe sous le liseré blanc et le contour sombre de son trait.
        let under = main;
        while (under.previousSibling?.matches?.('.hl-halo')) under = under.previousSibling;
        main.parentNode.insertBefore(fill, under);
        fill.style.transformBox = 'fill-box';
        fill.style.transformOrigin = 'center';
        this.animate(
          fill,
          [{ transform: `scale(${big ? 0.96 : 0.72})` }, { transform: 'scale(1)' }],
          { duration: 1200, easing: ZOOM_OUT },
        );
      }
    const timing = { duration: beat, delay: rise, iterations: Infinity, fill: 'none' };
    // L'onde n'est que le fond qui s'étend (ni bordure orange, ni halo blanc), seulement pendant
    // la visite (retours du 13 déc.). Elle déborde de RIPPLE_PX pixels d'écran quel que soit le
    // zoom ou la taille de l'élément : un contour de même couleur que le fond s'épaissit.
    // Pour une corde, le fond est le trait lui-même : il s'élargit d'autant.
    // Pendant la visite, le fond s'efface avec l'onde jusqu'à 0 : la bordure seule reste, et
    // l'on voit ce qu'il y a dessous (retour du 13 déc.).
    if (!pulse)
      for (const fill of g.querySelectorAll('.hl-fill'))
        this.animate(fill, [{ opacity: 1, easing: FLASH_OUT }, { opacity: 0 }], {
          duration: zoom,
          delay: rise,
          easing: 'linear',
        });
    if (!pulse)
      for (const main of g.querySelectorAll('.hl-main')) {
        const ring = main.cloneNode(),
          base = line ? Number(main.getAttribute('stroke-width')) || 0 : 0,
          // Courbes portées par les images clés seules, sans la courbe globale d'animate().
          wave = { duration: zoom, delay: rise, fill: 'none', easing: 'linear' };
        ring.classList.replace('hl-main', 'hl-ripple');
        ring.removeAttribute('stroke-dasharray');
        ring.removeAttribute('mask');
        ring.removeAttribute('data-pad-mask');
        if (!line) {
          ring.setAttribute('fill', hl);
          ring.setAttribute('fill-opacity', '1');
          ring.setAttribute('stroke', hl);
          ring.setAttribute('stroke-linejoin', 'round');
        }
        ring.setAttribute('stroke-opacity', '1');
        ring.style.opacity = '0';
        g.insertBefore(ring, g.querySelector(':scope > :not(.hl-ripple, .hl-mask)'));
        // L'épaisseur et le fondu de l'onde ont chacun leur courbe : deux animations.
        this.animate(
          ring,
          [
            { strokeWidth: base, easing: ZOOM_OUT },
            { strokeWidth: base + (2 * RIPPLE_PX) / this.px() },
          ],
          wave,
        );
        this.animate(ring, [{ opacity: 0.35, easing: FLASH_OUT }, { opacity: 0 }], wave);
      }
    if (pulse)
      for (const node of g.querySelectorAll(':scope > :not(.hl-ripple, .hl-mask)'))
        this.animate(
          node,
          [
            { opacity: 1, easing: BREATH },
            { opacity: 0.35, offset: 0.5, easing: BREATH },
            { opacity: 1, offset: 1 },
          ],
          // Sans la courbe globale d'animate(), qui déformait le cycle (chute rapide, palier).
          { ...timing, easing: 'linear' },
        );
  }
  /** Rayon des pastilles à l'écran : 14 px, un peu moins sur un téléphone tenu verticalement. */
  chipPx() {
    const w = this.svg.getBoundingClientRect().width || VIEW.width;
    return Math.max(10, Math.min(14, w / 32));
  }
  /** Écart, en unités du monde, entre un bord et le centre d'une pastille posée à côté. */
  chipGap() {
    return (this.chipPx() + 4) / this.px();
  }
  /**
   * Numéro de corde : au sillet, les cordes sont trop serrées pour y poser les pastilles. Elles
   * s'alignent donc en éventail à gauche du sillet, chacune reliée à sa corde par un trait.
   */
  stringChip(n) {
    const { nut, stringY, strings } = this.inst,
      group = el('g', { class: 'anatomy-string-chip' }, this.labels),
      s = 1 / this.px(),
      // La colonne doit tenir dans la hauteur de la scène (téléphone, 6 cordes et plus). Si elle
      // est trop haute, les pastilles se rapprochent et passent en quinconce (une sur deux
      // décalée vers la droite) : elles gardent leur taille et ne se chevauchent pas.
      H = this.svg.getBoundingClientRect().height || VIEW.height,
      avail = H - 12,
      side = this.spaceBeyond(nut[1], (stringY(1, nut[1]) + stringY(strings, nut[1])) / 2),
      tall = q => strings * (2 * q + 5) - 5 > avail,
      // Rayon : 14 px au plus, réduit (8 px au moins) si la place manque à côté du sillet.
      r = (q => Math.max(8, Math.min(q, (side - (tall(q) ? 34 : 28)) / (tall(q) ? 4 : 2))))(
        this.chipPx(),
      ),
      zig = tall(r),
      pitch = (zig ? Math.min(2 * r + 5, (avail - 2 * r) / (strings - 1)) : 2 * r + 5) * s,
      mid = (stringY(1, nut[1]) + stringY(strings, nut[1])) / 2,
      x = nut[1] + (r + 16 + (zig && n % 2 === 0 ? 2 * r + 4 : 0)) * s,
      // Colonne recalée verticalement pour rester entière dans la scène (marge de 6 px).
      shift = this.fitColumn(
        nut[1],
        mid + ((strings - 1) / 2) * pitch,
        mid - ((strings - 1) / 2) * pitch,
        r,
      ),
      y = mid + ((strings + 1) / 2 - n) * pitch + shift;
    const line = el(
      'line',
      {
        x1: this.inst.nutAt(n) + 0.5,
        y1: stringY(n, this.inst.nutAt(n)),
        x2: x - r * s,
        y2: y,
        stroke: this.colors().line,
        'stroke-width': (1.6 * s).toFixed(3),
        'stroke-linecap': 'round',
      },
      group,
    );
    this.animate(line, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    return this.chip(x, y, String(n), group, r);
  }
  /** Place à l'écran (px) entre le point (x, y) et le bord de la scène, du côté des x croissants. */
  spaceBeyond(x, y) {
    const ctm = this.labels.getScreenCTM?.(),
      box = this.svg.getBoundingClientRect();
    if (!ctm || !box.width) return Infinity;
    const p = new DOMPoint(x, y).matrixTransform(ctm),
      q = new DOMPoint(x + 1, y).matrixTransform(ctm),
      dx = q.x - p.x,
      dy = q.y - p.y,
      t = [
        dx > 0 ? (box.right - p.x) / dx : dx < 0 ? (box.left - p.x) / dx : Infinity,
        dy > 0 ? (box.bottom - p.y) / dy : dy < 0 ? (box.top - p.y) / dy : Infinity,
      ];
    return Math.min(...t) * Math.hypot(dx, dy);
  }
  /** Décalage (monde, en y) qui ramène dans la scène une colonne de pastilles allant de y0 à y1. */
  fitColumn(x, y0, y1, rpx) {
    const ctm = this.labels.getScreenCTM?.(),
      box = this.svg.getBoundingClientRect();
    if (!ctm || !box.height) return 0;
    const sy = y => new DOMPoint(x, y).matrixTransform(ctm).y,
      a = sy(y0),
      b = sy(y1),
      per = sy(y0 + 1) - a, // pixels d'écran par unité du monde, signé (la vue peut être tournée)
      top = Math.min(a, b) - rpx,
      bottom = Math.max(a, b) + rpx,
      lo = box.top + 6,
      hi = box.bottom - 6;
    let d = 0;
    if (top < lo) d = lo - top;
    else if (bottom > hi) d = hi - bottom;
    return per ? d / per : 0;
  }
  /** Pastille numérotée, toujours lisible : tournée à l'endroit, taille fixe à l'écran. */
  chip(x, y, text, parent = this.labels, rpx = this.chipPx()) {
    const s = 1 / this.px(),
      k = rpx / 14,
      r = 14 * k * s,
      outer = el('g', { transform: `translate(${x} ${y}) rotate(${-this.cam.r})` }, parent),
      inner = el('g', { class: 'anatomy-chip' }, outer);
    const C = this.colors();
    el('circle', { r: r, fill: C.chip, stroke: C.halo, 'stroke-width': (2 * s).toFixed(3) }, inner);
    const t = el(
      'text',
      {
        y: (5.6 * k * s).toFixed(3),
        'text-anchor': 'middle',
        'font-size': (16 * k * s).toFixed(3),
        'font-weight': '700',
        fill: C.halo,
      },
      inner,
    );
    t.textContent = text;
    this.animate(
      inner,
      [
        { transform: 'scale(0)' },
        { transform: 'scale(1.18)', offset: 0.6 },
        { transform: 'scale(1)' },
      ],
      {
        duration: 420,
      },
    );
    return outer;
  }
  /** Affiche la légende, puis attend ms (et son temps de lecture si read). */
  async step(gen, caption, ms, read = false) {
    this.guard(gen);
    if (caption) this.say(caption);
    await this.wait(ms + (read ? readTime(caption) : 0), gen);
  }
  /** Temps de lecture de la dernière légende affichée. */
  read() {
    return readTime(this.said);
  }
  // ---- visite guidée : le scénario (données) dit quoi montrer, chaque étape sait comment ----
  /**
   * Barre de progression en haut de l'image, comme des « stories » : un segment par étape du
   * scénario, le segment en cours se remplit ; le dégradé court d'un bord à l'autre.
   */
  async buildProgress() {
    if (!this.progress || this.durations) return;
    this.durations = await tourDurations(this.inst, this.tour, this);
    this.progress.innerHTML = this.durations
      .map(() => '<span class="anatomy-segment"><i></i></span>')
      .join('');
    this.fills = [...this.progress.querySelectorAll('i')];
    this.sizeProgress();
  }
  /** Étape précédente ou suivante ; après la dernière, fin de visite. */
  stepBy(d) {
    const cur = this.done ? this.tour.length : (this.stepIndex ?? 0),
      next = cur + d;
    if (next >= this.tour.length) return this.done || this.finish();
    this.play(Math.max(0, next));
  }
  /** Le dégradé de la barre court d'un bord à l'autre de la scène, à travers les segments. */
  sizeProgress() {
    if (!this.fills) return;
    const bar = this.progress.getBoundingClientRect();
    for (const f of this.fills) {
      const b = f.parentElement.getBoundingClientRect();
      f.style.backgroundSize = `${bar.width}px 100%`;
      f.style.backgroundPosition = `${bar.left - b.left}px 0`;
    }
  }
  drawProgress() {
    if (!this.fills) return;
    const cur = this.done ? this.fills.length : (this.stepIndex ?? -1),
      part =
        cur >= 0 && cur < this.fills.length
          ? Math.min(1, (this.time - this.stepStart) / (this.durations[cur] || 1))
          : 0;
    this.fills.forEach((f, i) => {
      const v = i < cur ? 1 : i === cur ? part : 0;
      if (f._v !== v) f.style.clipPath = `inset(0 ${100 - 100 * (f._v = v)}% 0 0)`;
    });
  }
  async play(from = 0) {
    this.started = true;
    const gen = ++this.gen;
    this.done = false;
    this.paused = false;
    this.syncControls(false);
    this.onStart?.();
    if (!this.alive()) return;
    this.clear();
    this.resetLesson();
    this.atEnd = false;
    this.time = 0;
    if (this.tour[0]?.show === 'resume') {
      this.setCamera(this.whole(180));
      this.setArtOpacity(1);
    } else {
      this.setCamera({ ...this.whole(0), z: this.whole(0).z * 0.82 });
      this.setArtOpacity(0);
    }
    await this.buildProgress();
    try {
      // Saut à une étape : les précédentes s'exécutent instantanément (cadrage, numéros…).
      for (const [i, step] of this.tour.entries()) {
        this.skipping = i < from;
        this.stepIndex = i;
        this.stepStart = this.time;
        await TOUR_STEPS[step.show].call(this, gen, step);
      }
      this.skipping = false;
      this.atEnd = true;
      this.finish();
    } catch (error) {
      if (error !== ABORT) throw error;
    }
  }
  /** Pastille de case, au-dessus du bord de la touche. */
  cellChip(k) {
    const { cellX, neckTop } = this.inst;
    return this.chip(cellX(k), neckTop(cellX(k)) - this.chipGap(), String(k));
  }
  /** Fin de visite (ou « Passer ») : basse entière tournée, bouton Suivant disponible. */
  finish() {
    // Visite pas encore lancée (dessin en chargement) : start() la finira dès qu'il sera prêt.
    if (!this.started) return void (this.skipFirst = true);
    // Autre scénario que la visite : « Passer » joue instantanément les étapes restantes, pour
    // finir sur leur dernière image (le diagramme du manche).
    if (this.tourName !== 'instrument' && !this.atEnd) return void this.play(this.tour.length);
    this.gen++;
    this.paused = false;
    this.skipping = false;
    this.done = true;
    this.drawProgress();
    if (this.tourName === 'instrument') {
      this.clear();
      this.setArtOpacity(1);
      this.setCamera(this.whole(180));
      this.say(this.inst.captions.end);
    }
    this.syncControls(true);
    this.onDone?.();
  }
  setSpeed(v) {
    if (this.mode !== 'tour') return;
    this.baseSpeed = v;
    this.applySpeed();
    this.root.querySelector('[data-anatomy-speed]')?.setAttribute('aria-pressed', String(v === 2));
  }
  /** Vitesse jouée : ×2 tant qu'un bord est tenu, sinon celle du bouton. */
  applySpeed() {
    this.speed = this.held ? 2 : this.baseSpeed;
    for (const a of this.anims) a.playbackRate = this.speed;
  }
  togglePause() {
    this.paused = !this.paused;
    for (const a of this.anims) this.paused ? a.pause() : a.play();
    this.syncControls(false);
  }
  syncControls(done) {
    const q = a => this.root.querySelector(`[data-anatomy-action="${a}"]`),
      pause = q('pause');
    if (!pause) return;
    // Une fois la visite finie, les deux boutons s'effacent sans libérer leur place.
    pause.parentElement.classList.toggle('is-done', done);
    this.root.classList.toggle('is-paused', this.paused && !done);
    pause.innerHTML = icon(this.paused ? 'play' : 'pause');
    pause.setAttribute('aria-label', this.paused ? 'Reprendre' : 'Mettre en pause');
  }
  // ---- page de question : la caméra rejoint le cadrage, puis la surbrillance s'anime ----
  /**
   * Question sur le diagramme du manche : même cadrage que la fin de l'animation, diagramme étiré,
   * pastilles de la question entourées d'une surbrillance qui respire. Toucher une pastille la
   * fait entendre.
   */
  showDiagramQuiz() {
    this.setCamera(fit(this.inst.frames[this.root.dataset.anatomyFrame] || this.inst.frames.start));
    this.setArtOpacity(0);
    this.buildDiagram().style.opacity = '1';
    this.layoutDiagram(1);
    for (const [k, c, text] of this.quizDots) {
      const node = this.placeDot(k, c, text || '');
      node.classList.add('is-touchable');
      node.addEventListener('pointerdown', () => this.sound(k, c));
      const at = this.spot(k, c);
      this.highlight(
        'ring',
        { ...at, r: Number(node.querySelector('circle').getAttribute('r')) + 4 / this.px() },
        { pulse: true },
      );
    }
    // Une fois par nouvel exemple : le rendu qui suit la bonne réponse ne la rejoue pas.
    const key = this.root.dataset.viewKey;
    if (
      'anatomyOpenNames' in this.root.dataset &&
      this.root.dataset.anatomyVariant > 0 &&
      !helpShown.has(key)
    ) {
      helpShown.add(key);
      this.openNamesHelp().catch(error => {
        if (error !== ABORT) throw error;
      });
    }
  }
  /**
   * Aide d'une question sur le nom complet d'une corde à vide : les noms complets des cordes à
   * vide reviennent un instant au sillet (Fade in + Scale-up, tenue 2 s, Scale-down 0,4 s).
   */
  async openNamesHelp() {
    const gen = this.gen,
      made = [],
      tags = [];
    await this.wait(400, gen);
    for (let k = 1; k <= this.inst.strings; k++) {
      let node = [...this.dotsLayer.children].find(n => n.k === k && n.c === 0);
      if (!node) {
        node = this.placeDot(k, 0);
        node.querySelector('circle').style.opacity = '0';
        made.push(node);
      }
      node._side = 'right';
      this.setDotText(node, this.nameOf(k, 0, true));
      tags.push(node._tag);
    }
    for (const tag of tags)
      this.animate(tag, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 300,
        easing: 'cubic-bezier(.16,1,.3,1)',
      });
    await this.wait(2300, gen);
    for (const tag of tags)
      this.animate(tag, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 400,
        easing: 'cubic-bezier(.32,0,.67,0)',
        fill: 'forwards',
      });
    await this.wait(400, gen);
    for (const node of made) node.remove();
    for (const tag of tags) tag.remove();
    for (const node of this.dotsLayer.children) delete node._tag;
  }
  async showQuiz() {
    if (this.root.dataset.anatomyKind === 'diagram') return this.showDiagramQuiz();
    const gen = ++this.gen,
      { anatomyFrame: frame, anatomyKind: kind } = this.root.dataset,
      raw = this.root.dataset.anatomyValue,
      value = /^\d+$/.test(raw) ? Number(raw) : raw,
      target = frame === 'full' ? this.whole(180) : fit(this.inst.frames[frame]),
      // Nouvel exemple après une erreur : la question repart du même cadrage, sans re-zoom.
      instant = this.root.dataset.anatomyVariant > 0;
    // La caméra reste où elle était (page précédente) et ne se déplace que si le cadrage change.
    const from = this.prevCamera?.r === 180 ? this.prevCamera : this.whole(180),
      same = ['x', 'y', 'z'].every(
        k => Math.abs(from[k] - target[k]) < 0.01 * (k === 'z' ? 1 : 100),
      );
    this.setCamera(instant || same ? target : from);
    this.setArtOpacity(1);
    try {
      if (!instant && !same) await this.moveCamera(target, 1100, gen);
      this.guard(gen);
      this.highlight(kind, value, { pulse: true });
    } catch (error) {
      if (error !== ABORT) throw error;
    }
  }
}

/** Monte la scène si elle ne l'est pas encore (appelé après chaque rendu). */
/**
 * Boutons de la barre de navigation pendant la visite : « Passer l'animation » à la place de
 * Suivant, puis « Revoir l'animation » à la place de Précédent. Symboles à droite du texte.
 */
export function anatomyNavigation(done) {
  return done
    ? `<button type="button" class="button secondary anatomy-nav" data-anatomy-nav="replay">Revoir l’animation${icon('replay')}</button>`
    : `<button type="button" class="button secondary anatomy-nav" data-anatomy-nav="skip">Passer l’animation${SKIP_ICON}</button>`;
}
/** Exécute « skip » ou « replay » sur la scène montée dans root. */
export function anatomyCommand(root, action) {
  const scene = mounted.get(root);
  if (!scene) return;
  if (action === 'skip') scene.finish();
  if (action === 'replay') scene.play();
}
/**
 * Changement de page : le bloc d'animation n'est pas au même endroit (contenu centré, hauteurs
 * différentes). Le contenu de la nouvelle page part de l'ancienne position et glisse jusqu'à la
 * sienne (ease-in-out), au lieu d'une coupure. À appeler après chaque rendu.
 */
let lastStage = null;
export function glideAnatomy(content, pageKey) {
  const stage = content?.querySelector('.anatomy-stage');
  if (!stage) return void (lastStage = null);
  // Pendant un glissement, la position mesurée serait faussée : on garde l'ancienne.
  if (lastStage?.key === pageKey && content.getAnimations?.().length) return;
  const top = stage.getBoundingClientRect().top,
    reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (lastStage && lastStage.key !== pageKey && !reduced && content.animate) {
    const dy = lastStage.top - top;
    if (Math.abs(dy) > 1)
      content.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
        duration: 520,
        easing: 'cubic-bezier(.65,0,.35,1)',
      });
  }
  lastStage = { key: pageKey, top };
}
export function mountAnatomy(root, options = {}) {
  if (!root || mounted.has(root)) return mounted.get(root);
  // Page remplacée (Précédent, Suivant, nouvel exemple…) : l'ancienne scène s'arrête net avant
  // que la nouvelle ne prenne le dessin.
  for (const scene of live) if (!scene.root.isConnected) scene.dispose();
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    scene = new AnatomyScene(root, { ...options, reduced });
  mounted.set(root, scene);
  globalThis.__anatomyScene = scene; // WIP aperçu : captures des images de style
  scene.start();
  return scene;
}
