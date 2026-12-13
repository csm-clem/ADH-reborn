import { icon } from './ui-icons.js';
/**
 * Scène animée « anatomie de la basse » du cours « Votre instrument » (basse 4 cordes).
 * Le dessin vectorisé (instruments/bass4-anatomy.svg) est filmé par une caméra (centre, zoom,
 * rotation) dont chaque mouvement est easé. Les surbrillances, numéros et légendes sont posés
 * par-dessus, dans les coordonnées du dessin, sur leur propre couche (voir ANATOMY_RASTERS).
 *
 * Coordonnées « monde » = unités du dessin (viewBox -4 -8 1208 364), photo d'origine : corps à
 * gauche, tête à droite, corde 4 (la plus grave) en haut. Après la rotation de 180°, la tête est
 * à gauche et la corde 1 (la plus aiguë) en haut, comme sur les schémas de l'application.
 */
export const ANATOMY_ART = './instruments/bass4-anatomy.svg';
// Format large (2,5:1) : peu de hauteur perdue sur un téléphone tenu verticalement.
export const VIEW = { width: 1000, height: 400 };
const HL = '#ff5b14';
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
const SKIP_ICON =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.5v13l8.5-6.5zm9 0v13l8.5-6.5z"/></svg>';

/** Mesures relevées sur la photo, en unités du dessin. */
export const GEOMETRY = {
  bounds: [-4, -8, 1204, 356],
  center: [600, 174],
  nut: [961.25, 963.75],
  // Frettes 1 à 20, du sillet vers le corps.
  frets: [
    909.99, 862.93, 818.95, 776.92, 737.61, 700.34, 665.58, 633.18, 602.22, 572.97, 545.63, 519.45,
    494.94, 471.96, 450.54, 429.94, 410.64, 392.88, 375.14, 358.76,
  ],
  top: [0.014619, 140.79],
  bottom: [-0.018394, 215.417],
  // Droites des cordes, index 0 = corde 4 (en haut sur la photo).
  strings: [
    [0.011819, 149.288],
    [0.003501, 169.371],
    [-0.005469, 189.182],
    [-0.015715, 209.545],
  ],
  bridge: 73.5,
  // [x, y, rayon, case]
  inlays: [
    [383.15, 177.7, 2.67, 19],
    [418.45, 178.4, 2.93, 17],
    [460.25, 178.25, 2.73, 15],
    [530.55, 192.75, 2.85, 12],
    [531.3, 162.5, 2.98, 12],
    [617.4, 178.0, 3.08, 9],
    [683.7, 177.95, 3.04, 7],
    [757.25, 177.75, 3.07, 5],
    [839.95, 177.8, 3.05, 3],
  ],
};
const G = GEOMETRY;
export const neckTop = x => G.top[0] * x + G.top[1];
export const neckBottom = x => G.bottom[0] * x + G.bottom[1];
/** Ordonnée de la corde n (1 = aiguë … 4 = grave) à l'abscisse x. */
export const stringY = (n, x) => G.strings[4 - n][0] * x + G.strings[4 - n][1];
/** Bord côté sillet (k = 0) ou frette k. */
export const fretX = k => (k === 0 ? G.nut[0] : G.frets[k - 1]);
/** Milieu de la case k (entre la frette k−1 et la frette k). */
export const cellX = k => (fretX(k - 1) + fretX(k)) / 2;

