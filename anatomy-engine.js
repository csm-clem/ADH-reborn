import { icon } from './ui-icons.js';
import { anatomyInstrument } from './anatomy-instruments.js';
import { esc } from './html.js';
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
// Appui tenu sur l'image au-delà de ce délai : pause, comme des « stories ».
const HOLD_MS = 250;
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

const line = ([a, b], x) => a * x + b;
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
      neck: { title: 'Le manche', text: 'C’est là que vos doigts appuient sur les cordes.' },
      closer: { text: 'Regardons le début du manche de plus près.' },
      string: {
        title: 'Une corde',
        text: `Elle vibre et produit la note. Votre ${short} en a ${n}.`,
      },
      cell: { title: 'Une case', text: 'L’espace entre deux frettes. C’est là que vous appuyez.' },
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
    label = tour
      ? `Animation : la ${inst.short}, puis chacune de ses parties en surbrillance.`
      : `La ${inst.short}, avec un élément en surbrillance.`;
  // Pause/lecture et bascule « ×2 » : deux boutons ronds côte à côte, sous la scène.
  // « Passer » et « Revoir » vivent dans la barre de navigation (anatomyNavigation).
  const controls = tour
    ? `<p class="anatomy-caption" aria-live="polite"></p><div class="anatomy-controls"><button type="button" class="icon-button" data-anatomy-action="pause" aria-label="Mettre en pause">${icon('pause')}</button><button type="button" class="icon-button anatomy-speed" data-anatomy-speed aria-pressed="false" aria-label="Vitesse double" title="Vitesse double">×2</button></div>`
    : '';
  return `<div class="anatomy${tour ? ' is-tour' : ''}" data-view-key="${esc(key)}" data-children-owned data-anatomy-instrument="${esc(inst.id)}" data-anatomy-mode="${tour ? 'tour' : 'quiz'}" data-anatomy-frame="${esc(t.frame)}" data-anatomy-kind="${esc(t.kind || '')}" data-anatomy-value="${esc(t.value ?? '')}" data-anatomy-variant="${esc(page.variant || 0)}"><div class="anatomy-stage"><svg class="anatomy-svg anatomy-art-svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}" aria-hidden="true"><g class="anatomy-camera"><g class="anatomy-art"></g></g></svg><canvas class="anatomy-raster" aria-hidden="true"></canvas><svg class="anatomy-svg anatomy-fx" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-label="${esc(label)}"><defs><linearGradient id="anatomy-hl-grad" x1=".933" y1=".75" x2=".067" y2=".25"><stop class="anatomy-hl-from" offset="0"/><stop class="anatomy-hl-to" offset="1"/></linearGradient></defs><g class="anatomy-camera"><g class="anatomy-overlay"></g><g class="anatomy-labels"></g></g></svg>${tour ? '<div class="anatomy-progress"></div>' : ''}</div>${controls}</div>`;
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

// Chaque texte reste affiché 1 s de plus que le mouvement qui l’accompagne (2 s le 12 déc.,
// ramené à 1 s par Clément le 15 déc. : trop lent).
const READ = 1000;
/**
 * Étapes du scénario (step.show). Durées et courbes validées sur la basse : un nouvel instrument
 * ne les change pas, il choisit seulement quoi montrer.
 */
