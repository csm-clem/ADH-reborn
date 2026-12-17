import { noteName, pitchLabel } from './core.js';
import { esc } from './html.js';
import { pilotCorrect, positionKey } from './pilot.js';

/*
 * Tutoriel avant exercice (aperçu « Nommer », décisions A–E du 15 déc. 2026).
 * Trois temps sur le vrai écran de l'exercice : 1) démonstration animée (barre « stories »,
 * doigt, mise en lumière), 2) essai guidé facultatif, jamais compté, 3) « C'est parti ».
 * « Passer » est visible dès la première seconde ; le bouton « ? » de l'en-tête le relance.
 * Couleurs : jetons --guide-* (exercise-tutorial.css), définis dans les 4 apparences.
 */
const STEP_MS = {
  pastille: 2600,
  wheel: 3000,
  octave: 4200,
  consigne: 3000,
  touch: 3200,
  sequence: 3600,
  play: 3600,
  miss: 3800,
};
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Gestes qui ont un tutoriel ; leur mémoire est guidance.seen['tutorial:<clé>'] (portée appli,
 * décision B du 15 déc.). « find » couvre aussi find-evaluation ; « motif » toutes les mélodies.
 */
export const TUTORIAL_KEYS = Object.freeze(['name', 'name-pitch', 'find', 'mix-intro', 'motif']);
/** Clé de mémoire d'une présentation : les variantes « -evaluation » ne se réaffichent plus. */
export const tutorialKey = key =>
  key?.startsWith('melody-') ? 'motif' : String(key || '').replace(/-evaluation$/, '');
/** Clés d'introduction couvertes par un tutoriel déjà vu. */
export const coveredKeys = key => [key, key + '-evaluation'];

const KICKER = {
  name: 'Nommez !',
  find: 'Retrouvez !',
  motif: 'Jouez la suite !',
};