/** Cadrages, en rectangles du monde [x0, y0, x1, y1]. */
export const FRAMES = {
  full: G.bounds,
  // Sillet et cases 1 à 3.
  zoom3: [fretX(3) - 6, neckTop(fretX(3)) - 10, G.nut[1] + 12, neckBottom(fretX(3)) + 10],
  // Sillet et cases 1 à 5, avec la place des numéros (cordes à gauche, cases dessous).
  start: [fretX(5) - 8, neckTop(fretX(5)) - 24, G.nut[1] + 34, neckBottom(fretX(5)) + 16],
  // Cases 3 à 9 : les quatre repères de touche à un point (3, 5, 7, 9) et leurs numéros.
  inlays: [fretX(9) - 10, neckTop(fretX(9)) - 26, fretX(2) + 10, neckBottom(fretX(9)) + 10],
  // Cases 11 à 13, autour du repère à deux points.
  twelve: [fretX(13) - 14, neckTop(fretX(13)) - 26, fretX(10) + 14, neckBottom(fretX(13)) + 10],
};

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
export function fitRotated(r, margin = 0.92) {
  const [x0, y0, x1, y1] = G.bounds,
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

/**
 * Légendes de la visite, dans l'ordre. Un élément nommé a un titre (le terme technique, mis en
 * valeur) et une description en mots simples. Vouvoiement, termes de docs/GLOSSAIRE.md.
 */
export const TOUR_CAPTIONS = {
  intro: { text: 'Voici une basse électrique à 4 cordes, vue de face.' },
  turn: { text: 'Tournons-la comme sur les schémas de l’application : la tête à gauche.' },
  body: { title: 'Le corps', text: 'Il porte les micros, qui captent la vibration des cordes.' },
  head: { title: 'La tête', text: 'Ses mécaniques servent à accorder les cordes.' },
  neck: { title: 'Le manche', text: 'C’est là que vos doigts appuient sur les cordes.' },
  closer: { text: 'Regardons le début du manche de plus près.' },
  string: { title: 'Une corde', text: 'Elle vibre et produit la note. Votre basse en a 4.' },
  cell: { title: 'Une case', text: 'L’espace entre deux frettes. C’est là que vous appuyez.' },
  fret: { title: 'Une frette', text: 'La barrette de métal qui sépare deux cases.' },
  nut: {
    title: 'Le sillet',
    text: 'La pièce claire au début du manche. Les cases partent de lui.',
  },
  stringNumbers: {
    title: 'Les numéros de corde',
    text: 'De l’aiguë à la grave : corde 1 en haut, corde 4 en bas.',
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
    text: 'Ces points fixes incrustés aident à compter : ils marquent les cases 3, 5, 7 et 9.',
  },
  travel: { text: 'Plus loin sur le manche…' },
  twelve: {
    title: 'Case 12',
    text: 'Ce repère de touche a deux points : il marque le milieu de la corde.',
  },
  end: { text: 'Voilà votre basse. À vous de repérer ces éléments !' },
};

/** Rappel affiché après une bonne réponse : le terme et sa description. */
export function anatomyRecall(page) {
  const t = anatomyTarget(page),
    topic = page.anatomy?.recall;
  if (topic === 'stringNumbers')
    return { title: `Corde ${t.value}`, text: TOUR_CAPTIONS.stringNumbers.text };
  if (topic === 'cellNumbers')
    return { title: `Case ${t.value}`, text: TOUR_CAPTIONS.cellNumbers.text };
  if (t.kind === 'part') return TOUR_CAPTIONS[t.value];
  if (t.kind === 'inlay') return TOUR_CAPTIONS.twelve;
  return TOUR_CAPTIONS[t.kind] || null;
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

const esc = v =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/** Balisage de la scène. Son contenu appartient au script (data-children-owned). */
export function anatomyMarkup(page) {
  const tour = page.visual === 'anatomy-tour',
    t = anatomyTarget(page),
    key = `anatomy-${page.id}-${page.variant || 0}`,
    label = tour
      ? 'Animation : la basse, puis chacune de ses parties en surbrillance.'
      : 'La basse, avec un élément en surbrillance.';
  // Pause/lecture et bascule « ×2 » : deux boutons ronds côte à côte, sous la scène.
  // « Passer » et « Revoir » vivent dans la barre de navigation (anatomyNavigation).
  const controls = tour
    ? `<p class="anatomy-caption" aria-live="polite"></p><div class="anatomy-controls"><button type="button" class="icon-button accent" data-anatomy-action="pause" aria-label="Mettre en pause">${icon('pause')}</button><button type="button" class="icon-button accent anatomy-speed" data-anatomy-speed aria-pressed="false" aria-label="Vitesse double" title="Vitesse double">×2</button></div>`
    : '';
  return `<div class="anatomy${tour ? ' is-tour' : ''}" data-view-key="${esc(key)}" data-children-owned data-anatomy-mode="${tour ? 'tour' : 'quiz'}" data-anatomy-frame="${esc(t.frame)}" data-anatomy-kind="${esc(t.kind || '')}" data-anatomy-value="${esc(t.value ?? '')}" data-anatomy-variant="${esc(page.variant || 0)}"><div class="anatomy-stage"><svg class="anatomy-svg anatomy-art-svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}" aria-hidden="true"><g class="anatomy-camera"><g class="anatomy-art"></g></g></svg><canvas class="anatomy-raster" aria-hidden="true"></canvas><svg class="anatomy-svg anatomy-fx" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-label="${esc(label)}"><g class="anatomy-camera"><g class="anatomy-overlay"></g><g class="anatomy-labels"></g></g></svg></div>${controls}</div>`;
}

let artRequest = null;
function artText() {
  artRequest ||= fetch(ANATOMY_ART)
    .then(r => (r.ok ? r.text() : Promise.reject(new Error('Dessin introuvable'))))
    .catch(error => {
      artRequest = null;
      throw error;
    });
  return artRequest;
}
const loadArt = () =>
  artText().then(text =>
    text.slice(text.indexOf('>', text.indexOf('<svg')) + 1, text.lastIndexOf('</svg>')),
  );

/**
 * Performance (téléphones d'entrée de gamme, Moto g35). Trois couches superposées :
 * - le dessin vectoriel (SVG), net à tout zoom mais lourd à redessiner : il n'est affiché qu'à
 *   l'arrêt, quand aucune image pré-calculée n'est assez fine pour le cadrage ;
 * - une image pré-calculée du dessin (WebP, 1024/2048/4096 px de large, décodée hors du fil
 *   principal), peinte dans un canvas : c'est elle qui bouge avec la caméra ;
 * - les surbrillances et pastilles (SVG transparent) : leurs animations ne redessinent plus
 *   la basse.
 * Régénérer les images après toute retouche du dessin : python tools/anatomy/bass-anatomy-raster.py
 */
export const ANATOMY_RASTERS = [1024, 2048, 4096].map(width => ({
  width,
  src: `./instruments/bass4-anatomy-${width}.webp`,
}));
const ART_WIDTH = GEOMETRY.bounds[2] - GEOMETRY.bounds[0];
// Gros plans de la visite (cases 1 à 3, case 12) : zoom 3,3 à 5,4.
const CLOSE_ZOOM = 4;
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
// Le dessin vectoriel, analysé une seule fois puis passé de scène en scène.
let vectorNode = null;

const ABORT = Symbol('abort');
const mounted = new WeakMap();
// Dernier cadrage filmé : la question suivante repart de là, sans revenir à la vue d'ensemble.
let lastCamera = null;
const el = (name, attrs = {}, parent) => {
  const n = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
};

class AnatomyScene {
  constructor(root, { onDone, onStart, reduced }) {
    Object.assign(this, { root, onDone, onStart, reduced });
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
    this.time = 0;
    this.paused = false;
    this.gen = 0;
    this.tasks = [];
    this.anims = [];
    this.speed = 1;
    this.prevCamera = lastCamera;
    this.cam = { ...fit(FRAMES.full, 0), z: fitRotated(0) };
    root.addEventListener('click', e => {
      if (e.target.closest('[data-anatomy-speed]')) return this.setSpeed(this.speed === 2 ? 1 : 2);
      const b = e.target.closest('[data-anatomy-action]');
      if (!b) return;
      e.preventDefault();
      const action = b.dataset.anatomyAction;
      if (action === 'pause') this.togglePause();
    });
  }
  async start() {
    this.measure();
    if (globalThis.ResizeObserver)
      new ResizeObserver(() => this.measure() && this.draw()).observe(this.canvas);
    this.setArtOpacity(0);
    this.setCamera(this.cam);
    // La première image arrive vite (36 Ko) : la visite démarre dessus, sans à-coup.
    const first = this.prepareRaster();
    try {
      if (!vectorNode) {
        vectorNode = document.createElementNS(SVGNS, 'g');
        vectorNode.setAttribute('class', 'anatomy-vector');
        vectorNode.innerHTML = await loadArt();
      }
      this.vector = vectorNode;
      this.art.replaceChildren(this.vector);
      this.usingRaster = undefined;
      this.useArt(true);
    } catch {
      vectorNode = null;
      if (this.caption) this.caption.textContent = 'Le dessin de la basse n’a pas pu être chargé.';
      this.onDone?.();
      return;
    }
    await Promise.race([first, new Promise(r => setTimeout(r, 1500))]);
    if (!this.root.isConnected) return;
    if (this.mode === 'tour') this.play();
    else this.showQuiz();
  }
  // ---- horloge : avance seulement quand la scène est visible et pas en pause ----
  loop(now) {
    if (!this.root.isConnected) {
      this.gen++;
      return;
    }
    if (this.last != null && !this.paused) this.time += Math.min(now - this.last, 64) * this.speed;
    this.last = now;
    for (const task of [...this.tasks]) task(this.time);
    this.raf = requestAnimationFrame(t => this.loop(t));
  }
  ensureLoop() {
    if (!this.raf) {
      this.last = null;
      this.raf = requestAnimationFrame(t => this.loop(t));
    }
  }
  guard(gen) {
    if (gen !== this.gen || !this.root.isConnected) throw ABORT;
  }
  wait(ms, gen) {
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
    if (this.reduced || ms <= 0) {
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
    return ART_WIDTH * this.devicePx() * z;
  }
  /** Images du dessin : d'abord celle de la vue d'ensemble, puis celle des gros plans. */
  prepareRaster() {
    const pick = z => ANATOMY_RASTERS.find(l => l.width >= this.need(z)) || ANATOMY_RASTERS.at(-1),
      wanted = [...new Set([pick(fitRotated(0)), pick(CLOSE_ZOOM)])];
    const load = level =>
      loadBitmap(level.src).then(bitmap => {
        if (!bitmap || !this.root.isConnected) return;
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
    const best = this.levels.at(-1),
      raster = !!best && (!rest || !this.vector || this.need() <= best.width * 1.02);
    if (raster === this.usingRaster) return;
    this.usingRaster = raster;
    this.canvas.style.visibility = raster ? '' : 'hidden';
    if (this.vector) this.vector.style.display = raster ? 'none' : '';
    if (raster) this.draw();
    else this.artCamera.setAttribute('transform', cameraTransform(this.cam));
  }
  /** Peint l'image la plus petite qui couvre le cadrage (la plus grande sinon). */
  draw() {
    if (!this.usingRaster || !this.ctx) return;
    const { ctx, box, cam } = this,
      need = this.need(),
      level = this.levels.find(l => l.width >= need) || this.levels.at(-1),
      [x0, y0, x1, y1] = GEOMETRY.bounds;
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
    this.cam = c;
    lastCamera = c;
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
  /** Rotation de 180° sur place, sans changer de zoom : la basse peut sortir du cadre en tournant. */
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
  highlight(kind, value, { pulse = false } = {}) {
    const s = 1 / this.px(),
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
        h.setAttribute('stroke', '#fff');
        h.setAttribute('stroke-opacity', '.9');
        h.setAttribute('fill', 'none');
        h.setAttribute('stroke-width', ((w + 3) * s).toFixed(3));
        g.insertBefore(h, node);
      };
    let shape,
      w = 3;
    if (kind === 'part') {
      const id = { body: 'bo-body', head: 'bo-head', neck: 'bo-fb' }[value];
      shape = el('use', { href: '#' + id, fill: HL, 'fill-opacity': '.14' }, g);
    } else if (kind === 'string') {
      // Tracée depuis le sillet : la partie visible de près s'allume d'abord.
      const x0 = G.nut[0],
        x1 = G.bridge;
      shape = el(
        'path',
        { d: `M${x0} ${stringY(value, x0)}L${x1} ${stringY(value, x1)}`, fill: 'none' },
        g,
      );
      w = 4;
    } else if (kind === 'cell') {
      const a = fretX(value - 1) - (value === 1 ? 0 : 1),
        b = fretX(value) + 1;
      shape = el(
        'path',
        {
          d: `M${a} ${neckTop(a)}L${b} ${neckTop(b)}L${b} ${neckBottom(b)}L${a} ${neckBottom(a)}Z`,
          fill: HL,
          'fill-opacity': '.18',
        },
        g,
      );
      w = 2;
    } else if (kind === 'fret') {
      const x = fretX(value);
      shape = el(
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
      );
      w = 2;
    } else if (kind === 'nut') {
      const [a, b] = G.nut;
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
      for (const [x, y, r, f] of G.inlays.filter(i => i[3] === value)) {
        const c = el(
          'circle',
          { cx: x, cy: y, r: r + 2.2, fill: HL, 'fill-opacity': '.14', class: 'hl-main' },
          g,
        );
        stroke(c, 3);
        halo(c, 3);
        shape ||= c;
      }
      this.reveal(g, pulse);
      return g;
    }
    shape.classList.add('hl-main');
    stroke(shape, w);
    halo(shape, w);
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
    const big = g.dataset.kind === 'part',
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
        main.setAttribute('fill', 'none');
        main.parentNode.insertBefore(fill, main.previousSibling || main);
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
        if (!line) {
          ring.setAttribute('fill', HL);
          ring.setAttribute('fill-opacity', '1');
          ring.setAttribute('stroke', HL);
          ring.setAttribute('stroke-linejoin', 'round');
        }
        ring.setAttribute('stroke-opacity', '1');
        ring.style.opacity = '0';
        g.insertBefore(ring, g.querySelector(':scope > :not(.hl-ripple)'));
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
      for (const node of g.querySelectorAll(':scope > :not(.hl-ripple)'))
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
   * Numéro de corde : au sillet, les cordes sont trop serrées pour y poser 4 pastilles. Elles
   * s'alignent donc en éventail à gauche du sillet, chacune reliée à sa corde par un trait.
   */
  stringChip(n) {
    const group = el('g', { class: 'anatomy-string-chip' }, this.labels),
      s = 1 / this.px(),
      r = this.chipPx(),
      pitch = (2 * r + 5) * s,
      mid = (stringY(1, G.nut[1]) + stringY(4, G.nut[1])) / 2,
      x = G.nut[1] + (r + 16) * s,
      y = mid + (2.5 - n) * pitch;
    const line = el(
      'line',
      {
        x1: G.nut[1] + 0.5,
        y1: stringY(n, G.nut[1]),
        x2: x - r * s,
        y2: y,
        stroke: HL,
        'stroke-width': (1.6 * s).toFixed(3),
        'stroke-linecap': 'round',
      },
      group,
    );
    this.animate(line, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    return this.chip(x, y, String(n), group);
  }
  /** Pastille numérotée, toujours lisible : tournée à l'endroit, taille fixe à l'écran. */
  chip(x, y, text, parent = this.labels) {
    const s = 1 / this.px(),
      k = this.chipPx() / 14,
      r = 14 * k * s,
      outer = el('g', { transform: `translate(${x} ${y}) rotate(${-this.cam.r})` }, parent),
      inner = el('g', { class: 'anatomy-chip' }, outer);
    el('circle', { r: r, fill: HL, stroke: '#fff', 'stroke-width': (2 * s).toFixed(3) }, inner);
    const t = el(
      'text',
      {
        y: (5.6 * k * s).toFixed(3),
        'text-anchor': 'middle',
        'font-size': (16 * k * s).toFixed(3),
        'font-weight': '700',
        fill: '#fff',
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
  // ---- visite guidée ----
  async play() {
    const gen = ++this.gen,
      C = TOUR_CAPTIONS;
    this.paused = false;
    this.syncControls(false);
    this.onStart?.();
    this.clear();
    this.time = 0;
    this.setCamera({ ...fit(FRAMES.full, 0), z: fitRotated(0) * 0.82 });
    this.setArtOpacity(0);
    try {
      // Chaque texte reste affiché 2 s de plus que le mouvement qui l'accompagne (retour du 12 déc.).
      const READ = 2000;
      // 1. Apparition, corps à gauche.
      // Zoom avant continu, sans temps mort, jusqu'au début de la rotation.
      this.say(C.intro);
      const z0 = fitRotated(0);
      await this.tween(
        2400 + READ,
        t => {
          this.setArtOpacity(Math.min(1, t * 5));
          this.setCamera({ ...this.cam, z: z0 * lerp(0.82, 1, t) });
        },
        gen,
        t => 1 - (1 - t) ** 1.6,
      );
      // 2. Rotation de 180°.
      this.say(C.turn);
      await this.rotate(1700, gen);
      await this.wait(1300 + READ, gen);
      // 3. Corps, tête, manche.
      for (const part of ['body', 'head', 'neck']) {
        this.clear();
        this.highlight('part', part);
        await this.step(gen, C[part], 2800 + READ);
      }
      this.clear();
      // 4. Zoom sur les 3 premières cases.
      this.say(C.closer);
      await this.moveCamera(fit(FRAMES.zoom3), 1500, gen);
      await this.wait(500 + READ, gen);
      // 5. Corde, case, frette, sillet.
      for (const [kind, value] of [
        ['string', 4],
        ['cell', 2],
        ['fret', 2],
        ['nut', 0],
      ]) {
        this.clear();
        this.highlight(kind, value);
        await this.step(gen, C[kind], 3000 + READ);
      }
      this.clear();
      // 6. Dézoom sur les 5 premières cases.
      await this.moveCamera(fit(FRAMES.start), 1200, gen);
      // 7. Numéros de corde, numéros de case, sillet = case 0, repères de touche.
      this.say(C.stringNumbers);
      for (let n = 1; n <= 4; n++) {
        this.stringChip(n);
        const line = this.highlight('string', n);
        line.style.opacity = '.55';
        await this.wait(380, gen);
      }
      await this.wait(2600 + READ, gen);
      this.clear('overlay');
      this.say(C.cellNumbers);
      // Les numéros de corde s'effacent : le « 0 » du sillet ne doit pas se mêler à eux.
      const strings = [...this.labels.querySelectorAll('.anatomy-string-chip')];
      await this.tween(300, t => strings.forEach(n => (n.style.opacity = String(1 - t))), gen);
      strings.forEach(n => n.remove());
      for (let k = 1; k <= 5; k++) {
        this.chip(cellX(k), neckTop(cellX(k)) - this.chipGap(), String(k));
        await this.wait(300, gen);
      }
      await this.wait(2300 + READ, gen);
      this.say(C.open);
      this.highlight('nut', 0);
      this.chip((G.nut[0] + G.nut[1]) / 2, neckTop(G.nut[0]) - this.chipGap(), '0');
      await this.wait(3200 + READ, gen);
      // Repères de touche : les numéros s'effacent, la caméra recule jusqu'aux cases 3 à 9, puis
      // chaque repère s'allume avec le numéro de sa case.
      this.say(C.inlays);
      await this.fadeOut('labels', 300, gen);
      this.clear();
      await this.moveCamera(fit(FRAMES.inlays), 1400, gen);
      for (const k of [3, 5, 7, 9]) {
        this.highlight('inlay', k);
        this.chip(cellX(k), neckTop(cellX(k)) - this.chipGap(), String(k));
        await this.wait(420, gen);
      }
      await this.wait(3000 + READ, gen);
      // 7 bis. Déplacement jusqu'à la case 12.
      this.say(C.travel);
      await this.fadeOut('labels', 300, gen);
      this.clear();
      await this.moveCamera(fit(FRAMES.twelve), 1900, gen);
      this.highlight('inlay', 12);
      this.chip(cellX(12), neckTop(cellX(12)) - this.chipGap(), '12');
      await this.step(gen, C.twelve, 3600 + READ);
      // 8. Dézoom sur la basse entière, puis le bouton Suivant.
      await this.fadeOut('labels', 250, gen);
      this.clear();
      await this.moveCamera({ ...fit(FRAMES.full, 180), z: fitRotated(180) }, 1900, gen);
      this.finish();
    } catch (error) {
      if (error !== ABORT) throw error;
    }
  }
  /** Fin de visite (ou « Passer ») : basse entière tournée, bouton Suivant disponible. */
  finish() {
    this.gen++;
    this.paused = false;
    this.clear();
    this.setArtOpacity(1);
    this.setCamera({ ...fit(FRAMES.full, 180), z: fitRotated(180) });
    this.say(TOUR_CAPTIONS.end);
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
      target =
        frame === 'full' ? { ...fit(FRAMES.full, 180), z: fitRotated(180) } : fit(FRAMES[frame]),
      // Nouvel exemple après une erreur : la question repart du même cadrage, sans re-zoom.
      instant = this.root.dataset.anatomyVariant > 0;
    // La caméra reste où elle était (page précédente) et ne se déplace que si le cadrage change.
    const from =
        this.prevCamera?.r === 180
          ? this.prevCamera
          : { ...fit(FRAMES.full, 180), z: fitRotated(180) },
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
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    scene = new AnatomyScene(root, { ...options, reduced });
  mounted.set(root, scene);
  scene.start();
  return scene;
}
