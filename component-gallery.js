/** Internal reference: real components with isolated, in-memory fixtures. No storage writes. */
import { icon } from './ui-icons.js';
import {
  actionButton,
  dispatchGameControl,
  bindInputModality,
  switchControl,
  setSwitch,
} from './ui-actions.js';
import { gameHud } from './game-hud.js';
import { ArcadeController } from './arcade-ui.js';
import { PilotController } from './pilot-ui.js';
import { makeProfile } from './core.js';
import { initialPilotStore, questionsFor } from './pilot.js';
import { miniatureNeck, layoutMiniature } from './neck-view.js';
import { launchMarkup, paintLaunch, LAUNCH_DURATION } from './launch-transition.js';
import { renderView } from './dom-view.js';
const params = new URLSearchParams(location.search),
  root = document.querySelector('#gallery'),
  theme = params.get('theme') || 'light',
  stateName = params.get('state') || 'normal',
  mode = params.get('mode') || 'arcade',
  specimen = params.get('specimen');
document.documentElement.dataset.theme = theme;
bindInputModality(document);
if (!specimen) {
  root.className = 'gallery-page';
  root.innerHTML = `<h1 class="gallery-heading">Référence des composants DFT</h1><p>Composants de l’application, données fictives en mémoire. Aucune progression ni préférence enregistrée.</p><form class="gallery-toolbar"><label>Composant<select name="specimen"><option value="hud">HUD et commandes</option><option value="result">Résultat</option><option value="neck">Manche</option><option value="actions">Actions et formulaire</option><option value="launch">Transition</option><option value="states">États des boutons</option></select></label><label>Mode<select name="mode"><option value="arcade">Arcade</option><option value="course">Parcours</option></select></label><label>Thème<select name="theme"><option value="light">Atelier</option><option value="dark">Studio nuit</option><option value="accessible">Inclusif</option><option value="paper">Papier</option></select></label><label>État<select name="state"><option value="normal">Normal</option><option value="record">Record</option><option value="paused">Pause</option><option value="muted">Son coupé</option><option value="long">Titre long</option><option value="empty">Sans données</option></select></label><label>Largeur<select name="width"><option value="100%">Disponible</option><option value="390px">Mobile portrait</option><option value="844px">Mobile paysage</option><option value="1100px">Bureau</option></select></label></form><p>Les commandes du HUD sont interactives. Pour la transition, « Rejouer » relance la vraie animation. Le mouvement réduit suit l’appareil.</p><iframe class="gallery-frame" title="Composant réel dans son propre viewport"></iframe>`;
  const form = root.querySelector('form'),
    frame = root.querySelector('iframe');
  const update = () => {
    const data = new FormData(form);
    frame.style.maxWidth = data.get('width');
    frame.style.height = data.get('width') === '844px' ? '390px' : '850px';
    frame.src =
      './component-gallery.html?' + new URLSearchParams([...data].filter(([k]) => k !== 'width'));
  };
  form.addEventListener('change', update);
  update();
} else {
  root.className = 'gallery-specimen';
  const profile = makeProfile('guitar6'),
    state = {
      profile,
      notation: 'international',
      accidentals: 'mixed',
      sound: stateName !== 'muted',
    };
  if (specimen === 'hud') {
    const values = { paused: stateName === 'paused', muted: !state.sound, count: 0 };
    const actions = {
      back: 'back',
      replay: 'restart',
      pause: 'pause',
      resume: 'resume',
      mute: 'mute',
      fullscreen: 'fullscreen',
    };
    const render = () => {
      root.innerHTML =
        gameHud({
          icon,
          attribute: 'data-demo',
          title:
            stateName === 'long'
              ? 'Retrouver les notes sur toutes les cordes du manche'
              : mode === 'arcade'
                ? 'Cordes · Notes naturelles'
                : 'E et les notes apprises',
          subtitle: mode === 'course' ? 'Question 4 / 21' : '',
          ...values,
          actions,
          status:
            mode === 'arcade'
              ? '<div class="arcade-hud"><span>12 bonnes réponses</span><span>1 250 points</span><span>♥ ♥ ♥</span></div>'
              : '',
          timer: mode === 'arcade',
        }) +
        `<p role="status">${values.paused ? 'Pause' : 'En jeu'} · ${values.muted ? 'Son coupé' : 'Son actif'} · Relances : ${values.count}</p>`;
    };
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-demo]');
      if (!b) return;
      dispatchGameControl(b.dataset.demo, {
        actions,
        paused: values.paused,
        handlers: {
          pause: () => (values.paused = true),
          resume: () => (values.paused = false),
          mute: () => (values.muted = !values.muted),
          replay: () => values.count++,
          back: () => {},
          fullscreen: () =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : document.documentElement.requestFullscreen?.(),
        },
      });
      render();
    });
    render();
  } else if (specimen === 'result') {
    let controller;
    const host = {
      root,
      icon,
      getState: () => state,
      getData: () => ({}),
      storageError: () => false,
      render: () => {
        renderView(root, controller.result(), 'gallery-result');
        controller.layout();
      },
      showPilot: () => {
        root.innerHTML = controller.render();
        controller.layout();
      },
      home: () => host.render(),
      stopAudio() {},
      playNote() {},
      playBonus() {},
      unlockAudio() {},
      setSound: value => (state.sound = value),
      toggleFullscreen: () => {},
      save() {},
      storage: {
        savePilot: () => ({ ok: true }),
        readPilot: () => ({ ok: true, value: initialPilotStore() }),
      },
    };
    if (mode === 'arcade') {
      controller = new ArcadeController(host);
      controller.run = {
        mode: 'strings-natural',
        score: stateName === 'empty' ? 0 : 2450,
        correct: 21,
        questions: 24,
        errors: 2,
        timeouts: 1,
        longest: 14,
        combos: 3,
        lives: 0,
        stage: 2,
        positions: {},
        timeSum: 16800,
        timeMin: 500,
        timeMax: 1200,
        bonusPoints: 350,
        earnedLives: 0,
      };
      if (stateName === 'empty')
        Object.assign(controller.run, {
          correct: 0,
          questions: 0,
          errors: 0,
          timeouts: 0,
          longest: 0,
          combos: 0,
          timeSum: 0,
          timeMin: null,
          timeMax: null,
        });
      controller.newBests = Object.fromEntries(
        ['correct', 'combos', 'longest'].map(k => [k, stateName === 'record']),
      );
      controller.previousBest = { longest: 20 };
      controller.phase = 'result';
      controller.bind(root);
    } else {
      controller = new PilotController(host);
      const module =
          controller.catalog.activities.find(m => m.id === 'mix-4') ||
          controller.catalog.activities[0],
        queue = questionsFor(module, { random: () => 0.4 });
      controller.session = {
        id: 'gallery',
        activity: module.id,
        stage: 'result',
        queue,
        events:
          stateName === 'empty'
            ? []
            : queue.map((q, i) => ({
                ...q,
                correct: i !== 1,
                ms: 800,
                aids: [],
                at: i + 1,
                firstAnswer: q.mode === 'name' ? q.target.midi % 12 : q.target,
              })),
        index: queue.length,
        completed: true,
      };
      if (stateName === 'record')
        controller.data.attempts.push({
          id: 'earlier',
          activity: module.id,
          finished: true,
          metrics: { total: 21, correct: 14, accuracy: 2 / 3, meanMs: 1000 },
          events: [],
        });
      controller.bind(root);
    }
    host.render();
  } else if (specimen === 'states') {
    // Reference board of the validated button states (docs/DESIGN-SYSTEM.md). Every cell is a
    // real button; data-demo-state freezes hover, press and focus with the product's own rules.
    const states = [
        ['default', 'Défaut', ''],
        ['hover', 'Survol', 'souris seulement'],
        ['active', 'Appui', 'enfoncement, le plus vu au doigt'],
        ['focus', 'Focus', 'clavier'],
        ['disabled', 'Désactivé', 'gris, ON comme OFF'],
      ],
      round = (s, pressed, extra = '') =>
        `<button type="button" tabindex="-1" class="icon-button ${extra}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}${s === 'disabled' ? ' disabled' : ` data-demo-state="${s}"`} aria-label="${pressed ? 'Activer' : 'Couper'} le son">${icon(pressed ? 'mute' : 'sound')}</button>`,
      pill = (s, variant, text) =>
        `<button type="button" tabindex="-1" class="button ${variant} compact"${s === 'disabled' ? ' disabled' : ` data-demo-state="${s}"`}>${text}</button>`,
      toggle = (s, checked) =>
        `<button type="button" tabindex="-1" class="switch" role="switch" aria-checked="${checked}" aria-label="Son de toute l’application"${s === 'disabled' ? ' disabled' : ` data-demo-state="${s}"`}><span class="switch-thumb"></span></button>`,
      seg = s =>
        `<div class="seg" role="radiogroup" aria-label="Noms des notes"${s === 'active' ? ' data-demo-state="active"' : ''}><span class="seg-thumb" aria-hidden="true"></span><button type="button" tabindex="-1" role="radio" aria-checked="true" data-label="C D E"${s === 'disabled' ? ' disabled' : s === 'focus' ? ' data-demo-state="focus"' : ''}>C D E</button><button type="button" tabindex="-1" role="radio" aria-checked="false" data-label="Do Ré Mi"${s === 'disabled' ? ' disabled' : s === 'hover' ? ' data-demo-state="hover"' : ''}>Do Ré Mi</button></div>`,
      columns = [
        ['OFF', s => round(s, false)],
        ['ON', s => round(s, true)],
        ['Bandeau sombre', s => `<span class="demo-dark">${round(s, undefined, 'on-dark')}</span>`],
        ['Principal', s => pill(s, 'primary', 'Continuer')],
        ['Secondaire', s => pill(s, 'secondary', 'Écouter')],
        ['Discret', s => pill(s, 'quiet-button', 'Refaire')],
        ['Interrupteur OFF', s => toggle(s, false)],
        ['Interrupteur ON', s => toggle(s, true)],
        ['Choix en pastilles', seg],
      ];
    root.innerHTML = `<section class="panel gallery-example button-states"><h1>États des boutons</h1><p>Bouton rond au repos : fond blanc et filet discret, comme l’interrupteur coupé. Survol : un fin trait à la couleur du bouton, uniquement à la souris. Appui : le bouton s’enfonce (92 % pour un rond, 97 % pour une pilule) et une ombre intérieure apparaît ; le fond ne change pas. Secondaire : ardoise. ON : bouton pressé (par exemple son coupé), en orange comme l’interrupteur activé. Désactivé : un seul gris, l’icône porte l’état. Interrupteur : préférence durable des Réglages (ON = réglage actif) ; à l’appui, la piste s’enfonce à 97 % et la pastille gonfle ; la position de la pastille porte l’état, même désactivé. Choix en pastilles (contrôle segmenté) : deux à quatre options courtes et exclusives ; une pastille blanche glisse sous l’option choisie, en gras ; à l’appui, elle gonfle et suit le doigt.</p><div class="state-board" role="table" aria-label="États des boutons"><div role="row"><span role="columnheader">État</span>${columns.map(([t]) => `<span role="columnheader">${t}</span>`).join('')}</div>${states.map(([s, label, note]) => `<div role="row"><span role="rowheader">${label}${note ? `<small>${note}</small>` : ''}</span>${columns.map(([, cell]) => `<span role="cell">${cell(s)}</span>`).join('')}</div>`).join('')}</div><h2>À essayer</h2><div class="button-row">${round('live', false).replace(' data-demo-state="live"', '')}${round('live', true).replace(' data-demo-state="live"', '')}${['primary', 'secondary', 'quiet-button'].map((v, i) => actionButton({ action: 'example', variant: v, body: ['Continuer', 'Écouter', 'Refaire'][i] })).join('')}</div><div class="setting-row"><label for="demo-switch">Son de toute l’application<small>Touchez ou faites glisser la pastille.</small></label>${switchControl({ id: 'demo-switch', action: 'demo-switch', checked: true })}</div></section>`;
    root
      .querySelectorAll('.button-row [tabindex="-1"]')
      .forEach(b => b.removeAttribute('tabindex'));
    const demo = root.querySelector('#demo-switch');
    demo.addEventListener('click', () =>
      setSwitch(demo, demo.getAttribute('aria-checked') !== 'true'),
    );
  } else if (specimen === 'neck') {
    root.innerHTML = miniatureNeck(profile, {
      id: 'gallery-neck',
      startFret: 4,
      lastFret: 8,
      lesson: true,
      activeString: 0,
      points: stateName === 'empty' ? [] : [{ string: 0, fret: 5, midi: 45 }],
      showNames: true,
      label: 'Manche partagé, cases 4 à 8',
    });
    layoutMiniature(root.querySelector('svg'), profile);
  } else if (specimen === 'launch') {
    root.innerHTML = launchMarkup({
      mode,
      previous: '<section class="gallery-example"><h1>Page précédente</h1></section>',
      next: '<section class="gallery-example"><h1>Première question</h1></section>',
      controls: actionButton({ action: 'play', label: 'Rejouer la transition', body: 'Rejouer' }),
    });
    let frame;
    const play = () => {
      cancelAnimationFrame(frame);
      const begin = performance.now();
      const draw = () => {
        const ms = performance.now() - begin;
        paintLaunch(root, ms);
        if (ms < LAUNCH_DURATION) frame = requestAnimationFrame(draw);
      };
      draw();
    };
    root.addEventListener('click', play);
    play();
  } else {
    root.innerHTML = `<section class="panel gallery-example"><h1>Actions et formulaire</h1><div class="button-row">${['primary', 'secondary', 'quiet-button'].map((variant, i) => actionButton({ action: 'example', variant, body: ['Continuer', 'Écouter', 'Retour'][i] })).join('')}${actionButton({ action: 'disabled', body: 'Indisponible', disabled: true })}</div><div class="settings-item"><label for="demo-instrument">Instrument</label><select id="demo-instrument"><option>Guitare · 6 cordes</option></select><label for="demo-tuning">Accordage</label><select id="demo-tuning"><option>Standard · E A D G B E</option></select><p>${actionButton({ action: 'reset-demo', body: 'Réinitialiser cet accordage', variant: 'secondary' })}</p></div></section>`;
  }
}