export class ExerciseTutorial {
  /**
   * Gestes pris en charge : Nommer, Retrouver, la mélodie (démonstration), le mélange (une
   * carte), et la découverte (encart non bloquant, décision A du 15 déc.). Un terme avancé
   * (même son, deux positions) garde son écran plein.
   */
  static handles(help, stage) {
    if (!help) return false;
    if (help.kind === 'name') return stage === 'practice' && TUTORIAL_KEYS.includes(help.key);
    if (help.kind === 'find' || help.kind === 'mix') return stage === 'practice';
    if (help.kind === 'motif') return stage === 'motif';
    if (help.kind === 'family' || help.kind === 'neck')
      return stage === 'discovery' && !help.advanced;
    return false;
  }
  constructor(pilot, { replay = false, help = null } = {}) {
    this.pilot = pilot;
    this.replay = replay;
    this.help = help;
    const stage = pilot.session.stage,
      real = pilot.session.queue[pilot.session.index];
    this.kind =
      help?.kind === 'family' || help?.kind === 'neck'
        ? 'discovery'
        : help?.kind === 'mix'
          ? 'mix'
          : stage === 'motif'
            ? 'motif'
            : real?.mode === 'find'
              ? 'find'
              : 'name';
    this.key = tutorialKey(help?.key);
    this.phase = 'demo';
    this.step = 0;
    this.errors = 0;
    this.message = null;
    this.answered = null;
    this.epoch = 0;
    this.demos = [];
    if (this.kind === 'name') this.setupName(real);
    else if (this.kind === 'find') this.setupFind(real);
    else if (this.kind === 'motif') this.setupMotif();
    else {
      this.steps = [];
      this.phase = this.kind === 'discovery' ? 'note' : 'go';
    }
  }
  setupName(real) {
    const pilot = this.pilot,
      pitch = real.answerKind === 'pitch',
      value = p => (pitch ? p.midi : p.midi % 12),
      pool = pilot.module.pool,
      // Ni la démonstration ni l'essai ne donnent la réponse de la vraie question.
      others = pool.filter(p => value(p) !== value(real.target)),
      demo = others[0] || real.target,
      trial = others.find(p => value(p) !== value(demo)) || demo;
    this.pitch = pitch;
    this.value = value;
    this.demoQ = { ...real, id: 'tutorial-demo', target: demo };
    this.trialQ = { ...real, id: 'tutorial-trial', target: trial };
    // Chiffre d'octave : deux positions de même nom (E2 / E4 sur les cordes à vide).
    const twin = pitch
      ? pool.find(p => p.midi % 12 === demo.midi % 12 && p.midi !== demo.midi)
      : null;
    this.octave = twin ? [demo, twin].sort((a, b) => a.midi - b.midi) : null;
    this.steps = ['pastille', 'wheel', ...(this.octave ? ['octave'] : [])];
  }
  /**
   * Mélodie : la démonstration ne joue pas la vraie mélodie (retour de Clément, 17 déc.) mais
   * une suite d'exemple sur les cordes à vide 1, 2, 3 : deux bonnes notes, puis une fausse.
   */
  setupMotif() {
    const { tuning } = this.pilot.profile,
      fret = this.pilot.zone?.start || 0,
      at = n => {
        const string = tuning.length - n;
        return { string, fret, midi: tuning[string] + fret };
      };
    this.demoMotif = [at(1), at(2), at(3), at(1)];
    this.miss = at(Math.min(4, tuning.length));
    this.steps = ['sequence', 'play', 'miss'];
    this.beat = 0;
  }
  /** Découverte : y a-t-il deux positions de même hauteur à expliquer (une fois par instrument) ? */
  get twins() {
    const focus = this.pilot.module.focus || [],
      seen = this.pilot.data.seenInstructions || [];
    return (
      !this.twinDone &&
      !seen.includes('same-sound') &&
      focus.some(a => focus.some(b => a !== b && a.midi === b.midi))
    );
  }
  show(phase, extra = {}) {
    Object.assign(this, extra, { phase, shown: null });
    this.epoch++;
  }
  /** Fin d'un encart de découverte : on attend la suite s'il reste « même son » à montrer. */
  after() {
    if (this.twins) this.go('wait');
    else this.pilot.endTutorial('read');
  }
  setupFind(real) {
    const pool = this.pilot.module.pool,
      // Ni la même note ni la même corde que la vraie question : rien n'est donné d'avance.
      others = pool.filter(p => p.midi !== real.target.midi && p.string !== real.target.string),
      demo = others[0] || pool.find(p => p.midi !== real.target.midi) || real.target,
      trial =
        others.find(p => p.midi !== demo.midi && p.string !== demo.string) ||
        others.find(p => p.midi !== demo.midi) ||
        demo;
    this.pitch = true;
    this.value = p => p.midi;
    this.demoQ = { ...real, id: 'tutorial-demo', target: demo };
    this.trialQ = { ...real, id: 'tutorial-trial', target: trial };
    this.steps = ['consigne', 'touch'];
  }
  get question() {
    if (!this.demoQ) return null;
    return this.phase === 'demo' ? this.demoQ : this.trialQ;
  }
  /** Pastilles « question » affichées sur le manche (Nommer). */
  get marks() {
    if (this.phase === 'demo' && this.steps[this.step] === 'octave') return this.octave;
    return this.question ? [this.question.target] : [];
  }
  label(p) {
    return this.pitch
      ? pitchLabel(p.midi, this.pilot.notation)
      : noteName(p.midi % 12, this.pilot.notation);
  }
  stringNumber(p) {
    return this.pilot.profile.tuning.length - p.string;
  }
  get text() {
    const step = this.steps[this.step],
      left = this.pilot.session.queue.length - this.pilot.session.index;
    if (this.kind === 'discovery') {
      // 2e temps (retour du 17 déc.) : la première note trouvée, et ce que dit son chiffre.
      if (this.phase === 'twin') {
        const [a, b] = this.pair,
          where = p => `corde ${this.stringNumber(p)}, ${p.fret ? 'case ' + p.fret : 'à vide'}`;
        return {
          title: `${pitchLabel(a.midi, this.pilot.notation)} : deux positions, un même son !`,
          detail: `${where(a).replace(/^c/, 'C')}, et ${where(b)}.`,
        };
      }
      if (this.phase === 'rule')
        return {
          title: 'La consigne ne donne que la note ? Les deux conviennent.',
          detail: 'Si elle précise une corde, respectez-la.',
        };
      if (this.phase === 'found')
        return {
          title: `${pitchLabel(this.found.midi, this.pilot.notation)} : le chiffre indique l’octave.`,
          detail: 'Plus il est grand, plus la note est aiguë.',
        };
      return { title: this.help.brief || this.help.text, detail: this.help.briefDetail };
    }
    if (this.kind === 'mix')
      return {
        title: 'Cette fois-ci, vos notes se mélangent !',
        detail: this.help.brief || this.help.text,
      };
    if (this.phase === 'demo') {
      if (this.kind === 'find') {
        const demo = this.demoQ.target;
        if (step === 'consigne')
          return {
            title: `Votre mission : trouver ${this.label(demo)}, sur la corde ${this.stringNumber(demo)}.`,
          };
        return {
          title: 'Touchez-la sur le manche !',
          detail: 'Bonne case : elle s’allume et sonne.',
        };
      }
      if (this.kind === 'motif') {
        if (step === 'sequence')
          return {
            title: 'Une suite de notes, à jouer dans l’ordre.',
            detail: 'Indice : la corde est précisée sous chaque note.',
          };
        // Étape 2 sans texte : l'animation suffit (retour du 17 déc.).
        if (step === 'play') return { title: '' };
        return { title: 'Une fausse note ? Retour à la première !' };
      }
      const demo = this.demoQ.target;
      if (step === 'pastille') return { title: 'Une pastille apparaît sur le manche.' };
      if (step === 'wheel')
        return {
          title: this.pitch
            ? 'Touchez son nom dans la roue, avec son chiffre.'
            : 'Touchez son nom dans la roue.',
          detail: `Ici : ${this.label(demo)}.`,
        };
      const [low, high] = this.octave;
      return {
        title: `${pitchLabel(low.midi, this.pilot.notation)} et ${pitchLabel(high.midi, this.pilot.notation)} : même nom.`,
        detail: 'Le chiffre indique l’octave : plus il est grand, plus la note est aiguë.',
      };
    }
    if (this.phase === 'try')
      return this.answered
        ? { title: 'Bravo !' }
        : {
            title: 'À vous de jouer !',
            detail:
              this.message ||
              (this.kind === 'find'
                ? 'Celui-ci ne compte pas, promis.'
                : (this.pitch ? 'Quelle note, avec son chiffre ?' : 'Quelle note ?') +
                  ' Cet essai ne compte pas.'),
          };
    if (this.replay) return { title: 'Vous reprenez où vous en étiez.' };
    // Pas de chronomètre affiché : on annonce ce qui attend, pas un compte à rebours.
    // Le bouton d'écoute est mis en lumière ; son coupé : c'est le bouton du son.
    if (this.kind === 'motif')
      return this.pilot.muted
        ? { title: 'À vous !', detail: 'Activez le son pour l’écouter d’abord.' }
        : { title: 'À vous ! Écoutez-la d’abord si vous voulez.' };
    return { title: `Prêt ? ${left} notes vous attendent.` };
  }
  get kicker() {
    if (this.kind === 'discovery') return this.phase === 'note' ? 'Cache-cache' : '';
    if (this.kind === 'mix') return 'Ça se corse\u202f!';
    if (this.phase !== 'demo' || this.step) return '';
    return `${this.replay ? 'Rappel' : 'Nouvel exercice'} : ${KICKER[this.kind]}`;
  }
  /** Couche ajoutée au vrai écran de l'exercice. */
  markup() {
    const { title, detail } = this.text,
      demo = this.phase === 'demo',
      kicker = this.kicker,
      bar = this.steps
        .map(
          (s, i) =>
            `<i class="${i < this.step || !demo ? 'is-done' : i === this.step ? 'is-current' : ''}" style="--step-ms:${STEP_MS[s]}ms"><b><u></u></b></i>`,
        )
        .join(''),
      primary =
        this.phase === 'go'
          ? `<button class="button primary" data-pilot-action="tutorial-go">${this.replay ? 'Reprendre' : 'C’est parti'}</button>`
          : this.phase === 'twin'
            ? `<button class="button secondary compact" data-pilot-action="tutorial-listen" ${this.pilot.muted ? 'disabled' : ''}>Écouter les deux</button><button class="button secondary compact" data-pilot-action="tutorial-go">Suivant</button>`
            : ['note', 'found', 'rule'].includes(this.phase)
              ? '<button class="button secondary compact" data-pilot-action="tutorial-go">Compris</button>'
              : '',
      skip = ['demo', 'try'].includes(this.phase)
        ? `<button class="text-button tutorial-skip" data-pilot-action="tutorial-skip">${this.phase === 'try' ? 'Passer l’essai' : 'Passer'}</button>`
        : '';
    // Découverte, encart fermé avant la première note trouvée : rien à l'écran.
    if (this.phase === 'wait')
      return `<div class="exercise-tutorial is-wait" data-view-key="exercise-tutorial-${this.epoch}" hidden></div>`;
    const lit =
      ['note', 'found', 'twin', 'rule'].includes(this.phase) ||
      (this.kind === 'motif' && this.phase === 'go');
    return `<div class="exercise-tutorial is-${this.phase} kind-${this.kind} step-${this.steps[this.step] || this.phase}" data-view-key="exercise-tutorial-${this.epoch}" role="${this.kind === 'discovery' ? 'note' : 'dialog'}" ${this.kind === 'discovery' ? '' : 'aria-modal="false"'} aria-label="${this.kind === 'discovery' ? 'Découverte' : 'Présentation de l’exercice'}">
${bar ? `<div class="tutorial-stories" aria-hidden="true">${bar}</div>` : ''}
${demo ? '<div class="tutorial-scrim" data-animation-owned aria-hidden="true"></div><div class="tutorial-ring" data-animation-owned aria-hidden="true"></div><div class="tutorial-ring" data-animation-owned aria-hidden="true"></div><div class="tutorial-finger" data-animation-owned aria-hidden="true"><span></span></div><button class="tutorial-nav is-prev" data-pilot-action="tutorial-prev" aria-label="Étape précédente"></button><button class="tutorial-nav is-next" data-pilot-action="tutorial-next" aria-label="Étape suivante"></button>' : ''}
${lit ? `<div class="tutorial-scrim" data-animation-owned aria-hidden="true"></div><div class="tutorial-ring" data-animation-owned aria-hidden="true"></div>${['twin', 'rule'].includes(this.phase) ? '<div class="tutorial-ring" data-animation-owned aria-hidden="true"></div>' : ''}` : ''}<section class="tutorial-card" data-animation-owned aria-live="polite">${kicker ? `<p class="tutorial-kicker">${kicker}</p>` : ''}${title ? `<h2>${esc(title)}</h2>` : ''}${detail ? `<p>${esc(detail)}</p>` : ''}<div class="tutorial-actions">${skip}${primary}</div></section></div>`;
  }
  /** Mesure l'écran rendu, place la lumière, le doigt et la bulle. */
  mount() {
    const root = document.querySelector('.exercise-tutorial');
    if (!root) return;
    const card = root.querySelector('.tutorial-card'),
      finger = root.querySelector('.tutorial-finger'),
      step = this.steps[this.step],
      cellBox = p =>
        document.querySelector(`[data-pilot-string="${p.string}"][data-pilot-fret="${p.fret}"]`),
      cell = p => cellBox(p)?.querySelector('.pilot-marker') || cellBox(p)?.querySelector('rect'),
      wheelButton = p =>
        document.querySelector(
          `.pilot-wheel [data-pilot-action=note][data-note="${this.value(p)}"]`,
        ),
      chips = () => [...document.querySelectorAll('.pilot-motif > span')],
      box = el => {
        const r = el?.getBoundingClientRect();
        return r && r.width ? r : null;
      },
      union = rects =>
        rects.reduce(
          (a, r) => ({
            left: Math.min(a.left, r.left),
            top: Math.min(a.top, r.top),
            right: Math.max(a.right, r.right),
            bottom: Math.max(a.bottom, r.bottom),
          }),
          { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
        ),
      pad = (r, n) => ({
        left: r.left - n,
        top: r.top - n,
        right: r.right + n,
        bottom: r.bottom + n,
      });
    // Barre « stories » : position de chaque barre dans le dégradé commun.
    const bars = root.querySelector('.tutorial-stories');
    bars
      ?.querySelectorAll('i')
      .forEach(
        bar =>
          (bar.style.cssText += `;--x:${bar.offsetLeft}px;--s:${bar.offsetWidth}px;--w:${bars.clientWidth}px`),
      );
    let focus = null;
    if (this.phase === 'demo') {
      let tip = null,
        tap = false,
        holes = [];
      if (this.kind === 'find') {
        const demo = this.demoQ.target;
        if (step === 'consigne') {
          const r = box(document.querySelector('.question-copy'));
          if (r) holes = [pad(r, 6)];
        } else {
          const r = box(cell(demo));
          if (r) holes = [pad(r, 22)];
          tip = r;
          tap = true;
          cellBox(demo)?.classList.add('tutorial-pop');
        }
      } else if (this.kind === 'motif') {
        const list = chips(),
          neck = box(document.querySelector('#pilot-neck')),
          row = box(document.querySelector('.pilot-motif')),
          b = this.beat;
        if (step === 'sequence') {
          if (row) holes = [pad(row, 8)];
        } else {
          holes = [neck && pad(neck, 4), row && pad(row, 8)].filter(Boolean);
          // play : 0 vers la 1re, 1 touche, 2 vers la 2e, 3 touche ; miss : 0 vers la fausse,
          // 1 touche (rouge), 2 la suite repart du début.
          const aim = step === 'play' ? this.demoMotif[b < 2 ? 0 : 1] : b < 2 ? this.miss : null;
          tip = aim && box(cell(aim));
          tap = !!tip;
          const done = step === 'play' ? (b >= 3 ? 2 : b >= 1 ? 1 : 0) : b >= 2 ? 0 : 2;
          list.forEach((chip, i) => {
            chip.classList.toggle('tutorial-done', i < done);
            chip.classList.toggle('tutorial-wrong', step === 'miss' && b === 1 && i === 2);
          });
        }
      } else {
        const demo = this.demoQ.target;
        if (step === 'pastille') {
          const r = box(cell(demo));
          if (r) holes = [pad(r, 22)];
          tip = r;
        } else if (step === 'wheel') {
          const r = box(wheelButton(demo));
          if (r) holes = [pad(r, 10)];
          tip = r;
          tap = true;
          wheelButton(demo)?.classList.add('tutorial-chosen');
        } else {
          // Deux petits cadres : les pastilles, puis les réponses (retour de Clément, 15 déc.).
          const dots = this.octave.map(p => box(cell(p))).filter(Boolean),
            answers = this.octave.map(p => box(wheelButton(p))).filter(Boolean);
          this.octave.forEach(p => wheelButton(p)?.classList.add('tutorial-chosen'));
          holes = [dots, answers].filter(r => r.length).map(r => pad(union(r), 12));
        }
      }
      if (holes.length) {
        focus = union(holes);
        this.avoid = holes;
        this.light(root, holes);
      }
      if (finger) {
        finger.classList.toggle('is-hidden', !tip);
        if (tip) {
          const x = tip.left + tip.width / 2,
            y = tip.top + tip.height / 2;
          finger.style.transform = `translate(${x}px,${y}px)`;
          const key = `${this.epoch}:${this.step}:${this.beat || 0}`;
          if (tap && finger.dataset.tap !== key) {
            finger.classList.remove('is-tapping');
            void finger.offsetWidth;
          }
          finger.dataset.tap = key;
          finger.classList.toggle('is-tapping', tap);
        }
      }
      this.schedule();
    } else {
      // Le manche et la zone de réponse restent visibles : la bulle se met ailleurs.
      const rects = [
        box(document.querySelector('#pilot-neck')),
        this.kind === 'discovery' && box(document.querySelector('.game-header')),
        box(document.querySelector('.pilot-response-stage')),
        this.kind === 'find' && box(document.querySelector('.question-copy')),
        this.kind === 'discovery' && box(document.querySelector('.pilot-answer')),
        this.kind === 'motif' && box(document.querySelector('.pilot-motif')),
      ].filter(Boolean);
      // Mise en lumière, le reste assombri (retour du 17 déc.) : découverte = le titre puis la
      // première note trouvée ; mélodie = le bouton d'écoute (ou du son, s'il est coupé).
      let holes = [];
      if (this.kind === 'discovery' && this.phase === 'note') {
        const h1 = document.querySelector('.question-copy h1'),
          range = h1 && document.createRange();
        if (range) range.selectNodeContents(h1);
        const t = range && box(range),
          neck = box(document.querySelector('#pilot-neck'));
        if (t)
          holes.push({
            left: t.left - 12,
            right: t.right + 12,
            top: t.top - 3,
            bottom: t.bottom + 3,
          });
        if (neck) holes.push(pad(neck, 4));
      } else if (this.kind === 'discovery' && ['found', 'twin', 'rule'].includes(this.phase)) {
        for (const p of this.phase === 'found' ? [this.found] : this.pair) {
          const r = box(cellBox(p)?.querySelector('.pilot-marker')),
            t = box(cellBox(p)?.querySelector('g, text'));
          if (r) holes.push(pad(t ? union([r, t]) : r, 14));
        }
      } else if (this.kind === 'motif' && this.phase === 'go') {
        const b = box(
          document.querySelector(
            this.pilot.muted ? '[data-pilot-action=mute]' : '[data-pilot-action=replay]',
          ),
        );
        if (b) holes.push(pad(b, 6));
      }
      if (holes.length) {
        this.light(root, holes);
        rects.push(...holes);
      }
      // Mélange : une seule carte, au centre de l'écran atténué.
      if (rects.length && this.kind !== 'mix') focus = union(rects);
      this.avoid = this.kind === 'mix' ? [] : rects;
      if (this.kind === 'name') {
        if (this.answered !== null)
          wheelButton(this.trialQ.target)?.classList.add('tutorial-chosen');
        if (this.errors >= 2 && this.answered === null)
          wheelButton(this.trialQ.target)?.classList.add('tutorial-suggest');
      }
    }
    if (card) this.placeCard(card, focus);
  }
  /** Voile percé d'un ou deux cadres ; glisse de la position précédente en 520 ms. */
  light(root, target) {
    const scrim = root.querySelector('.tutorial-scrim'),
      rings = [...root.querySelectorAll('.tutorial-ring')],
      from = this.shown || target,
      start = performance.now(),
      duration = reducedMotion() || !this.shown ? 0 : 520,
      ease = t => 1 - (1 - t) ** 3,
      mix = (a, b, t) => a + (b - a) * t,
      w = innerWidth,
      h = innerHeight,
      rr = ({ left: x, top: y, right, bottom }, r = 18) => {
        const W = right - x,
          H = bottom - y,
          k = Math.min(r, W / 2, H / 2);
        return `M${x + k} ${y}H${x + W - k}A${k} ${k} 0 0 1 ${x + W} ${y + k}V${y + H - k}A${k} ${k} 0 0 1 ${x + W - k} ${y + H}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + H - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`;
      };
    cancelAnimationFrame(this.lightFrame);
    const frame = now => {
      const t = duration ? ease(Math.min(1, (now - start) / duration)) : 1,
        holes = target.map((b, i) => {
          const a = from[i] || from[0];
          return {
            left: mix(a.left, b.left, t),
            top: mix(a.top, b.top, t),
            right: mix(a.right, b.right, t),
            bottom: mix(a.bottom, b.bottom, t),
          };
        });
      this.shown = holes;
      if (scrim)
        scrim.style.clipPath = `path(evenodd, "M0 0H${w}V${h}H0Z${holes.map(b => rr(b)).join('')}")`;
      rings.forEach((ring, i) => {
        const b = holes[i];
        ring.hidden = !b;
        if (b)
          Object.assign(ring.style, {
            transform: `translate(${b.left}px,${b.top}px)`,
            width: `${b.right - b.left}px`,
            height: `${b.bottom - b.top}px`,
          });
      });
      if (t < 1) this.lightFrame = requestAnimationFrame(frame);
    };
    frame(start);
  }
  /** Bulle dans la plus grande zone libre autour de l'élément mis en lumière. */
  placeCard(card, focus) {
    card.classList.remove('is-compact');
    const w = innerWidth,
      h = innerHeight,
      cw = Math.min(360, w - 24);
    card.style.width = `${cw}px`;
    const ch = card.offsetHeight,
      f = focus || { left: w / 2, right: w / 2, top: h / 2, bottom: h / 2 },
      room = [
        ['top', f.top],
        ['bottom', h - f.bottom],
        ['left', f.left],
        ['right', w - f.right],
      ].filter(([side, size]) =>
        side === 'left' || side === 'right' ? size >= Math.min(cw, 280) + 16 : size >= ch + 16,
      ),
      [side] = room.sort((a, b) => b[1] - a[1])[0] || ['compact'],
      width =
        side === 'left' || side === 'right'
          ? Math.min(cw, (side === 'left' ? f.left : w - f.right) - 24)
          : cw;
    let x, y;
    // Plusieurs zones à garder visibles : la place libre la plus proche, en rétrécissant la
    // bulle s'il le faut, sans rien couvrir (ni l'en-tête : retour de Clément, 17 déc.).
    if (this.avoid?.length > 1 && (side === 'compact' || side === 'top' || side === 'bottom')) {
      const mx = (f.left + f.right) / 2,
        my = (f.top + f.bottom) / 2;
      for (const tw of [cw, 300, 260, 220].filter((v, i, a) => v <= cw && a.indexOf(v) === i)) {
        card.style.width = `${tw}px`;
        const th = card.offsetHeight,
          hit = (cx, cy) =>
            this.avoid.some(
              r =>
                cx < r.right + 8 &&
                cx + tw > r.left - 8 &&
                cy < r.bottom + 8 &&
                cy + th > r.top - 8,
            );
        let best = null;
        for (let cy = 8; cy <= h - th - 8; cy += 8)
          for (let cx = 8; cx <= w - tw - 8; cx += 8) {
            if (hit(cx, cy) || (cy < 56 && this.kind !== 'discovery')) continue;
            const d = Math.hypot(cx + tw / 2 - mx, cy + th / 2 - my);
            if (!best || d < best.d) best = { cx, cy, d };
          }
        if (best) {
          card.style.transform = `translate(${best.cx}px,${best.cy}px)`;
          card.dataset.side = 'between';
          return;
        }
      }
      card.style.width = `${cw}px`;
    }
    if (side === 'compact') {
      // Pas de place libre : bandeau compact en bas, sur la zone de réponse atténuée,
      // jamais sur l'en-tête.
      card.classList.add('is-compact');
      // Découverte : sur le compteur (encore à 0), pour laisser le manche entièrement libre.
      const answer = this.kind === 'discovery' && document.querySelector('.pilot-answer');
      const a = answer ? answer.getBoundingClientRect() : null;
      if (a?.width) {
        card.classList.remove('is-compact');
        card.style.width = `${a.width}px`;
        card.style.transform = `translate(${Math.round(a.left)}px,${Math.round(a.top)}px)`;
        card.dataset.side = 'answer';
        return;
      }
      const cw2 = Math.min(560, w - 16);
      card.style.width = `${cw2}px`;
      card.style.transform = `translate(${Math.round((w - cw2) / 2)}px,${h - card.offsetHeight - 8}px)`;
      card.dataset.side = side;
      return;
    }
    if (side === 'top' || side === 'bottom') {
      x = Math.min(Math.max(12, (f.left + f.right) / 2 - width / 2), w - width - 12);
      y = side === 'top' ? Math.max(12, f.top - ch - 14) : Math.min(h - ch - 12, f.bottom + 14);
    } else {
      x = side === 'left' ? Math.max(12, f.left - width - 14) : f.right + 14;
      y = Math.min(Math.max(12, (f.top + f.bottom) / 2 - ch / 2), h - ch - 12);
    }
    card.style.width = `${width}px`;
    card.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    card.dataset.side = side;
  }
  schedule() {
    if (this.timerStep === `${this.epoch}:${this.step}`) return;
    this.timerStep = `${this.epoch}:${this.step}`;
    clearTimeout(this.timer);
    const step = this.steps[this.step],
      host = this.pilot.host;
    if (step === 'pastille') host.playNote(this.demoQ.target.midi);
    if (step === 'wheel' || (this.kind === 'find' && step === 'touch'))
      setTimeout(() => host.playNote(this.demoQ.target.midi), 700);
    if (this.kind === 'motif' && step !== 'sequence') {
      const beat = (n, ms, note) =>
        this.beats.push(
          setTimeout(() => {
            this.beat = n;
            if (note) host.playNote(note.midi);
            this.pilot.emit();
          }, ms),
        );
      this.beats?.forEach(clearTimeout);
      this.beats = [];
      this.beat = 0;
      if (step === 'play') {
        beat(1, 700, this.demoMotif[0]);
        beat(2, 1500);
        beat(3, 2200, this.demoMotif[1]);
      } else {
        beat(1, 700, this.miss);
        beat(2, 1900);
      }
    }
    if (step === 'octave')
      host.playSequence?.(
        this.octave.map(p => p.midi),
        { step: 0.7 },
      );
    this.timer = setTimeout(() => this.next(), STEP_MS[step] + (reducedMotion() ? 600 : 0));
  }
  go(phase, extra = {}) {
    clearTimeout(this.timer);
    this.beats?.forEach(clearTimeout);
    Object.assign(this, { phase, ...extra });
    this.epoch++;
    this.pilot.emit();
  }
  next() {
    if (this.phase !== 'demo') return;
    if (this.step < this.steps.length - 1) {
      this.beats?.forEach(clearTimeout);
      this.beat = 0;
      this.step++;
      this.pilot.emit();
    } else if (this.kind === 'motif') this.go('go');
    else this.go('try', { message: null, answered: null, errors: 0 });
  }
  prev() {
    if (this.phase !== 'demo' || !this.step) return;
    this.beats?.forEach(clearTimeout);
    this.beat = 0;
    this.timerStep = null;
    this.step--;
    this.pilot.emit();
  }
  /** Essai « Nommer » : un nom touché dans la roue. */
  answer(value) {
    if (this.kind !== 'name' || this.phase !== 'try' || this.answered !== null) return;
    const target = this.trialQ.target;
    if (value === this.value(target)) {
      this.answered = value;
      this.pilot.host.playNote(target.midi);
      this.pilot.emit();
      this.timer = setTimeout(() => this.go('go'), 900);
      return;
    }
    this.errors++;
    const button = document.querySelector(`.pilot-wheel [data-note="${value}"]`);
    button?.classList.remove('tutorial-shake');
    void button?.offsetWidth;
    button?.classList.add('tutorial-shake');
    const string = this.stringNumber(target);
    this.message =
      this.errors >= 2
        ? `C’est ${this.label(target)}, mis en évidence dans la roue.`
        : `Pas celle-ci. Regardez la pastille : corde ${string}${target.fret ? ', case ' + target.fret : ', à vide'}.`;
    this.pilot.emit();
  }
  /**
   * Touche sur le manche pendant le tutoriel. Rend true si elle est consommée ; la découverte
   * laisse passer la touche (l'encart se ferme, la touche compte).
   */
  tap(string, fret) {
    if (this.kind === 'discovery') {
      // La touche compte toujours. 1re note trouvée : son chiffre d'octave. Deux positions de
      // même hauteur trouvées : « même son, deux positions », en deux encarts (retour du 17 déc.,
      // à la place de l'ancien écran plein).
      const focus = this.pilot.module.focus || this.pilot.module.pool,
        explored = this.pilot.session.explored || [],
        hit = focus.find(x => x.string === string && x.fret === fret),
        fresh = hit && !explored.includes(positionKey(hit)),
        twin =
          fresh &&
          this.twins &&
          focus.find(x => x !== hit && x.midi === hit.midi && explored.includes(positionKey(x)));
      if (fresh && !explored.length) this.show('found', { found: hit });
      else if (twin) this.show('twin', { pair: [twin, hit].sort((a, b) => b.fret - a.fret) });
      else if (this.phase === 'found') this.after();
      return false;
    }
    if (this.kind !== 'find' || this.phase !== 'try' || this.answered !== null) return true;
    const target = this.trialQ.target,
      p = { string, fret, midi: this.pilot.profile.tuning[string] + fret };
    if (pilotCorrect(this.pilot.profile, this.trialQ, p)) {
      this.answered = p;
      this.demos = [{ ...p, color: 'var(--note-correct)' }];
      this.pilot.host.playNote(p.midi);
      this.pilot.emit();
      this.timer = setTimeout(() => this.go('go', { demos: [] }), 900);
      return true;
    }
    this.errors++;
    const n = this.stringNumber(target);
    this.message =
      this.errors >= 2
        ? 'Ici, regardez.'
        : p.string === target.string
          ? 'Bonne corde, mauvaise case.'
          : `Presque ! Essayez la corde ${n}.`;
    this.demos = [
      { ...p, color: 'var(--note-wrong)', wrong: true },
      ...(this.errors >= 2 ? [{ ...target, color: 'var(--note-correct)' }] : []),
    ];
    this.pilot.emit();
    return true;
  }
  /** Pastilles de démonstration dessinées par le manche (Retrouver, mélodie). */
  get neckDemos() {
    const step = this.steps[this.step];
    if (this.phase === 'demo' && this.kind === 'find' && step === 'touch')
      return [{ ...this.demoQ.target, color: 'var(--note-correct)' }];
    if (this.phase === 'demo' && this.kind === 'motif') {
      const ok = p => ({ ...p, color: 'var(--note-correct)' }),
        b = this.beat;
      if (step === 'play') return this.demoMotif.slice(0, b >= 3 ? 2 : b >= 1 ? 1 : 0).map(ok);
      if (step === 'miss')
        return b >= 2
          ? []
          : [
              ...this.demoMotif.slice(0, 2).map(ok),
              ...(b === 1 ? [{ ...this.miss, color: 'var(--note-wrong)', wrong: true }] : []),
            ];
    }
    return this.demos;
  }
  action(name) {
    if (name === 'tutorial-next') this.next();
    else if (name === 'tutorial-prev') this.prev();
    else if (name === 'tutorial-skip') this.pilot.endTutorial('closed');
    else if (name === 'tutorial-listen' && this.pair)
      this.pilot.host.playSequence?.(
        this.pair.map(p => p.midi),
        { step: 0.7 },
      );
    else if (name === 'tutorial-go' && this.kind === 'discovery') {
      if (this.phase === 'note') this.go('wait');
      else if (this.phase === 'twin') this.go('rule');
      else if (this.phase === 'rule') {
        this.twinDone = true;
        const seen = (this.pilot.data.seenInstructions ||= []);
        if (!seen.includes('same-sound')) seen.push('same-sound');
        this.after();
      } else this.after();
    } else if (name === 'tutorial-go') this.pilot.endTutorial('read');
  }
  dispose() {
    cancelAnimationFrame(this.lightFrame);
    clearTimeout(this.timer);
    this.beats?.forEach(clearTimeout);
  }
}