const TOUR_STEPS = {
  // Apparition, corps à gauche : zoom avant continu, sans temps mort, jusqu'à la rotation.
  async intro(gen) {
    const z0 = this.whole(0).z;
    this.say(this.inst.captions.intro);
    await this.tween(
      2400 + READ,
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
    await this.wait(1300 + READ, gen);
  },
  // Corps, tête, manche (instrument sans tête : la tête est sautée).
  async parts(gen, { parts }) {
    for (const part of parts.filter(p => this.inst.parts[p])) {
      this.clear();
      this.highlight('part', part);
      await this.step(gen, this.inst.captions[part], 2800 + READ);
    }
    this.clear();
  },
  // Zoom sur les premières cases.
  async closer(gen, { frame }) {
    this.say(this.inst.captions.closer);
    await this.moveCamera(fit(this.inst.frames[frame]), 1500, gen);
    await this.wait(500 + READ, gen);
  },
  // Corde, case, frette, sillet : un élément à la fois.
  async elements(gen, { items }) {
    for (const [kind, raw] of items) {
      const value = raw === 'lowest' ? this.inst.strings : raw;
      this.clear();
      this.highlight(kind, value);
      await this.step(gen, this.inst.captions[kind], 3000 + READ);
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
    await this.wait(2600 + READ, gen);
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
    await this.wait(2300 + READ, gen);
  },
  // Le sillet, case 0.
  async open(gen) {
    const { nut, neckTop, nutLine } = this.inst;
    this.say(this.inst.captions.open);
    this.highlight('nut', 0);
    const x = nutLine ? nutLine[0] : (nut[0] + nut[1]) / 2;
    this.chip(x, neckTop(x) - this.chipGap(), '0');
    await this.wait(3200 + READ, gen);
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
    await this.wait(3000 + READ, gen);
  },
  // Déplacement jusqu'au repère à deux points.
  async twelve(gen, { frame }) {
    this.say(this.inst.captions.travel);
    await this.fadeOut('labels', 300, gen);
    this.clear();
    await this.moveCamera(fit(this.inst.frames[frame]), 1900, gen);
    this.highlight('inlay', this.inst.twelve);
    this.cellChip(this.inst.twelve);
    await this.step(gen, this.inst.captions.twelve, 3600 + READ);
  },
  // Dézoom sur l'instrument entier, puis le bouton Suivant (finish).
  async end(gen) {
    await this.fadeOut('labels', 250, gen);
    this.clear();
    await this.moveCamera(this.whole(180), 1900, gen);
  },
};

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
async function tourDurations(inst) {
  const out = [];
  for (const step of inst.tour) {
    let ms = 0;
    const add = n => ((ms += n), Promise.resolve()),
      timers = {
        wait: add,
        tween: add,
        rotate: add,
        moveCamera: (_, n) => add(n),
        fadeOut: (_, n) => add(n),
        step: (_, __, n) => add(n),
        guard: () => {},
      },
      dry = new Proxy({}, { get: (_, k) => (k === 'inst' ? inst : (timers[k] ?? MUTE)) });
    await TOUR_STEPS[step.show].call(dry, 0, step);
    out.push(ms);
  }
  return out;
}

class AnatomyScene {
  constructor(root, { onDone, onStart, reduced }) {
    Object.assign(this, { root, onDone, onStart, reduced });
    this.inst = anatomyInstrument(root.dataset.anatomyInstrument);
    this.mode = root.dataset.anatomyMode;
    this.svg = root.querySelector('.anatomy-fx');
    this.artSvg = root.querySelector('.anatomy-art-svg');
    [this.artCamera, this.camera] = root.querySelectorAll('.anatomy-camera');
    this.art = root.querySelector('.anatomy-art');
    this.canvas = root.querySelector('.anatomy-raster');
    this.levels = [];
    this.overlay = root.querySelector('.anatomy-overlay');
    this.labels = root.querySelector('.anatomy-labels');
    this.caption = root.querySelector('.anatomy-caption');
    this.progress = root.querySelector('.anatomy-progress');
    // Comme des « stories » : toucher le bord gauche de l'image revient à l'étape précédente, le
    // bord droit passe à la suivante. Seulement pendant la visite : les questions se répondent par
    // les boutons sous la scène, jamais en touchant l'instrument.
    this.progress?.insertAdjacentHTML(
      'afterend',
      '<button type="button" class="anatomy-tap" data-anatomy-tap="-1" aria-label="Étape précédente"></button><button type="button" class="anatomy-tap" data-anatomy-tap="1" aria-label="Étape suivante"></button>',
    );
    this.time = 0;
    this.paused = false;
    this.gen = 0;
    this.tasks = [];
    this.anims = [];
    this.speed = 1;
    this.prevCamera = lastCamera?.id === this.inst.id ? lastCamera.cam : null;
    this.cam = { ...this.whole(0) };
    root.addEventListener('click', e => {
      if (e.target.closest('[data-anatomy-speed]')) return this.setSpeed(this.speed === 2 ? 1 : 2);
      const tap = e.target.closest('[data-anatomy-tap]');
      // Un appui tenu a mis la visite en pause : le lâcher ne change pas d'étape.
      if (tap && this.swallowTap) return (this.swallowTap = false);
      if (tap) return this.stepBy(Number(tap.dataset.anatomyTap));
      const b = e.target.closest('[data-anatomy-action]');
      if (!b) return;
      e.preventDefault();
      const action = b.dataset.anatomyAction;
      if (action === 'pause') this.togglePause();
    });
    if (this.mode === 'tour') this.bindHold(root.querySelector('.anatomy-stage'));
  }
  /**
   * Comme des « stories » : garder le doigt (ou le clic) appuyé sur l'image met la visite en
   * pause, le relâcher la relance. Un appui bref reste un toucher (étape précédente ou suivante).
   * Sans effet si la visite est finie ou déjà en pause par le bouton.
   */
  bindHold(stage) {
    if (!stage) return;
    const release = () => {
      clearTimeout(this.holdTimer);
      if (!this.held) return;
      this.held = false;
      this.swallowTap = true;
      if (this.paused) this.togglePause();
    };
    stage.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button > 0 || this.done || this.paused) return;
      clearTimeout(this.holdTimer);
      this.swallowTap = false;
      this.holdTimer = setTimeout(() => {
        if (!this.alive() || this.done || this.paused) return;
        this.held = true;
        this.togglePause();
      }, HOLD_MS);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
      stage.addEventListener(type, release);
    stage.addEventListener('contextmenu', e => this.held && e.preventDefault());
  }
  async start() {
    live.add(this);
    this.measure();
    if (globalThis.ResizeObserver) {
      this.resizer = new ResizeObserver(() => {
        if (!this.alive()) return;
        this.sizeProgress();
        if (this.measure()) this.draw();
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
    if (this.mode === 'tour') this.play();
    else this.showQuiz();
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
      raster = !!best && (!rest || !own || this.need() <= best.width * 1.02);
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
    ctx.drawImage(level.bitmap, x0, y0, x1 - x0, y1 - y0);
  }
  setArtOpacity(v) {
    this.canvas.style.opacity = this.artSvg.style.opacity = String(v);
  }
  setCamera(c) {
    if (this.disposed) return;
    this.cam = c;
    lastCamera = { id: this.inst.id, cam: c };
    this.camera.setAttribute('transform', cameraTransform(c));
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
    if (!this.caption) return;
    const { title, text } = typeof caption === 'string' ? { text: caption } : caption;
    this.caption.replaceChildren();
    if (title) {
      const term = document.createElement('strong');
      term.className = 'anatomy-term';
      term.textContent = title;
      this.caption.append(term);
    }
    const body = document.createElement('span');
    body.textContent = text;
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
  async step(gen, caption, ms) {
    this.guard(gen);
    if (caption) this.say(caption);
    await this.wait(ms, gen);
  }
  // ---- visite guidée : le scénario (données) dit quoi montrer, chaque étape sait comment ----
  /**
   * Barre de progression en haut de l'image, comme des « stories » : un segment par étape du
   * scénario, le segment en cours se remplit ; le dégradé court d'un bord à l'autre.
   */
  async buildProgress() {
    if (!this.progress || this.durations) return;
    this.durations = await tourDurations(this.inst);
    this.progress.innerHTML = this.durations
      .map(() => '<span class="anatomy-segment"><i></i></span>')
      .join('');
    this.fills = [...this.progress.querySelectorAll('i')];
    this.sizeProgress();
  }
  /** Étape précédente ou suivante ; après la dernière, fin de visite. */
  stepBy(d) {
    const cur = this.done ? this.inst.tour.length : (this.stepIndex ?? 0),
      next = cur + d;
    if (next >= this.inst.tour.length) return this.done || this.finish();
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
    const gen = ++this.gen;
    this.done = false;
    this.paused = false;
    this.syncControls(false);
    this.onStart?.();
    if (!this.alive()) return;
    this.clear();
    this.time = 0;
    this.setCamera({ ...this.whole(0), z: this.whole(0).z * 0.82 });
    this.setArtOpacity(0);
    await this.buildProgress();
    try {
      // Saut à une étape : les précédentes s'exécutent instantanément (cadrage, numéros…).
      for (const [i, step] of this.inst.tour.entries()) {
        this.skipping = i < from;
        this.stepIndex = i;
        this.stepStart = this.time;
        await TOUR_STEPS[step.show].call(this, gen, step);
      }
      this.skipping = false;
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
    this.gen++;
    this.paused = false;
    this.skipping = false;
    this.done = true;
    this.drawProgress();
    this.clear();
    this.setArtOpacity(1);
    this.setCamera(this.whole(180));
    this.say(this.inst.captions.end);
    this.syncControls(true);
    this.onDone?.();
  }
  setSpeed(v) {
    if (this.mode !== 'tour') return;
    this.speed = v;
    for (const a of this.anims) a.playbackRate = v;
    this.root.querySelector('[data-anatomy-speed]')?.setAttribute('aria-pressed', String(v === 2));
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
    pause.innerHTML = icon(this.paused ? 'play' : 'pause');
    pause.setAttribute('aria-label', this.paused ? 'Reprendre' : 'Mettre en pause');
  }
  // ---- page de question : la caméra rejoint le cadrage, puis la surbrillance s'anime ----
  async showQuiz() {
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
  scene.start();
  return scene;
}
