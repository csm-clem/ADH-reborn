import { noteName, pitchLabel } from './core.js';

/*
 * Tutoriel avant exercice (aperçu « Nommer », décisions A–E du 15 déc. 2026).
 * Trois temps sur le vrai écran de l'exercice : 1) démonstration animée (barre « stories »,
 * doigt, mise en lumière), 2) essai guidé facultatif, jamais compté, 3) « C'est parti ».
 * « Passer » est visible dès la première seconde ; le bouton « ? » de l'en-tête le relance.
 * Couleurs : jetons --guide-* (exercise-tutorial.css), définis dans les 4 apparences.
 */
const esc = v =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const STEP_MS = { pastille: 2600, wheel: 3000, octave: 4200 };
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Gestes qui ont un tutoriel ; leur mémoire est guidance.seen['tutorial:<clé>']. */
export const TUTORIAL_KEYS = Object.freeze(['name', 'name-pitch']);

export class ExerciseTutorial {
  /** Seul le geste « Nommer » (avec ou sans chiffre) est prototypé pour l'instant. */
  static handles(help) {
    return help?.kind === 'name' && TUTORIAL_KEYS.includes(help.key);
  }
  constructor(pilot, { replay = false, help = null } = {}) {
    this.pilot = pilot;
    this.replay = replay;
    this.help = help;
    const real = pilot.session.queue[pilot.session.index],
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
    this.phase = 'demo';
    this.step = 0;
    this.errors = 0;
    this.message = null;
    this.answered = null;
    this.epoch = 0;
  }
  get question() {
    return this.phase === 'demo' ? this.demoQ : this.trialQ;
  }
  /** Pastilles affichées sur le manche (diagram). */
  get marks() {
    if (this.phase === 'demo' && this.steps[this.step] === 'octave') return this.octave;
    return [this.question.target];
  }
  label(p) {
    return this.pitch
      ? pitchLabel(p.midi, this.pilot.notation)
      : noteName(p.midi % 12, this.pilot.notation);
  }
  get text() {
    const step = this.steps[this.step],
      demo = this.demoQ.target;
    if (this.phase === 'demo') {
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
        ? { title: 'Bien !' }
        : {
            title: 'À vous, une fois.',
            detail:
              this.message ||
              (this.pitch ? 'Quelle note, avec son chiffre ?' : 'Quelle note ?') +
                ' Cet essai ne compte pas.',
          };
    return this.replay
      ? { title: 'Vous reprenez où vous en étiez.' }
      : { title: 'C’est parti !', detail: 'Le chronomètre démarre maintenant.' };
  }
  /** Couche ajoutée au vrai écran de l'exercice. */
  markup() {
    const { title, detail } = this.text,
      demo = this.phase === 'demo',
      bar = this.steps
        .map(
          (s, i) =>
            `<i class="${i < this.step || !demo ? 'is-done' : i === this.step ? 'is-current' : ''}" style="--step-ms:${STEP_MS[s]}ms"></i>`,
        )
        .join(''),
      primary =
        this.phase === 'go'
          ? `<button class="button primary" data-pilot-action="tutorial-go">${this.replay ? 'Reprendre' : 'C’est parti'}</button>`
          : '',
      skip =
        this.phase !== 'go'
          ? `<button class="text-button tutorial-skip" data-pilot-action="tutorial-skip">${this.phase === 'try' ? 'Passer l’essai' : 'Passer'}</button>`
          : '';
    return `<div class="exercise-tutorial is-${this.phase} step-${this.steps[this.step]}" data-view-key="exercise-tutorial-${this.epoch}" role="dialog" aria-modal="false" aria-label="Présentation de l’exercice">
<div class="tutorial-stories" aria-hidden="true">${bar}</div>
${demo ? '<div class="tutorial-scrim" data-animation-owned aria-hidden="true"></div><div class="tutorial-ring" data-animation-owned aria-hidden="true"></div><div class="tutorial-ring" data-animation-owned aria-hidden="true"></div><div class="tutorial-finger" data-animation-owned aria-hidden="true"><span></span></div><button class="tutorial-nav is-prev" data-pilot-action="tutorial-prev" aria-label="Étape précédente"></button><button class="tutorial-nav is-next" data-pilot-action="tutorial-next" aria-label="Étape suivante"></button>' : ''}
<section class="tutorial-card" data-animation-owned aria-live="polite">${demo && this.step === 0 ? `<p class="tutorial-kicker">${this.replay ? 'Rappel' : 'Nouvel exercice'} : Nommez !</p>` : ''}<h2>${esc(title)}</h2>${detail ? `<p>${esc(detail)}</p>` : ''}<div class="tutorial-actions">${skip}${primary}</div></section></div>`;
  }
  /** Mesure l'écran rendu, place la lumière, le doigt et la bulle. */
  mount() {
    const root = document.querySelector('.exercise-tutorial');
    if (!root) return;
    const card = root.querySelector('.tutorial-card'),
      finger = root.querySelector('.tutorial-finger'),
      step = this.steps[this.step],
      cell = p =>
        document.querySelector(
          `[data-pilot-string="${p.string}"][data-pilot-fret="${p.fret}"] .pilot-marker`,
        ),
      wheelButton = p =>
        document.querySelector(
          `.pilot-wheel [data-pilot-action=note][data-note="${this.value(p)}"]`,
        ),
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
        );
    let focus = null;
    if (this.phase === 'demo') {
      const demo = this.demoQ.target,
        pad = (r, n) => ({
          left: r.left - n,
          top: r.top - n,
          right: r.right + n,
          bottom: r.bottom + n,
        });
      let tip,
        holes = [];
      if (step === 'pastille') {
        const r = box(cell(demo));
        if (r) holes = [pad(r, 22)];
        tip = r;
      } else if (step === 'wheel') {
        const r = box(wheelButton(demo));
        if (r) holes = [pad(r, 10)];
        tip = r;
        wheelButton(demo)?.classList.add('tutorial-chosen');
      } else {
        // Deux petits cadres : les pastilles, puis les réponses (retour de Clément, 15 déc.).
        const dots = this.octave.map(p => box(cell(p))).filter(Boolean),
          answers = this.octave.map(p => box(wheelButton(p))).filter(Boolean);
        this.octave.forEach(p => wheelButton(p)?.classList.add('tutorial-chosen'));
        holes = [dots, answers].filter(r => r.length).map(r => pad(union(r), 12));
        tip = null;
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
          finger.classList.toggle('is-tapping', step === 'wheel');
        }
      }
      this.schedule();
    } else {
      // Le manche (pastille) et la roue restent visibles : la bulle se met ailleurs.
      const rects = [
        box(document.querySelector('#pilot-neck')),
        box(document.querySelector('.pilot-response-stage')),
      ].filter(Boolean);
      if (rects.length) focus = union(rects);
      this.avoid = rects;
      if (this.answered !== null) wheelButton(this.trialQ.target)?.classList.add('tutorial-chosen');
      if (this.errors >= 2 && this.answered === null)
        wheelButton(this.trialQ.target)?.classList.add('tutorial-suggest');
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
    // Entre deux cadres (paysage) : la place libre la plus proche, sans rien couvrir.
    if (this.avoid?.length > 1 && (side === 'compact' || side === 'top' || side === 'bottom')) {
      const hit = (cx, cy) =>
          this.avoid.some(
            r =>
              cx < r.right + 8 && cx + cw > r.left - 8 && cy < r.bottom + 8 && cy + ch > r.top - 8,
          ),
        mx = (f.left + f.right) / 2,
        my = (f.top + f.bottom) / 2;
      let best = null;
      for (let cy = 56; cy <= h - ch - 8; cy += 8)
        for (let cx = 8; cx <= w - cw - 8; cx += 8) {
          if (hit(cx, cy)) continue;
          const d = Math.hypot(cx + cw / 2 - mx, cy + ch / 2 - my);
          if (!best || d < best.d) best = { cx, cy, d };
        }
      if (best) {
        card.style.width = `${cw}px`;
        card.style.transform = `translate(${best.cx}px,${best.cy}px)`;
        card.dataset.side = 'between';
        return;
      }
    }
    if (side === 'compact') {
      // Pas de place libre : bandeau compact en haut, sur l'en-tête atténué.
      card.classList.add('is-compact');
      const cw2 = Math.min(560, w - 16);
      card.style.width = `${cw2}px`;
      card.style.transform = `translate(${Math.round((w - cw2) / 2)}px,8px)`;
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
    if (step === 'wheel') setTimeout(() => host.playNote(this.demoQ.target.midi), 700);
    if (step === 'octave')
      host.playSequence?.(
        this.octave.map(p => p.midi),
        { step: 0.7 },
      );
    this.timer = setTimeout(() => this.next(), STEP_MS[step] + (reducedMotion() ? 600 : 0));
  }
  go(phase, extra = {}) {
    clearTimeout(this.timer);
    Object.assign(this, { phase, ...extra });
    this.epoch++;
    this.pilot.emit();
  }
  next() {
    if (this.phase !== 'demo') return;
    if (this.step < this.steps.length - 1) {
      this.step++;
      this.pilot.emit();
    } else this.go('try', { message: null, answered: null, errors: 0 });
  }
  prev() {
    if (this.phase !== 'demo' || !this.step) return;
    this.timerStep = null;
    this.step--;
    this.pilot.emit();
  }
  answer(value) {
    if (this.phase !== 'try' || this.answered !== null) return;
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
    const string = this.pilot.profile.tuning.length - target.string;
    this.message =
      this.errors >= 2
        ? `C’est ${this.label(target)}, mis en évidence dans la roue.`
        : `Pas celle-ci. Regardez la pastille : corde ${string}${target.fret ? ', case ' + target.fret : ', à vide'}.`;
    this.pilot.emit();
  }
  action(name) {
    if (name === 'tutorial-next') this.next();
    else if (name === 'tutorial-prev') this.prev();
    else if (name === 'tutorial-skip') this.pilot.endTutorial('closed');
    else if (name === 'tutorial-go') this.pilot.endTutorial('read');
  }
  dispose() {
    cancelAnimationFrame(this.lightFrame);
    clearTimeout(this.timer);
  }
}
