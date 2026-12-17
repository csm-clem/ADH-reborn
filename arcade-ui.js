import { historyEntry, HISTORY_LIMIT } from './trajectory.js';
import { dispatchGameControl, focusGameControl, gameKeyboard } from './ui-actions.js';
import { resultFrame } from './result-frame.js';
import { gameHud } from './game-hud.js';
import {
  LAUNCH_DURATION,
  captureLaunchPage,
  launchMarkup,
  paintLaunch,
} from './launch-transition.js';
import {
  ARCADE_MODES,
  arcadeZoneWindow,
  arcadeScope,
  arcadeDuration,
  arcadeTarget,
  newArcadeRun,
  resolveArcade,
} from './arcade-rules.js';
import { wheelChoices } from './answer-wheel.js';
import { noteName, notationFor, scrollingNeckGeometry } from './core.js';
import { miniatureNeck, layoutMiniature, noteTagSVG } from './neck-view.js';
import { ActiveClock } from './clock.js';
import { animateArcadeResult, recordSparks } from './result-motion-live.js';
import { responseTimeMap } from './progress.js';
import { firstUse } from './tips.js';
import { esc } from './html.js';

const labels = {
  'zones-natural': 'Zones · Notes naturelles',
  'zones-chromatic': 'Zones · Notes chromatiques',
  'strings-natural': 'Cordes · Notes naturelles',
  'strings-chromatic': 'Cordes · Notes chromatiques',
};
const seconds = n =>
  n === null ? '—' : `${(n / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 })} s`;

export class ArcadeController {
  constructor(host, { now = () => performance.now(), random = Math.random } = {}) {
    this.host = host;
    this.random = random;
    this.clock = new ActiveClock(now);
    this.run = null;
    this.phase = 'menu';
    this.serial = 0;
    this.frame = 0;
    this.paused = false;
    this.effects = [];
  }
  get state() {
    return this.host.getState();
  }
  get profile() {
    return this.state.profile;
  }
  get notation() {
    return notationFor(this.state);
  }
  get duration() {
    return arcadeDuration(this.run?.questions || 0);
  }
  get playing() {
    return !!this.run && this.phase !== 'result' && this.phase !== 'menu';
  }
  get records() {
    return this.host.getData().arcade?.records || {};
  }
  show() {
    this.host.render();
  }
  open() {
    this.leave();
    this.run = null;
    this.phase = 'menu';
    this.show();
  }
  start(mode) {
    if (!ARCADE_MODES.includes(mode)) return;
    const previous = captureLaunchPage(this.host.root);
    this.leave();
    this.launchPrevious = previous;
    this.resultMotionPlayed = false;
    this.lastZoneCount = 0;
    this.zoneIntroRemaining = 0;
    this.targetStage = null;
    this.run = newArcadeRun(mode);
    this.record = false;
    this.details = false;
    this.popup = null;
    this.prepareTarget();
    this.phase = 'ready';
    this.clock.reset();
    this.show();
    this.schedule();
  }
  prepareTarget() {
    const scope = arcadeScope(this.run.mode, this.profile.tuning.length, this.run.stage);
    if (scope.zoneCount > 1 && scope.zoneCount !== this.lastZoneCount) this.zoneIntroRemaining = 4;
    this.lastZoneCount = scope.zoneCount;
    this.targetStage =
      this.zoneIntroRemaining > 0
        ? this.profile.tuning.length - 2 + (scope.zoneCount - 2) * 3 + 1
        : this.run.stage;
    if (this.zoneIntroRemaining > 0) this.zoneIntroRemaining--;
    this.serial++;
    this.target = arcadeTarget(
      this.profile,
      this.run.mode,
      this.targetStage,
      this.run.questions,
      this.target,
      this.random,
    );
  }
  next() {
    if (this.phase !== 'ready') this.prepareTarget();
    this.phase = 'transition';
    this.clock.reset();
    this.show();
    // Rendering, layout and the entrance transition are part of the new question's time.
  }
  schedule() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.tick();
      if (this.playing) this.schedule();
    });
  }
  tick() {
    if (!this.playing || this.paused) return;
    const elapsed = this.clock.elapsed();
    if (this.phase === 'ready') {
      if (elapsed >= LAUNCH_DURATION) this.next();
      else paintLaunch(this.host.root, elapsed);
      return;
    }
    if (this.phase === 'correction') {
      if (elapsed >= 600) {
        if (this.run.finished) this.finish();
        else {
          this.addEffect({ correct: true, target: this.target, neck: 'reveal' });
          this.next();
        }
      }
      return;
    }
    if (elapsed >= this.duration) {
      this.answer(null, this.serial);
      return;
    }
    if (this.phase === 'transition' && elapsed >= 80) this.phase = 'question';
    const fraction = Math.max(0, 1 - elapsed / this.duration);
    const bar = this.host.root.querySelector('[data-arcade-fill]');
    if (bar) bar.style.transform = `scaleX(${fraction})`;
    const meter = this.host.root.querySelector('[data-arcade-timer]');
    if (meter) {
      meter.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
      meter.dataset.urgent = String(fraction < 0.25);
    }
    // Keep response buttons stable; only their availability changes after the transition.
    if (this.phase === 'question')
      for (const b of this.host.root.querySelectorAll('[data-arcade-answer]')) b.disabled = false;
  }
  // Même grammaire que « Nommez ! » (pilot-ui.js) : la pastille répondue laisse un écho qui
  // s'élargit et s'efface, sans bloquer la question suivante. Une erreur reste 500 ms à l'écran.
  addEffect({ correct, target, value = null, neck = correct ? 'correct' : null }) {
    const effect = {
      id: 'arcade-echo-' + (this.effectId = (this.effectId || 0) + 1),
      at: performance.now(),
      delay: correct || neck === 'reveal' ? 0 : 500,
      correct,
      target,
      value,
      neck,
    };
    this.effects = this.effects.filter(e => performance.now() - e.at < e.delay + 560);
    this.effects.push(effect);
    setTimeout(() => {
      this.effects = this.effects.filter(e => e.id !== effect.id);
      globalThis.document
        ?.querySelectorAll(`[data-echo-id="${effect.id}"]`)
        .forEach(e => e.remove());
    }, effect.delay + 560);
  }
  liveEffects() {
    return this.effects.filter(e => performance.now() - e.at < e.delay + 560);
  }
  effectStyle(e) {
    return `animation-delay:${e.delay - (performance.now() - e.at)}ms`;
  }
  wrongEchoStyle(e) {
    const age = performance.now() - e.at;
    return `--echo-age:${-age}ms;--echo-delay:${e.delay - age}ms`;
  }
  neckEchoes(g, r) {
    return this.liveEffects()
      .filter(e => e.neck && g.centers[e.target.fret] !== undefined)
      .map(e => {
        const p = e.target,
          x = g.centers[p.fret],
          y = g.ys[p.string],
          style = this.effectStyle(e);
        return `<g class="answer-echo" data-echo-id="${e.id}"><circle class="echo-dot tone-correct" data-animation-owned cx="${x}" cy="${y}" r="${r * 1.13}" fill="var(--note-correct)" style="${style}"/>${e.neck === 'correct' ? `<text class="feedback-symbol echo-symbol" data-animation-owned style="${style}" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${r * 1.3}" fill="var(--on-note)">✓</text>` : `<g class="echo-label" data-animation-owned style="${style}">${noteTagSVG(p, g, this.notation)}</g>`}</g>`;
      })
      .join('');
  }
  wheelEchoes(n, x, y) {
    return this.liveEffects()
      .filter(e => e.neck !== 'reveal')
      .flatMap(e =>
        [e.target.midi % 12 === n ? '' : null, !e.correct && e.value === n ? 'wrong' : null]
          .filter(c => c !== null)
          .map(
            c =>
              `<span aria-hidden="true" data-animation-owned class="wheel-echo ${c}" data-echo-id="${e.id}" style="left:${x}%;top:${y}%;${c ? this.wrongEchoStyle(e) : this.effectStyle(e)}">${esc(noteName(n, this.notation))}</span>`,
          ),
      )
      .join('');
  }
  answer(value, serial) {
    if (
      !this.playing ||
      this.paused ||
      Number(serial) !== this.serial ||
      !['question', 'transition'].includes(this.phase)
    )
      return;
    const ms = this.clock.elapsed();
    const timeout = ms >= this.duration;
    if (!timeout && (value === null || this.phase !== 'question')) return;
    const correct = !timeout && Number(value) === this.target.midi % 12;
    const outcome = timeout ? 'timeout' : correct ? 'correct' : 'wrong';
    // Lock this question synchronously before updating counters or rendering another one.
    this.phase = 'resolved';
    const bonus = resolveArcade(this.run, this.target, outcome, Math.min(ms, this.duration));
    if (correct) this.host.playNote(this.target.midi);
    this.addEffect({ correct, target: this.target, value: timeout ? null : Number(value) });
    if (bonus.points || bonus.lives) {
      this.popup = { id: this.serial, points: bonus.points, lives: bonus.lives };
      this.host.playBonus(bonus.lives);
    }
    if (correct) this.next();
    else {
      this.feedback = timeout ? 'Temps écoulé' : 'Réponse incorrecte';
      this.phase = 'correction';
      this.clock.reset();
      this.show();
    }
  }
  finish() {
    this.phase = 'result';
    cancelAnimationFrame(this.frame);
    this.run.at = Date.now();
    const data = this.host.getData();
    data.arcade ||= { version: 1, records: {} };
    data.arcade.history = [...(data.arcade.history || []), historyEntry(this.run)].slice(
      -HISTORY_LIMIT,
    );
    data.arcade.bests ||= {};
    const prior = this.records[this.run.mode];
    const previous = data.arcade.bests[this.run.mode] || {
      correct: prior?.correct || 0,
      combos: prior?.combos || 0,
      longest: prior?.longest || 0,
    };
    this.previousBest = { ...previous };
    this.newBests = {};
    for (const key of ['correct', 'combos', 'longest'])
      this.newBests[key] = this.run[key] > previous[key];
    this.streakRecord =
      this.run.longest >
      Math.max(data.arcade.longest || 0, ...Object.values(this.records).map(r => r.longest || 0));
    data.arcade.bests[this.run.mode] = Object.fromEntries(
      ['correct', 'combos', 'longest'].map(key => [key, Math.max(previous[key], this.run[key])]),
    );
    data.arcade.longest = Math.max(data.arcade.longest || 0, this.run.longest);
    const old = this.records[this.run.mode];
    this.record = !old || this.run.score > old.score;
    if (this.record) {
      data.arcade.records[this.run.mode] = structuredClone(this.run);
    }
    this.host.save();
    this.show();
  }
  pause() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this.clock.stop('pause');
    this.host.stopAudio();
    this.show();
    queueMicrotask(() => this.host.root.querySelector('[data-arcade-action="resume"]')?.focus());
  }
  resume() {
    if (!this.playing || !this.paused) return;
    this.paused = false;
    this.clock.resume('pause');
    this.show();
  }
  leave() {
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.scrollFrame);
    this.phase = 'menu';
    this.paused = false;
    this.serial++;
    this.effects = [];
  }
  bind(root) {
    const gestures = new Map();
    root.addEventListener(
      'pointerdown',
      e => {
        const b = e.target.closest('[data-arcade-answer]');
        if (b) gestures.set(e.pointerId, { serial: this.serial, enabled: !b.disabled });
      },
      true,
    );
    root.addEventListener('pointercancel', e => gestures.delete(e.pointerId), true);
    root.addEventListener(
      'click',
      e => {
        if (!e.target.closest('[data-arcade-answer]') || !e.detail) return;
        const g = gestures.get(e.pointerId);
        gestures.delete(e.pointerId);
        if (!g || !g.enabled || g.serial !== this.serial) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    root.addEventListener('click', e => {
      const button = e.target.closest('[data-arcade-action],[data-arcade-answer]');
      if (!button) return;
      e.preventDefault();
      if (button.hasAttribute('data-arcade-answer')) {
        this.answer(Number(button.dataset.arcadeAnswer), button.dataset.question);
        return;
      }
      if (
        dispatchGameControl(button.dataset.arcadeAction, {
          actions: {
            pause: 'pause',
            resume: 'resume',
            mute: 'mute',
            fullscreen: 'fullscreen',
            replay: 'replay',
          },
          paused: this.paused,
          handlers: {
            pause: () => this.pause(),
            resume: () => {
              this.resume();
              focusGameControl(root, 'data-arcade-action', 'pause');
            },
            mute: () => {
              this.host.mute();
              this.show();
              focusGameControl(root, 'data-arcade-action', 'mute');
            },
            fullscreen: () => this.host.fullscreen(),
            replay: () => this.start(this.run.mode),
          },
        })
      )
        return;
      switch (button.dataset.arcadeAction) {
        case 'start':
          this.start(button.dataset.mode);
          break;
        case 'start-suggested':
          // Empty state: same game as the suggested card, without a second « Jouer » for it.
          this.start('zones-natural');
          break;
        case 'menu':
          this.open();
          break;
        case 'home':
          this.leave();
          this.host.home();
          break;
        case 'details':
          this.stopResultMotion?.();
          this.details = !this.details;
          this.show();
          break;
      }
    });
    (root.ownerDocument || root).addEventListener('keydown', e =>
      gameKeyboard(e, {
        root,
        active: this.host.active?.() ?? this.playing,
        paused: this.paused,
        pause: () => this.pause(),
        resume: () => {
          this.resume();
          focusGameControl(root, 'data-arcade-action', 'pause');
        },
      }),
    );
  }
  menu() {
    const first = !Object.keys(this.records).length && !this.host.getData().arcade?.history?.length;
    return `<div class="page-heading"><div><h1>Arcade</h1><p>Un manche, trois vies. Vos notes passent au défi !</p></div></div><details class="panel arcade-rules"><summary>Règles du jeu</summary><p>Nommez la note indiquée avant la fin du délai. Les cordes et les zones s’ajoutent, le délai raccourcit.</p><p>Bonne réponse : 100 points. Série sans erreur : bonus et vies. Erreur ou temps écoulé : une vie en moins, et la série repart à zéro.</p><p>Pour apprendre sans chronomètre, passez d’abord par le Parcours.</p></details>${first ? firstUse({ className: 'is-lead', icon: this.host.icon('invader'), title: 'Première partie ?', text: `Commencez par ${labels['zones-natural']} : deux cordes, cases 0 à 4, sans ♯ ni ♭.`, button: '<button class="button primary" data-arcade-action="start-suggested">Jouer cette partie</button>' }) : ''}<div class="arcade-modes"><div class="arcade-mode-grid">${ARCADE_MODES.map(mode => `<section class="panel${first && mode === 'zones-natural' ? ' is-suggested' : ''}">${first && mode === 'zones-natural' ? '<p class="first-use-badge">Conseillé pour commencer</p>' : ''}<h2>${labels[mode]}</h2><p class="arcade-mode-text">${mode.startsWith('zones') ? 'Deux cordes, cases 0 à 4, puis toutes les cordes et les six zones cumulées.' : 'Une corde grave jusqu’à la case 12, puis les autres cordes et enfin les 24 cases.'}${mode.endsWith('chromatic') ? ' Avec dièses et bémols.' : ''}</p><div class="arcade-mode-foot"><p>Record : <strong>${this.records[mode]?.score?.toLocaleString('fr-FR') || '—'}</strong></p><button class="button primary" data-arcade-action="start" data-mode="${mode}">Jouer</button></div></section>`).join('')}</div></div>`;
  }
  render() {
    if (this.phase === 'result') return this.result();
    if (this.phase === 'ready')
      return launchMarkup({
        mode: 'arcade',
        previous: this.launchPrevious,
        next: this.game(),
        controls: `<button class="icon-button on-dark" data-arcade-action="menu" aria-label="Retour aux Arcades">${this.host.icon('back')}</button><span></span><button class="icon-button on-dark" data-arcade-action="${this.paused ? 'resume' : 'pause'}" aria-label="${this.paused ? 'Reprendre' : 'Pause'}">${this.host.icon('pause')}</button><button class="icon-button on-dark" data-arcade-action="mute" aria-label="${this.state.sound ? 'Couper' : 'Activer'} le son">${this.host.icon(this.state.sound ? 'sound' : 'mute')}</button>`,
        pause: this.paused
          ? '<div class="pilot-pause-layer"><section class="pause-card"><h2>Pause</h2><button class="button primary" data-arcade-action="resume">Reprendre</button><button class="button secondary" data-arcade-action="menu">Retour aux Arcades</button></section></div>'
          : '',
      });
    return this.game();
  }
  game() {
    const r = this.run,
      scope = arcadeScope(r.mode, this.profile.tuning.length, this.targetStage ?? r.stage);
    const correcting = this.phase === 'correction';
    const rings = [[0, 2, 4, 5, 7, 9, 11], ...(scope.chromatic ? [[1, 3, 6, 8, 10]] : [])];
    const controls = `<button class="icon-button" data-arcade-action="mute" aria-label="${this.state.sound ? 'Couper' : 'Activer'} le son" aria-pressed="${!this.state.sound}">${this.host.icon(this.state.sound ? 'sound' : 'mute')}</button><button class="icon-button" data-arcade-action="fullscreen" aria-label="Plein écran">${this.host.icon('fullscreen')}</button><button class="icon-button" data-arcade-action="pause" aria-label="Pause">${this.host.icon('pause')}</button>`;
    // A single complete neck stays mounted; only its viewport scrolls between questions.
    // Paysage court : le manche occupe toute la hauteur sous l'en-tête, et ses cases
    // s'élargissent d'autant tant qu'une zone de 5 cases tient dans la colonne.
    const vw = globalThis.innerWidth || 390,
      vh = globalThis.innerHeight || 844,
      shortLandscape = vw > vh && vh <= 550;
    const height = shortLandscape
      ? Math.min(220, Math.max(70, vh - 170))
      : Math.min(180, Math.max(85, vh * 0.19));
    const neckColumn =
      vw - 32 - Math.min(260, Math.max(scope.chromatic ? 218 : 170, vh - 108)) - 16;
    const scale = shortLandscape
      ? Math.max(1200, Math.min((1200 * height) / 120, (neckColumn * 0.9 - 40) / 0.2063))
      : 0;
    const minFretWidth = 40;
    const neck = miniatureNeck(this.profile, {
      height,
      scale,
      minFretWidth,
      realistic: true,
      id: 'arcade-neck',
      points: [
        {
          ...this.target,
          color: correcting ? 'var(--note-correct)' : 'var(--brand)',
          key: 'arcade-point-' + this.serial,
          className: 'pilot-marker',
        },
      ],
      overlay: (g, r) => this.neckEchoes(g, r),
      startFret: 0,
      lastFret: 24,
      scrollable: true,
      scrollFrame: false,
      label: 'Note à nommer',
      showNames: correcting,
      notation: this.notation,
    });
    return `<main id="main-content" tabindex="-1" class="arcade-game">${gameHud({ icon: this.host.icon, attribute: 'data-arcade-action', back: 'Retour aux Arcades', title: labels[r.mode], muted: !this.state.sound, paused: this.paused, actions: { back: 'menu', replay: 'replay', fullscreen: 'fullscreen', pause: 'pause', resume: 'resume', mute: 'mute' }, status: `<div class="arcade-hud"><div><strong>${r.correct}</strong><span> bonnes réponses</span></div><div><strong>${r.score.toLocaleString('fr-FR')}</strong> points</div><div aria-label="${r.lives} vies">${r.lives <= 5 ? '♥'.repeat(r.lives) : `♥ × ${r.lives}`}</div><div>Série <strong>${r.streak}</strong></div></div>`, timer: true })}<p class="arcade-scope">Palier ${r.stage + 1} · ${scope.zoneCount ? `Zones I${scope.zoneCount > 1 ? ' à ' + ['I', 'II', 'III', 'IV', 'V', 'VI'][scope.zoneCount - 1] : ''}` : `Cases 0–${scope.end}`} · ${scope.strings.length} corde${scope.strings.length > 1 ? 's' : ''}${scope.focusZone ? ` · Zone ${['I', 'II', 'III', 'IV', 'V', 'VI'][scope.zoneCount - 1]} : ${scope.zonePhase === 'discover' ? 'découverte' : 'passerelles par groupes de trois'}` : ''}</p><div class="arcade-playfield ${this.paused ? 'is-paused' : ''}" ${this.paused ? 'inert' : ''}><div class="arcade-neck-frame"><div class="arcade-neck" data-view-key="arcade-neck" data-layout-owned>${neck}</div><span class="arcade-neck-fade" aria-hidden="true"></span></div><p class="arcade-feedback" role="status">${correcting ? `${this.feedback} · ${esc(noteName(this.target.midi, this.notation))}` : 'Quelle est cette note ?'}</p><div class="arcade-response"><div class="answer-wheel ${scope.chromatic ? 'dual-wheel' : ''}" role="group" aria-label="Choisir le nom de la note"><div class="wheel-orbit" aria-hidden="true"></div>${scope.chromatic ? '<div class="wheel-orbit outer" aria-hidden="true"></div>' : ''}${wheelChoices(
      rings,
      { dual: scope.chromatic },
    )
      .map(
        ({ n, x, y }) =>
          `<button data-arcade-answer="${n}" data-note="${n}" data-question="${this.serial}" style="left:${x}%;top:${y}%" ${correcting || this.paused || ['ready', 'transition'].includes(this.phase) ? 'disabled' : ''}>${esc(noteName(n, this.notation))}</button>${this.wheelEchoes(n, x, y)}`,
      )
      .join(
        '',
      )}</div></div></div>${this.popup && !this.paused ? `<div data-view-key="bonus-${this.popup.id}" class="arcade-bonus" role="status">${this.popup.points ? `<strong>+${this.popup.points.toLocaleString('fr-FR')}</strong>` : ''}${this.popup.lives ? `<span>+${this.popup.lives} UP</span>` : '<span>COMBO !</span>'}</div>` : ''}${this.paused ? `<div class="arcade-pause" role="dialog" aria-modal="true" aria-label="Partie en pause"><div class="panel"><h1>Pause</h1><button class="button primary" data-arcade-action="resume">${this.host.icon('play')} Continuer</button><button class="button secondary" data-arcade-action="replay">${this.host.icon('replay')} Rejouer</button><button class="button quiet-button" data-arcade-action="menu">Retour aux Arcades</button></div></div>` : ''}</main>`;
  }
  layout() {
    if (this.phase === 'ready') paintLaunch(this.host.root, this.clock.elapsed());
    if (this.phase === 'result') {
      if (!this.resultMotionPlayed) {
        this.resultMotionPlayed = true;
        this.stopResultMotion = animateArcadeResult(this.host.root, this.run.score);
      }
      return;
    }
    const viewport = this.host.root.querySelector('.arcade-neck');
    if (!viewport || !this.target || !this.run) return;
    const svg = viewport.querySelector('svg');
    layoutMiniature(svg, this.profile);
    const point = svg.querySelector('.neck-point');
    if (!point) return;
    const edges = () => {
      viewport.parentElement.dataset.atStart = String(viewport.scrollLeft <= 1);
      viewport.parentElement.dataset.atEnd = String(
        viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 1,
      );
    };
    edges();
    const lessonScope = arcadeScope(
        this.run.mode,
        this.profile.tuning.length,
        this.targetStage ?? this.run.stage,
      ),
      focus = lessonScope.focusZone,
      forcedZone = focus
        ? lessonScope.zonePhase === 'bridge' && this.target.fret < focus[0]
          ? [focus[0] - 4, focus[0]]
          : focus
        : null;
    const zone =
        forcedZone ||
        arcadeZoneWindow(
          this.target.fret,
          this.neckViewport === viewport ? this.neckZone?.split(':').map(Number) : null,
        ),
      zoneKey = zone.join(':'),
      frame = viewport.getBoundingClientRect();
    if (
      this.neckViewport === viewport &&
      this.neckZone === zoneKey &&
      this.neckWidth === frame.width
    )
      return;
    this.neckZone = zoneKey;
    this.neckWidth = frame.width;
    const { frets } = this.neckGeometryFor(svg);
    const left = Math.max(
      0,
      Math.min(
        viewport.scrollWidth - viewport.clientWidth,
        ((zone[0] === 0 ? 0 : frets[zone[0] - 1]) + frets[zone[1]]) / 2 - frame.width / 2,
      ),
    );
    const animate =
      this.neckViewport === viewport &&
      this.neckSerial !== this.serial &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.neckViewport = viewport;
    this.neckSerial = this.serial;
    if (Math.abs(viewport.scrollLeft - left) < 1) return;
    if (this.neckAnimation) {
      this.neckAnimation.cancel();
      this.neckAnimation = null;
    }
    if (animate) {
      const from = viewport.scrollLeft,
        started = performance.now();
      const move = () => {
        const t = Math.min(1, (performance.now() - started) / 80),
          e = t * t * (3 - 2 * t);
        viewport.scrollLeft = from + (left - from) * e;
        edges();
        if (t < 1) this.scrollFrame = requestAnimationFrame(move);
      };
      cancelAnimationFrame(this.scrollFrame);
      this.scrollFrame = requestAnimationFrame(move);
    } else {
      viewport.scrollLeft = left;
      edges();
    }
  }
  neckGeometryFor(svg) {
    return scrollingNeckGeometry(this.profile.tuning.length, 24, {
      height: Number(svg.dataset.neckHeight),
      realistic: true,
      physicalScale: Number(svg.dataset.neckPhysical) || 1200,
    });
  }
  result() {
    const r = this.run,
      streakRecord = this.newBests?.longest ?? this.streakRecord;
    const detail = `<section id="arcade-statistics" class="panel"><h2>Statistiques avancées</h2><p>Record de série précédent : <strong>${this.previousBest?.longest || 0}</strong> · Record actuel : <strong>${Math.max(this.previousBest?.longest || 0, r.longest)}</strong></p><dl class="arcade-stats"><div><dt>Précision</dt><dd>${r.correct} / ${r.questions} (${r.questions ? Math.round((r.correct / r.questions) * 100) : 0} %)</dd></div><div><dt>Erreurs</dt><dd>${r.errors}</dd></div>${r.timeouts ? `<div><dt>Délais dépassés</dt><dd>${r.timeouts}</dd></div>` : ''}<div><dt>Temps minimum</dt><dd>${seconds(r.timeMin)}</dd></div><div><dt>Temps maximum</dt><dd>${seconds(r.timeMax)}</dd></div><div><dt>Temps moyen</dt><dd>${seconds(r.correct ? r.timeSum / r.correct : null)}</dd></div><div><dt>Points des réponses</dt><dd>${r.correct * 100}</dd></div><div><dt>Bonus de combo</dt><dd>${r.bonusPoints}</dd></div><div><dt>Vies gagnées</dt><dd>${r.earnedLives}</dd></div><div><dt>Palier atteint</dt><dd>${r.stage + 1}</dd></div></dl>${responseTimeMap(this.profile, r.positions, this.notation, { meanMs: r.correct ? r.timeSum / r.correct : null })}</section>`;
    return resultFrame({
      classes: `arcade-results ${this.details ? 'has-details' : ''}`,
      header: ``,
      summary: `<span class="result-shimmer" aria-hidden="true"></span><div class="result-status"><span class="result-status-pill is-passed">Partie terminée</span><h2>${labels[r.mode]}</h2></div><h1 aria-label="${r.score.toLocaleString('fr-FR')} points"><span data-result-score data-animation-owned aria-hidden="true">${r.score.toLocaleString('fr-FR')}</span> <small aria-hidden="true">points</small></h1><dl class="arcade-stats">${['correct', 'combos'].map((key, i) => `<div class="${this.newBests?.[key] ? 'result-record' : ''}"><dt>${['Bonnes réponses', 'Combos'][i]}</dt><dd>${r[key]}</dd>${this.newBests?.[key] ? '<span class="record-badge">Record !</span>' : ''}</div>`).join('')}<div class="arcade-streak-row ${streakRecord ? 'result-record' : ''}"><dt>Meilleure série de la partie</dt><dd>${r.longest}</dd>${streakRecord ? '<span class="record-badge">Record !</span>' : ''}</div></dl>${!streakRecord && this.previousBest?.longest > r.longest ? `<p class="previous-record">Record de série dans cette Arcade : <strong>${this.previousBest.longest}</strong> notes</p>` : ''}`,
      actions: `${this.host.storageError() ? '<p role="alert">Sauvegarde indisponible : ce record n’a pas pu être enregistré.</p>' : ''}<div class="button-row"><button class="button primary" data-arcade-action="replay">Rejouer</button><button class="button secondary" data-arcade-action="details" aria-expanded="${!!this.details}" aria-controls="arcade-statistics">${this.details ? 'Masquer' : 'Voir'} les stats</button><button class="button quiet-button" data-arcade-action="menu">Retour aux Arcades</button></div>`,
      details: `${this.details ? detail : ''}`,
      summaryClasses: 'panel arcade-result-card result-summary-panel',
    });
  }
}
