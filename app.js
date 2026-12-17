import { RATING_HELP } from './rating.js';
import { ExplorerController } from './explorer.js';
import {
  gameKeyboard,
  bindInputModality,
  switchControl,
  setSwitch,
  segmentedControl,
} from './ui-actions.js';
import { icon } from './ui-icons.js';
import { accidentalsArticle } from './spelling-guide.js';
import { bindDetailsMotion } from './details-motion.js';
import { resetInstrumentProgress, showResetInstrumentDialog } from './reset-progress.js';
import { ArcadeController } from './arcade-ui.js';
import { NavigationController } from './services/navigation-service.js';
import { navigationTrail, branchLabel, routeLabel } from './beta-home.js';
import { bindParentSwipe, parentNavigation } from './navigation-rules.js';
import { renderChangelog, bindChangelog } from './changelog.js';
import { layoutMiniature, bindNeckKeyboard } from './neck-view.js';
import { bindProgress } from './progress.js';
import { CourseController } from './course-ui.js';
import { installGuide } from './beginner-guide.js';
import { UpdateController } from './services/update-service.js';
import { GuidanceQueue, markSeen, forget } from './guidance.js';
import { ProductTour, TOUR_ID, TOUR_VERSION } from './product-tour.js';
import { TipLayer, TIPS } from './tips.js';
// debug:start (retiré par tools/package.mjs --production)
import { debugAvailable } from './debug-mode.js';
// debug:end
import { bugReportPanel, BugReportController, bugConfiguration } from './bug-report.js';
import { AchievementsController } from './achievements-ui.js';
import { themeChoices, themeName } from './themes.js';
import { renderView } from './dom-view.js';
import { noteName, pitchLabel, notationFor, INSTRUMENTS } from './core.js';
import { appStore } from './services/app-store.js';
import { storageService } from './services/storage-service.js';
import { audioService } from './services/audio-service.js';
import { platformService } from './services/platform-service.js';
import { APP_NAME, RELEASE, CHANNEL, BUILD_ID, DISPLAY_VERSION, releaseLabel } from './release.js';
import { PilotController } from './pilot-ui.js';
import { OnboardingController } from './onboarding.js';
import { esc } from './html.js';
const ROOT = document.querySelector('#app');
bindChangelog(ROOT);
if (CHANNEL === 'sandbox') document.title = 'DFT · Bac à sable · ' + DISPLAY_VERSION;
appStore.initialize();
audioService.configure({ getState: appStore.getState });
const { unlockAudio, stopAudio, playNote, playSequence, playArrangement } = audioService;
let persistence = 'pending';
let screen = 'home',
  installPrompt = null,
  updates = null,
  navigation = null,
  resizeLayoutFrame = 0;

function toast(message) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.role = 'status';
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 5000);
}
function setScreen(value) {
  if (screen === 'arcade') arcade.leave();
  if (screen === 'pilot') pilot.leave();
  if (screen === 'achievements') achievements.stop();
  screen = value;
  render();
  document.querySelector('#main-content')?.focus({ preventScroll: true });
}
function fullscreenContent(active = !!document.fullscreenElement) {
  return `${icon(active ? 'fullscreen-exit' : 'fullscreen')}<span>${active ? 'Quitter le plein écran' : 'Plein écran'}</span>`;
}
function syncFullscreen(active) {
  for (const b of document.querySelectorAll(
    '[data-action="fullscreen"],[data-pilot-action="fullscreen"],[data-arcade-action="fullscreen"]',
  )) {
    // Réglages : interrupteur (la pastille glisse) ; en jeu : bouton rond.
    if (b.classList.contains('switch')) {
      setSwitch(b, active);
      continue;
    }
    b.innerHTML = b.dataset.action
      ? fullscreenContent(active)
      : icon(active ? 'fullscreen-exit' : 'fullscreen');
    b.setAttribute('aria-label', active ? 'Quitter le plein écran' : 'Passer en plein écran');
    b.setAttribute('title', active ? 'Quitter le plein écran' : 'Passer en plein écran');
    b.setAttribute('aria-pressed', String(active));
  }
}
/** Article explaining French vs international octave numbers. Empty: sentence without link. */
const OCTAVE_ARTICLE_URL = '';
function octaveNotationNote() {
  const link = OCTAVE_ARTICLE_URL
    ? ` <a href="${esc(OCTAVE_ARTICLE_URL)}" target="_blank" rel="noopener">Pourquoi ? →</a>`
    : '';
  return `<p data-octave-note>${pitchLabel(40, 'latin')} en Do · Ré · Mi = ${pitchLabel(40, 'international')} en C · D · E : même son, autre chiffre. Changer de notation ne change ni les sons, ni les cases, ni vos progrès.${link}</p>`;
}
// debug:start (retiré par tools/package.mjs --production)
const PERSISTENCE_LABELS = {
  pending: 'en cours de vérification',
  granted: 'oui',
  denied: 'non',
  unsupported: 'non pris en charge par ce navigateur',
};
function debugPanel() {
  if (!debugAvailable(RELEASE)) return '';
  const installed =
    globalThis.matchMedia?.('(display-mode: standalone)').matches ||
    globalThis.navigator?.standalone === true;
  return settingsGroup(
    'Mode débug',
    switchRow({
      id: 'setting-debug',
      action: 'debug',
      checked: !!pilot.debugActive,
      label: 'Simuler un parcours à 100 %',
      hint: 'Réservé à la v0. Vos vrais résultats restent conservés.',
    }),
    `<p class="slist-note" data-storage-persistence="${persistence}">Stockage persistant : ${PERSISTENCE_LABELS[persistence]} · ${installed ? 'application installée' : 'navigateur'}</p>`,
  );
}
// debug:end
async function toggleFullscreen() {
  try {
    if (!(await platformService.toggleFullscreen()))
      toast(
        'Ce navigateur ne propose pas le plein écran. Vous pouvez installer la PWA sur votre écran d’accueil.',
      );
  } catch {
    toast('Le plein écran n’est pas disponible dans ce navigateur.');
  }
}
function logo() {
  return `<a class="brand" href="#" data-action="home"><img src="./icons/icon.svg" alt=""><span>${esc(APP_NAME)}</span></a>`;
}
function shell(body) {
  const state = appStore.getState(),
    storageAvailable = storageService.status.settings;
  const instrument = state.profile
    ? `${esc(state.profile.label)}<small>${state.profile.tuning.map(n => esc(noteName(n, notationFor(state)))).join(' · ')}</small>`
    : '';
  return `<div class="shell"><aside class="sidebar">${logo()}<p class="nav-label">VOTRE ESPACE</p><nav>${[
    ['home', 'Parcours', 'route'],
    ['arcade', 'Arcade', 'invader'],
    ['explorer', 'Explorer', 'compass'],
    ['stats', 'Progrès', 'chart'],
    ['achievements', 'Succès', 'cards'],
    ['settings', 'Réglages', 'settings'],
  ]
    .map(
      ([page, label, i]) =>
        `<button data-action="${page}" data-guide="nav-${page}" class="nav-item ${screen === page || (page === 'settings' && ['changelog', 'accidentals-help'].includes(screen)) ? 'active' : ''}" aria-current="${screen === page || (page === 'settings' && ['changelog', 'accidentals-help'].includes(screen)) ? 'page' : 'false'}">${icon(i)}<span>${label}</span></button>`,
    )
    .join(
      '',
    )}</nav><div class="sidebar-bottom"><div class="instrument-badge" role="button" tabindex="0" data-action="edit-profile" aria-label="Changer d’instrument ou d’accordage"><span class="status-dot"></span><div>${instrument}</div></div><p>Un peu chaque jour.<br>Un manche qui devient familier.</p></div></aside><div class="main-shell">${(h => (h ? `<header class="topbar">${h}</header>` : ''))(navigationHeader())}<main class="content ${screen === 'settings' ? 'settings-content' : ''}" id="main-content" tabindex="-1">${pilot.debugActive ? '<p class="notice debug-notice" role="status"><strong>Simulation débug</strong> · vos vrais résultats sont conservés.</p>' : ''}${!storageAvailable ? '<p class="notice" role="alert">La sauvegarde locale est indisponible. Exportez vos progrès avant de fermer.</p>' : ''}${body}</main></div><nav class="mobile-nav">${[
    ['home', 'Parcours', 'route'],
    ['arcade', 'Arcade', 'invader'],
    ['explorer', 'Explorer', 'compass'],
    ['stats', 'Progrès', 'chart'],
    ['achievements', 'Succès', 'cards'],
    ['settings', 'Réglages', 'settings'],
  ]
    .map(
      ([page, label, i]) =>
        `<button data-action="${page}" data-guide="nav-${page}" class="${screen === page || (page === 'settings' && ['changelog', 'accidentals-help'].includes(screen)) ? 'active' : ''}" aria-current="${screen === page || (page === 'settings' && ['changelog', 'accidentals-help'].includes(screen)) ? 'page' : 'false'}">${icon(i)}${label}</button>`,
    )
    .join('')}</nav></div>`;
}
function navigationHeader() {
  const version =
    CHANNEL === 'sandbox'
      ? `<strong class="sandbox-label">Lab ${esc(DISPLAY_VERSION)}</strong>`
      : '';
  if (screen !== 'home')
    return ['changelog', 'accidentals-help'].includes(screen)
      ? `${version}<span class="current-section">${{ changelog: 'Journal des modifications' }[screen] || 'Réglages'}</span>`
      : version;
  const trail = navigationTrail(pilot),
    parent = trail.at(-2);
  if (trail.length < 2) return version;
  return `${version}<nav class="breadcrumbs" aria-label="Fil d’Ariane"><ol>${trail.map((item, i) => `<li>${i === trail.length - 1 ? `<span aria-current="page">${esc(item.label)}</span>` : `<button class="text-button" data-pilot-action="${item.action}" data-id="${esc(item.id || '')}">${esc(item.label)}</button>`}</li>`).join('')}</ol></nav><span class="mobile-location">${parent ? `<button class="text-button" data-pilot-action="${parent.action}" data-id="${esc(parent.id || '')}">← ${esc(parent.label)}</button>` : 'Parcours'}</span>`;
}
function sandboxHistoryURL() {
  return new URL(
    location.pathname.includes('/builds/') ? '../../versions.html' : './versions.html',
    location.href,
  ).href;
}
function resetTuningOptions(instrumentId) {
  const current = appStore.getState().profile,
    profiles = Object.values(pilot.store.profiles)
      .map(d => d.profile)
      .filter(p => p.instrumentId === instrumentId);
  if (current.instrumentId === instrumentId && !profiles.some(p => p.key === current.key))
    profiles.push(current);
  return (
    profiles
      .map(
        p =>
          `<option value="${esc(p.key)}" ${p.key === current.key ? 'selected' : ''}>${p.tuning.map(n => esc(pitchLabel(n, notationFor(appStore.getState())))).join(' · ')}</option>`,
      )
      .join('') + '<option value="all">Tous les accordages</option>'
  );
}
function reviewGuidancePanel() {
  return `<fieldset><legend>Choisissez ce qui sera montré de nouveau.</legend>${[
    ['tour', 'La visite de l’interface', true],
    ['tip', 'Les astuces', false],
    ['tutorial', 'Les présentations d’exercice', false],
  ]
    .map(
      ([value, label, checked]) =>
        `<label><input type="checkbox" name="review-guidance" value="${value}" ${checked ? 'checked' : ''}> ${label}</label>`,
    )
    .join(
      '',
    )}</fieldset><button class="button secondary" data-action="review-guidance">Revoir les explications</button><p id="review-guidance-status" role="status"></p>`;
}
/* Réglages : une seule liste groupée (organisation A, validée le 15 déc. 2026). Les actions rares
   et les explications s'ouvrent dans une fenêtre (dialog.sheet), gardée ouverte entre deux rendus
   (data-dialog-owned). Composants : docs/DESIGN-SYSTEM.md, « Liste de réglages ». */
function settingsGroup(title, rows, note = '') {
  return `<section class="sgroup"><h2>${title}</h2><div class="slist">${rows}</div>${note}</section>`;
}
function infoButton(sheet, label) {
  return `<button type="button" class="srow-info" data-action="open-sheet" data-sheet="${sheet}" aria-label="${label}" title="${label}">${icon('info')}</button>`;
}
function switchRow({ id, action, checked, label, hint = '' }) {
  return `<div class="srow"><label class="srow-label" for="${id}">${label}${hint ? `<small>${hint}</small>` : ''}</label>${switchControl({ id, action, checked })}</div>`;
}
function linkRow({ label, action = 'open-sheet', sheet = '', value = '', href = '' }) {
  const inner = `<span class="srow-label">${label}</span>${value ? `<span class="srow-value">${value}</span>` : ''}<span class="srow-chev">${icon('chevron')}</span>`;
  return href
    ? `<a class="srow srow-link" href="${esc(href)}">${inner}</a>`
    : `<button type="button" class="srow srow-link" data-action="${action}"${sheet ? ` data-sheet="${sheet}"` : ''}>${inner}</button>`;
}
function settingsSheet(id, title, body) {
  return `<dialog class="sheet" id="sheet-${id}" data-dialog-owned aria-labelledby="sheet-${id}-title"><div class="sheet-head"><h2 id="sheet-${id}-title">${title}</h2><button type="button" class="icon-button" data-action="close-sheet" aria-label="Fermer" title="Fermer">${icon('close')}</button></div><div class="sheet-body">${body}</div></dialog>`;
}
function settings() {
  const state = appStore.getState(),
    version = CHANNEL === 'sandbox' ? esc(DISPLAY_VERSION) : releaseLabel(RELEASE);
  const instrument = settingsGroup(
    'Instrument',
    `<div class="srow"><button class="icon-button accent profile-audio" data-action="preview-tuning" aria-label="Écouter mon accordage" title="Écouter mon accordage" ${!state.sound ? 'disabled' : ''}>${icon('play')}</button><span class="srow-label"><strong>${esc(state.profile.label)}</strong><small>${state.profile.tuning.map(n => esc(pitchLabel(n, notationFor(state)))).join(' · ')}</small></span><button type="button" class="button secondary compact" data-action="edit-profile" aria-label="Changer d’instrument ou d’accordage">Changer</button></div><div class="srow"><span class="srow-label">Noms des notes ${infoButton('notation', 'Noms des notes : en savoir plus')}</span>${segmentedControl(
      {
        action: 'set-notation',
        label: 'Noms des notes',
        value: state.notation,
        options: [
          ['international', 'C D E'],
          ['latin', 'Do Ré Mi'],
        ],
      },
    )}</div><div class="srow"><span class="srow-label">Notes altérées ${infoButton('accidentals', 'Notes altérées : les comprendre')}</span>${segmentedControl(
      {
        action: 'set-accidentals',
        label: 'Notes altérées',
        value: state.accidentals,
        options: [
          ['sharp', '♯', 'Dièses'],
          ['flat', '♭', 'Bémols'],
          ['mixed', '♯♭', 'Mixte'],
        ],
      },
    )}</div>`,
  );
  const sound = settingsGroup(
    'Son',
    `${switchRow({ id: 'setting-sound', action: 'mute-global', checked: state.sound, label: 'Son', hint: 'Notes, démonstrations et mélodies' })}<div class="srow"><label class="srow-label" for="setting-voice">Son de l’instrument</label><div class="voice-controls"><select id="setting-voice">${[
      ['auto', 'Automatique'],
      ['guitar-acoustic', 'Guitare acoustique'],
      ['guitar-clean', 'Guitare électrique clean'],
      ['guitar-driven', 'Guitare électrique saturée'],
      ['bass-electric', 'Basse électrique clean'],
    ]
      .map(
        ([value, label]) =>
          `<option value="${value}" ${state.voice === value ? 'selected' : ''}>${label}</option>`,
      )
      .join(
        '',
      )}</select><button class="icon-button" data-action="preview-voice" aria-label="Écouter le son sélectionné" title="Écouter le son sélectionné" ${!state.sound ? 'disabled' : ''}>${icon('play')}</button></div></div>`,
  );
  const display = settingsGroup(
    'Affichage',
    `${linkRow({ label: 'Apparence', sheet: 'theme', value: themeName(state.theme) })}${switchRow({ id: 'setting-tips', action: 'toggle-tips', checked: state.tips !== false, label: 'Astuces', hint: 'Une courte bulle au bon moment' })}${switchRow({ id: 'setting-fullscreen', action: 'fullscreen', checked: !!document.fullscreenElement, label: 'Plein écran' })}`,
  );
  const help = settingsGroup(
    'Aide',
    `${linkRow({ label: 'Revoir les explications', sheet: 'review' })}${linkRow({ label: 'Utiliser le clavier', sheet: 'keyboard' })}${linkRow({ label: 'Signaler un bug', action: 'report-bug' })}${linkRow({ label: `Installer l’application`, sheet: 'install' })}`,
  );
  const backups = settingsGroup(
    'Sauvegardes',
    `${linkRow({ label: 'Exporter mes progrès', sheet: 'export' })}${linkRow({ label: 'Importer une sauvegarde', sheet: 'import' })}${linkRow({ label: 'Réinitialiser une progression', sheet: 'reset' })}`,
  );
  const versionGroup = settingsGroup(
    'Version',
    `${linkRow({ label: 'Journal des modifications', action: 'changelog', value: version })}${CHANNEL === 'sandbox' ? linkRow({ label: 'Historique des essais', href: sandboxHistoryURL(), value: 'Bac à sable' }) : ''}`,
    CHANNEL === 'sandbox'
      ? `<p class="slist-note version-label" title="${esc(BUILD_ID)} : numéro d’archive puis empreinte du code">Bac à sable · ${esc(DISPLAY_VERSION)} · copie expérimentale : ses réglages et sa progression sont séparés du live.</p>`
      : '',
  );
  const sheets = [
    settingsSheet('notation', 'Noms des notes', octaveNotationNote()),
    settingsSheet(
      'accidentals',
      'Notes altérées',
      `<p>Change les noms affichés, sans changer les sons.</p><button class="button secondary" data-action="accidentals-help">Dièses, bémols et mode mixte : les comprendre</button>`,
    ),
    settingsSheet('theme', 'Apparence', themeChoices(state.theme)),
    settingsSheet('review', 'Revoir les explications', reviewGuidancePanel()),
    settingsSheet(
      'keyboard',
      'Utiliser le clavier',
      `<p>Tab et Maj + Tab : passer d’un bouton à l’autre. Entrée ou Espace : choisir.</p><p>Sur le manche : flèches pour changer de corde ou de case ; Début et Fin pour les extrémités. Entrée ou Espace pour jouer.</p><p>Échap : mettre en pause ou reprendre. Dans une fenêtre : Échap pour fermer.</p>`,
    ),
    settingsSheet(
      'install',
      `Installer ${esc(APP_NAME)}`,
      `<p>Installez le jeu sur votre écran d’accueil. Il s’ouvre en plein écran, comme une application, et fonctionne sans connexion.</p><p><strong>Vos progrès sont mieux protégés.</strong> Dans le navigateur, votre téléphone peut effacer la sauvegarde du jeu pour faire de la place. Sur iPhone, cela arrive après quelques jours sans jouer. Une fois le jeu installé, votre sauvegarde reste à l’abri.</p><p id="pwa-state" class="notice"${updates.offlineText() ? '' : ' hidden'}>${esc(updates.offlineText())}</p>${installPrompt ? '<button class="button primary" data-action="install">Installer l’application</button>' : '<button class="button secondary" data-action="install-help">Installer sur iPhone · Comment faire ?</button>'}`,
    ),
    settingsSheet(
      'export',
      'Exporter mes progrès',
      `<p>Vos progrès restent enregistrés sur cet appareil entre les mises à jour, même sans compte. Exportez une sauvegarde pour les garder aussi ailleurs.</p><button class="button secondary" data-action="export">${icon('download')} Exporter mes progrès</button>`,
    ),
    settingsSheet(
      'import',
      'Importer une sauvegarde',
      `<p>Choisissez le fichier exporté depuis cet appareil ou un autre. Il remplace la progression actuelle, après confirmation.</p><button class="button secondary" data-action="choose-import">${icon('upload')} Choisir un fichier</button>`,
    ),
    settingsSheet(
      'reset',
      'Réinitialiser une progression',
      `<label for="reset-instrument">Instrument</label><select id="reset-instrument">${INSTRUMENTS.map(i => `<option value="${i.id}" ${i.id === state.profile.instrumentId ? 'selected' : ''}>${esc(i.name)} ${i.strings} cordes</option>`).join('')}</select><label for="reset-tuning">Accordage</label><select id="reset-tuning">${resetTuningOptions(state.profile.instrumentId)}</select><p id="reset-scope-hint" role="status">Seul l’accordage sélectionné sera effacé.</p><button class="button secondary" data-action="reset-instrument">Réinitialiser cet accordage</button>`,
    ),
  ].join('');
  return shell(
    `<div class="page-heading"><div><h1>Réglages</h1></div></div><div class="settings-list">${instrument}${sound}${display}${help}${backups}${versionGroup}${debugPanel()}</div><input type="file" id="import-file" accept="application/json,.json" hidden>${sheets}`,
  );
}
function setSound(sound) {
  appStore.update({ sound });
  if (sound) unlockAudio();
}

function render() {
  navigation?.beforeRender();
  try {
    renderPage();
  } finally {
    navigation?.afterRender();
  }
  if (appStore.getState().profile) requestAnimationFrame(scanTips);
}
function renderPage() {
  ROOT.dataset.view = screen;
  queueMicrotask(() => updates?.offer());
  const state = appStore.getState();
  if (!state.profile) {
    renderView(ROOT, onboarding.render(), 'setup-' + onboarding.step);
    requestAnimationFrame(() => onboarding.layout());
    return;
  }
  if (screen === 'explorer') {
    renderView(ROOT, shell(explorer.render()), 'explorer');
    requestAnimationFrame(() => {
      explorer.layout();
    });
    return;
  }
  if (screen === 'arcade') {
    renderView(
      ROOT,
      arcade.phase === 'menu' ? shell(arcade.menu()) : arcade.render(),
      'arcade-' + arcade.phase.replace(/transition|question|correction|resolved/, 'play'),
    );
    requestAnimationFrame(() => arcade.layout());
    return;
  }
  if (screen === 'accidentals-help') {
    renderView(ROOT, shell(accidentalsArticle()), screen);
    return;
  }
  if (screen === 'course') {
    renderView(ROOT, courses.render(), 'course-' + courses.active + '-' + courses.record.index);
    requestAnimationFrame(() => courses.layout());
    return;
  }
  if (screen === 'pilot') {
    renderView(
      ROOT,
      pilot.render(),
      'pilot-' +
        pilot.session?.activity +
        '-' +
        (pilot.count
          ? 'count'
          : pilot.introduction
            ? 'intro-' + pilot.introduction.key
            : pilot.session?.stage) +
        '-' +
        (pilot.resultView || ''),
    );
    requestAnimationFrame(() => pilot.layout());
    return;
  }
  renderView(
    ROOT,
    screen === 'changelog'
      ? shell(
          renderChangelog(
            CHANNEL === 'sandbox'
              ? `Bac à sable ${DISPLAY_VERSION} · prochaine release ${releaseLabel(RELEASE)}`
              : releaseLabel(RELEASE),
          ),
        )
      : screen === 'stats'
        ? shell(pilot.stats())
        : screen === 'settings'
          ? settings()
          : screen === 'achievements'
            ? shell(achievements.render())
            : shell(pilot.home()),
    screen,
  );
  if (screen === 'home') requestAnimationFrame(offerTour);
}
ROOT.addEventListener('click', e => {
  const state = appStore.getState(),
    button = e.target.closest('[data-action]');
  // A tap on the backdrop of a settings window closes it (the click targets the dialog itself).
  if (e.target.matches?.('dialog.sheet[open]')) {
    const r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      e.target.close();
    return;
  }
  if (!button) return;
  e.preventDefault();
  switch (button.dataset.action) {
    case 'open-sheet':
      ROOT.querySelector(`#sheet-${button.dataset.sheet}`)?.showModal();
      break;
    case 'close-sheet':
      button.closest('dialog')?.close();
      break;
    case 'set-notation':
    case 'set-accidentals': {
      const key = button.dataset.action.slice(4);
      if (state[key] !== button.dataset.value) {
        appStore.update({ [key]: button.dataset.value });
        render();
      }
      ROOT.querySelector(`[data-action="${button.dataset.action}"][aria-checked="true"]`)?.focus();
      break;
    }
    case 'accidentals-help':
      setScreen('accidentals-help');
      break;
    case 'explorer':
      stopAudio();
      if (screen !== 'explorer') explorer.reset();
      setScreen('explorer');
      break;
    case 'arcade':
      if (pilot.debugActive) pilot.setDebug(false);
      stopAudio();
      setScreen('arcade');
      arcade.open();
      break;
    case 'mute-global': {
      // Réglages : pas de nouveau rendu, la pastille de l'interrupteur glisse sur place.
      // Ailleurs (Explorer), le bouton change de libellé : nouveau rendu.
      const sound = !state.sound,
        toggle = document.querySelector('#setting-sound');
      setSound(sound);
      if (!toggle) {
        render();
        break;
      }
      setSwitch(toggle, sound);
      for (const b of document.querySelectorAll(
        '[data-action="preview-tuning"], [data-action="preview-voice"]',
      ))
        b.disabled = !sound;
      break;
    }
    // debug:start (retiré par tools/package.mjs --production)
    case 'debug':
      if (debugAvailable(RELEASE)) {
        pilot.setDebug(!pilot.debugActive);
        render();
      }
      break;
    // debug:end
    case 'home':
      stopAudio();
      if (screen === 'home') {
        pilot.data.navigation = { branch: null, route: null, chapter: null };
        pilot.save();
      }
      setScreen('home');
      break;
    case 'stats':
    case 'settings':
    case 'achievements':
    case 'changelog':
      stopAudio();
      setScreen(button.dataset.action);
      break;
    case 'fullscreen':
      toggleFullscreen();
      break;
    case 'review-guidance':
      reviewGuidance();
      break;
    case 'toggle-tips': {
      const on = appStore.getState().tips === false;
      appStore.update({ tips: on });
      // No re-render: the thumb slides and the focus stays on the switch.
      setSwitch(document.querySelector('#setting-tips'), on);
      break;
    }
    case 'install-help':
      installGuide();
      break;
    case 'report-bug':
      bugReports.open();
      break;
    case 'preview-tuning':
      playSequence(state.profile.tuning, { step: 0.23 });
      break;
    case 'preview-voice':
      playSequence(state.profile.tuning, { step: 0.23 });
      break;
    case 'edit-profile':
      {
        if (pilot.debugActive) pilot.setDebug(false);
        onboarding.reset(state.profile, state.notation);
        pilot.leave();
        appStore.update({ profile: null });
        render();
      }
      break;
    case 'reset-instrument': {
      if (pilot.debugActive) pilot.setDebug(false);
      const id = ROOT.querySelector('#reset-instrument').value,
        instrument = INSTRUMENTS.find(i => i.id === id),
        selectedTuning = ROOT.querySelector('#reset-tuning').value,
        profileKey = selectedTuning === 'all' ? null : selectedTuning;
      showResetInstrumentDialog({
        label: `${instrument.name} ${instrument.strings} cordes · ${ROOT.querySelector('#reset-tuning').selectedOptions[0].textContent}`,
        profileKey,
        confirm: () => {
          if (pilot.unreadableRaw)
            throw new Error(
              'Sauvegarde illisible : elle reste protégée. Importez une sauvegarde valide avant toute réinitialisation.',
            );
          pilot.leave();
          const next = resetInstrumentProgress(pilot.exportData(), id, profileKey),
            result = storageService.savePilot(next);
          if (!result.ok)
            throw new Error('Le stockage refuse la modification. Vos données sont conservées.');
          pilot.store = next;
          pilot.session = null;
          pilot.cachedCatalog = null;
          pilot.catalogKey = null;
          pilot.storageError = false;
        },
        done: () => {
          ROOT.querySelector('#sheet-reset')?.close();
          setScreen('settings');
          toast(
            profileKey === null
              ? 'La progression de cet instrument a été réinitialisée.'
              : 'La progression de cet accordage a été réinitialisée.',
          );
        },
      });
      break;
    }
    case 'choose-import':
      if (pilot.debugActive) {
        toast('Désactivez le mode débug avant d’importer.');
        break;
      }
      document.querySelector('#import-file').click();
      break;
    case 'export': {
      const data = storageService.backup(state, pilot.exportData()),
        url = URL.createObjectURL(new Blob([data], { type: 'application/json' })),
        a = document.createElement('a');
      a.href = url;
      a.download = `${APP_NAME.toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')}-${RELEASE}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
    case 'install':
      if (installPrompt) {
        installPrompt.prompt();
        installPrompt.userChoice.then(() => {
          installPrompt = null;
          render();
        });
      }
      break;
  }
});
ROOT.addEventListener('change', async e => {
  if (e.target.id === 'reset-instrument')
    ROOT.querySelector('#reset-tuning').innerHTML = resetTuningOptions(e.target.value);
  if (['reset-instrument', 'reset-tuning'].includes(e.target.id)) {
    const all = ROOT.querySelector('#reset-tuning').value === 'all';
    ROOT.querySelector('[data-action=reset-instrument]').textContent = all
      ? 'Réinitialiser tous les accordages'
      : 'Réinitialiser cet accordage';
    ROOT.querySelector('#reset-scope-hint').textContent = all
      ? 'Tous les accordages de cet instrument seront effacés.'
      : 'Les autres accordages seront conservés.';
  }
  if (e.target.id === 'setting-notation') {
    appStore.update({ notation: e.target.value });
    render();
  }
  if (e.target.id === 'setting-accidentals') {
    appStore.update({ accidentals: e.target.value });
    render();
  }

  if (e.target.id === 'setting-voice') {
    appStore.update({ voice: e.target.value });
  }
  if (e.target.name === 'theme') {
    appStore.update({ theme: e.target.value });
    render();
  }
  if (e.target.id === 'import-file') {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 10_000_000) throw new Error('Le fichier est trop volumineux.');
      const raw = JSON.parse(await file.text());
      storageService.parseBackup(raw);
      if (!confirm('Remplacer la progression de cette version par cette sauvegarde ?')) return;
      pilot.leave();
      const restored = storageService.restoreBackup(raw);
      appStore.replace(restored.settings, { persist: false });
      pilot.importData(restored.pilot, { persist: false });
      setScreen('home');
      toast('Votre progression est restaurée.');
    } catch (error) {
      toast(error.message || 'Sauvegarde illisible.');
    }
  }
});

const pilot = new PilotController({
  root: ROOT,
  storage: storageService,
  setAccidentals: accidentals => appStore.update({ accidentals }),
  setPositionButtons: value => appStore.update({ positionButtons: value }),
  getState: appStore.getState,
  markGuidance: (id, fields) =>
    appStore.update({ guidance: markSeen(appStore.getState().guidance, id, fields) }),
  signal: fact => tipSignal(fact),
  showPilot: () => {
    screen = 'pilot';
    render();
  },
  openCourse: id => {
    screen = 'course';
    courses.open(id);
  },
  onActivityStart: () => {},
  home: () => setScreen('home'),
  stats: () => setScreen('stats'),
  achievements: id => {
    if (id) achievements.reveal(id);
    setScreen('achievements');
    if (id) requestAnimationFrame(() => achievements.focusRevealed(ROOT));
  },
  icon,
  playNote,
  playSequence,
  playArrangement,
  stopAudio,
  unlockAudio,
  setSound,
  toggleFullscreen,
});
const explorer = new ExplorerController({
  root: ROOT,
  state: appStore.getState,
  play: playNote,
  render,
  icon,
  active: () => screen === 'explorer',
});
const arcade = new ArcadeController({
  root: ROOT,
  getState: appStore.getState,
  getData: () => pilot.data,
  save: () => pilot.save(),
  storageError: () => pilot.storageError || !!pilot.unreadableRaw,
  render: () => {
    screen = 'arcade';
    render();
  },
  home: () => setScreen('home'),
  active: () => screen === 'arcade',
  icon,
  playNote,
  playBonus: lives => audioService.playArcadeBonus(lives),
  stopAudio,
  mute: () => setSound(!appStore.getState().sound),
  fullscreen: toggleFullscreen,
});
const courses = new CourseController({
  pilot,
  getState: appStore.getState,
  render: () => {
    screen = 'course';
    render();
  },
  home: () => setScreen('home'),
  playSequence,
  icon,
});
const bugReports = new BugReportController({
  getConfiguration: () =>
    bugConfiguration({
      release: RELEASE,
      profile: appStore.getState().profile,
      theme: document.documentElement.dataset.theme,
      viewport: [innerWidth, innerHeight],
      standalone: matchMedia('(display-mode: standalone)').matches,
    }),
});
const stateProfileKey = () => appStore.getState().profile?.key;
const achievements = new AchievementsController({
  pilot,
  getState: appStore.getState,
  setPreferences: collection => appStore.update({ collection }),
  render,
  icon,
  playArrangement,
  stopAudio,
  openCourse: id => {
    screen = 'course';
    courses.open(id);
  },
  start: (id, profile) => {
    if (profile) {
      if (pilot.debugActive && profile.key !== stateProfileKey()) pilot.setDebug(false);
      appStore.update({ profile });
    }
    pilot.start(id);
  },
});
const onboarding = new OnboardingController({
  cancel: profile => {
    appStore.update({ profile });
    setScreen('settings');
  },
  getState: appStore.getState,
  render,
  icon,
  playNote: midi => playNote(midi, { instrumentId: onboarding.instrumentId }),
  playSequence: notes => playSequence(notes, { step: 0.23, instrumentId: onboarding.instrumentId }),
  stopAudio,
  setSound,
  complete: (profile, notation) => {
    // A first setup (not a change of instrument) is the only way to be invited to the tour.
    const firstSetup = !appStore.getState().profile;
    appStore.update({
      profile,
      notation,
      ...(firstSetup && {
        guidance: markSeen(appStore.getState().guidance, TOUR_ID, {
          v: TOUR_VERSION,
          how: 'pending',
          n: 0,
        }),
      }),
    });
    setScreen('home');
    updates.offer();
  },
});
document.fonts?.ready.then(() => {
  if (!appStore.getState().profile) onboarding.layout();
});
appStore.subscribe((next, previous) => {
  audioService.preferencesChanged(next, previous);
  platformService.setTheme(next.theme);
});
platformService.setTheme(appStore.getState().theme);
platformService.connect({
  onHidden() {
    if (screen === 'arcade') arcade.pause();
    audioService.setForeground(false);
    if (screen === 'pilot') pilot.pause({ keepAudio: true });
  },
  onVisible() {
    audioService.setForeground(true);
  },
  onResize() {
    if (!appStore.getState().profile) requestAnimationFrame(() => onboarding.layout());
    else if (screen === 'pilot') {
      pilot.clock.stop('layout');
      cancelAnimationFrame(resizeLayoutFrame);
      resizeLayoutFrame = requestAnimationFrame(() => {
        if (screen === 'pilot') pilot.layout();
      });
    }
  },
  onResizeSettled() {
    if (screen === 'arcade' && arcade.playing) arcade.show();
    if (screen === 'pilot') {
      pilot.layout();
      pilot.clock.resume('layout');
    }
    if (screen === 'course') courses.layout();
    if (screen === 'arcade') arcade.layout();
    if (screen === 'explorer') explorer.layout();
  },
  onFullscreen: syncFullscreen,
  onInstallPrompt(event) {
    installPrompt = event;
    if (screen === 'settings') render();
  },
});
navigation = new NavigationController({
  root: ROOT,
  read: () =>
    appStore.getState().profile
      ? {
          profile: appStore.getState().profile.key,
          screen,
          nav: structuredClone(pilot.data.navigation || {}),
          course: screen === 'course' ? courses.active : null,
          activity: screen === 'pilot' ? pilot.session?.activity : null,
        }
      : { profile: null, screen: 'setup' },
  restore: s => {
    stopAudio();
    if (screen === 'arcade') arcade.leave();
    if (screen === 'pilot') pilot.leave();
    if (screen === 'course') {
      courses.save();
      courses.active = null;
    }
    if (screen === 'achievements') achievements.stop();
    if (s.profile !== appStore.getState().profile?.key) {
      setScreen('home');
      return;
    }
    pilot.data.navigation = structuredClone(s.nav || {});
    pilot.save();
    if (s.screen === 'course' && s.course) {
      screen = 'course';
      courses.open(s.course);
      return;
    }
    if (
      s.screen === 'pilot' &&
      pilot.data.session?.activity === s.activity &&
      !pilot.data.session.completed
    ) {
      pilot.start(s.activity, true);
      return;
    }
    screen =
      s.screen === 'pilot'
        ? 'home'
        : ['home', 'stats', 'achievements', 'settings', 'changelog', 'arcade', 'explorer'].includes(
              s.screen,
            )
          ? s.screen
          : 'home';
    render();
  },
});
bindParentSwipe(ROOT, {
  enabled: () => ['home', 'course', 'pilot'].includes(screen) && !!appStore.getState().profile,
  forward: () => navigation.forward(),
  back: () => {
    if (navigation.back()) return true;
    if (screen === 'course') {
      courses.close();
      return true;
    }
    if (screen === 'pilot') {
      pilot.action('exit');
      return true;
    }
    const parent = parentNavigation(pilot.data.navigation);
    if (!parent) return false;
    pilot.data.navigation = parent;
    pilot.save();
    setScreen('home');
    return true;
  },
});
document.addEventListener('keydown', e =>
  gameKeyboard(e, {
    root: ROOT,
    active:
      screen === 'pilot' &&
      !!pilot.session &&
      !pilot.introduction &&
      pilot.session.stage !== 'result',
    paused: pilot.paused,
    pause: () => pilot.action('pause'),
    resume: () => pilot.action('resume-pause'),
  }),
);
bindInputModality(document);
bindDetailsMotion(document.body);
arcade.bind(ROOT);
explorer.bind();
// Demande au navigateur de ne pas effacer les progrès (DATA-01, Safari iOS).
storageService.requestPersistence().then(result => {
  persistence = result;
  if (screen === 'settings') render();
});
bindNeckKeyboard(ROOT);
bindProgress(ROOT);
onboarding.bind(ROOT);
pilot.bind(ROOT);
courses.bind(ROOT);
achievements.bind(ROOT);
render();

const tour = new ProductTour({
  root: ROOT,
  entry: () => appStore.getState().guidance.seen[TOUR_ID],
  save: fields =>
    appStore.update({
      guidance: markSeen(appStore.getState().guidance, TOUR_ID, { v: TOUR_VERSION, ...fields }),
    }),
  finish: () => ROOT.querySelector('[data-pilot-action="study-next"]')?.click(),
});
// Astuces contextuelles : les écrans signalent des faits, scanTips() choisit l'aide.
const tips = new TipLayer({
  root: ROOT,
  guidance: () => appStore.getState().guidance,
  save: (id, fields) =>
    appStore.update({ guidance: markSeen(appStore.getState().guidance, id, fields) }),
  enabled: () => appStore.getState().tips !== false,
  optOut: () => appStore.update({ tips: false }),
});
const tipScreen = () => (screen === 'arcade' && arcade.playing ? 'arcade-play' : screen);
function requestTip(id, when) {
  if (!tips.due(id) || guidance.active?.id === id) return;
  const at = tipScreen();
  // A waiting tip holds back update offers: only queue it when it can really appear.
  if (!tips.anchorEl(TIPS[id].anchor) || !tips.allows(at)) return;
  guidance.request({
    id,
    kind: 'tip',
    when: () => tipScreen() === at && !document.querySelector('dialog[open]') && when(),
    show: done => tips.show(id, at, done),
  });
}
let nearMisses = { session: null, count: 0 };
function tipSignal(fact) {
  if (fact !== 'near-miss') return;
  const s = pilot.session;
  if (nearMisses.session !== s) nearMisses = { session: s, count: 0 };
  // Two taps next to the target in the same exercise (mode Retrouver only).
  if (++nearMisses.count >= 2 && !pilot.positionsVisible)
    requestTip('tip:position-buttons', () => screen === 'pilot' && pilot.session === s);
}
function scanTips() {
  tips.afterRender(tipScreen());
  for (const id of Object.keys(TIPS))
    if (TIPS[id].screen !== tipScreen() && guidance.waiting.has(id)) guidance.cancel(id);
  if (screen === 'home' && (pilot.data.attempts || []).some(a => a.passed && a.finished))
    requestTip('tip:explorer', () => true);
  const q = pilot.question;
  // Decision A (15 Dec. 2026): the hotspot waits for the first question on an altered note.
  let altered =
    pilot.session?.stage === 'practice' &&
    [1, 3, 6, 8, 10].includes((((q?.target?.midi ?? q?.midi ?? 0) % 12) + 12) % 12);
  // debug:start Aperçu et recette : dès la première question.
  if (new URLSearchParams(location.search).has('tips-preview')) altered = true;
  // debug:end
  if (screen === 'pilot' && q && !pilot.paused && altered)
    requestTip('tip:accidentals', () => screen === 'pilot' && !pilot.paused);
  guidance.pump();
}
ROOT.addEventListener(
  'click',
  e => {
    const term = e.target.closest('.term[data-term]');
    if (!term) return;
    e.preventDefault();
    e.stopPropagation();
    tips.term(term.dataset.term, term);
  },
  true,
);
const guidance = new GuidanceQueue({
  // Only on the Parcours page itself, never over a dialog, a question or another page.
  canShow: () =>
    screen === 'home' &&
    !!appStore.getState().profile &&
    !document.querySelector('dialog[open]') &&
    !!ROOT.querySelector('[data-guide="paths"]'),
  onIdle: () => updates.offer(),
  budget: { tip: () => tips.allows(tipScreen()) },
});
function offerTour({ direct = false } = {}) {
  if (!direct && (!tour.due || !guidance.canShow())) return;
  guidance.request({
    id: TOUR_ID,
    kind: 'tour',
    show: done => {
      // No tip in the launch where the tour ran.
      tips.tourRan = true;
      tour.show(done, { direct });
    },
  });
}
function reviewGuidance() {
  const chosen = new Set(
    [...ROOT.querySelectorAll('[name="review-guidance"]:checked')].map(i => i.value),
  );
  const status = ROOT.querySelector('#review-guidance-status');
  if (!chosen.size) {
    if (status) status.textContent = 'Cochez au moins une explication.';
    return;
  }
  if (chosen.has('tip'))
    appStore.update({ guidance: forget(appStore.getState().guidance, ['tip:']) });
  if (chosen.has('tutorial')) {
    appStore.update({ guidance: forget(appStore.getState().guidance, ['tutorial:']) });
    pilot.data.seenInstructions = [];
    pilot.save();
  }
  if (chosen.has('tour')) {
    appStore.update({
      guidance: markSeen(appStore.getState().guidance, TOUR_ID, {
        v: TOUR_VERSION,
        r: (appStore.getState().guidance.seen[TOUR_ID]?.r || 0) + 1,
      }),
    });
    ROOT.querySelector('#sheet-review')?.close();
    setScreen('home');
    requestAnimationFrame(() => offerTour({ direct: true }));
    return;
  }
  if (status) status.textContent = 'C’est noté : ces explications reviendront au bon moment.';
}
updates = new UpdateController({
  beforeUpdate: () => {
    if (pilot.session) pilot.save();
    return (
      storageService.saveSettings(appStore.getState()).ok &&
      storageService.savePilot(pilot.exportData()).ok
    );
  },
  canPrompt: () =>
    !document.querySelector('dialog[open]') &&
    // Any aid (tour, tutorial, tip) passes before an update offer.
    !guidance.pending &&
    !(screen === 'home' && tour.due) &&
    screen !== 'pilot' &&
    screen !== 'course' &&
    !(screen === 'arcade' && arcade.playing),
});
// Unlock on an explicit tap/keyboard action, never after a delayed transition.
for (const event of ['pointerdown', 'keydown'])
  document.addEventListener(
    event,
    e => {
      if (e.isTrusted) unlockAudio();
    },
    { capture: true },
  );
updates.start();

// Compact in-game preferences; the controller retains ownership of active time.
ROOT.addEventListener('click', e => {
  const trigger = e.target.closest(
    '[data-pilot-action="game-settings"],[data-arcade-action="game-settings"],[data-result-help]',
  );
  if (!trigger) return;
  const help = trigger.dataset.resultHelp;
  if (help) {
    const title = help === 'stars' ? 'Vos étoiles ont un sens.' : 'Votre résultat de référence';
    const body =
      help === 'stars'
        ? RATING_HELP
        : '<p>Un nouveau record de précision signifie une proportion de bonnes premières réponses supérieure à votre meilleur résultat du même exercice et de ce même accordage.</p><p>À précision égale, une moyenne plus courte peut donner un record de vitesse. Seules les bonnes réponses sans aide et aux temps valides contribuent à cette moyenne.</p>';

    openCompactDialog(title, body);
    return;
  }
  const controller = screen === 'arcade' ? arcade : pilot,
    wasPaused = controller.paused,
    refresh = () => (controller === arcade ? arcade.show() : pilot.emit());
  controller.pause();
  const d = openGameSettings();
  d.addEventListener('change', e => {
    if (e.target.name !== 'theme') return;
    appStore.update({ theme: e.target.value });
    platformService.setTheme(e.target.value);
    refresh();
  });
  d.addEventListener('click', async e => {
    const b = e.target.closest('[data-pref]');
    if (!b) return;
    const pref = b.dataset.pref;
    if (pref === 'theme-view' || pref === 'back') {
      paintGameSettings(d, pref === 'theme-view' ? 'theme' : 'main');
      return;
    }
    if (pref === 'fullscreen') {
      await toggleFullscreen();
      setSwitch(b, !!document.fullscreenElement);
    }
    if (pref === 'sound') {
      setSound(!appStore.getState().sound);
      setSwitch(b, appStore.getState().sound);
      refresh();
    }
    if ((pref === 'notation' || pref === 'accidentals') && b.dataset.value) {
      if (appStore.getState()[pref] !== b.dataset.value) {
        appStore.update({ [pref]: b.dataset.value });
        refresh();
      }
      // No re-render of the window: only the chosen pill changes, focus stays on it.
      for (const r of b.parentElement.querySelectorAll('[role="radio"]')) {
        r.setAttribute('aria-checked', String(r === b));
        r.tabIndex = r === b ? 0 : -1;
      }
    }
  });
  d.addEventListener('close', () => {
    if (!wasPaused) {
      controller === arcade ? arcade.resume() : pilot.resumePause();
    }
    focusGameControlAfterSettings();
  });
});
/* Réglages en jeu (variante B validée le 15 déc. 2026) : la fenêtre ⚙ reprend la liste de la page
   Réglages (interrupteurs, choix en pastilles, ligne-lien Apparence ouvrant une sous-vue dans la
   même fenêtre). ⏸ garde sa propre fenêtre (Continuer, Rejouer, Retour). */
function gameSettingsMain(s) {
  const pills = (pref, label, options) =>
    `<div class="srow srow-choice"><span class="srow-label">${label}</span>${segmentedControl({ attribute: 'data-pref', action: pref, label, value: s[pref], options })}</div>`;
  return `<div class="game-settings"><div class="slist"><div class="srow"><label class="srow-label" for="game-sound">Son</label>${switchControl({ id: 'game-sound', attribute: 'data-pref', action: 'sound', checked: s.sound })}</div><div class="srow"><label class="srow-label" for="game-fullscreen">Plein écran</label>${switchControl({ id: 'game-fullscreen', attribute: 'data-pref', action: 'fullscreen', checked: !!document.fullscreenElement })}</div><button type="button" class="srow srow-link" data-pref="theme-view"><span class="srow-label">Apparence</span><span class="srow-value">${themeName(s.theme)}</span><span class="srow-chev">${icon('chevron')}</span></button></div><div class="slist">${pills(
    'notation',
    'Noms des notes',
    [
      ['international', 'C D E'],
      ['latin', 'Do Ré Mi'],
    ],
  )}${pills('accidentals', 'Notes altérées', [
    ['sharp', '♯', 'Dièses'],
    ['flat', '♭', 'Bémols'],
    ['mixed', '♯♭', 'Mixte'],
  ])}</div></div>`;
}
function paintGameSettings(d, view, focus = true) {
  const s = appStore.getState(),
    close = `<button class="icon-button" data-close aria-label="Fermer" title="Fermer">${icon('close')}</button>`;
  d.innerHTML =
    view === 'theme'
      ? `<header><div class="game-settings-title"><button class="icon-button" data-pref="back" aria-label="Retour aux réglages" title="Retour">${icon('back')}</button><h2 id="compact-dialog-title">Apparence</h2></div>${close}</header><div class="game-settings">${themeChoices(s.theme)}</div>`
      : `<header><h2 id="compact-dialog-title">Réglages</h2>${close}</header>${gameSettingsMain(s)}`;
  d.dataset.view = view;
  d.querySelector('[data-close]').onclick = () => d.close();
  if (focus)
    (view === 'theme'
      ? d.querySelector('input[name="theme"]:checked')
      : d.querySelector('[data-pref="theme-view"]')
    )?.focus({ preventScroll: true });
}
function openGameSettings() {
  const d = document.createElement('dialog');
  d.className = 'guide-dialog compact-game-dialog game-sheet';
  d.setAttribute('aria-labelledby', 'compact-dialog-title');
  d.addEventListener('close', () => d.remove());
  paintGameSettings(d, 'main', false);
  document.body.append(d);
  d.showModal();
  return d;
}
function focusGameControlAfterSettings() {
  ROOT.querySelector(
    '[data-pilot-action="game-settings"],[data-arcade-action="game-settings"]',
  )?.focus({ preventScroll: true });
}
function openCompactDialog(title, body) {
  const d = document.createElement('dialog');
  d.className = 'guide-dialog compact-game-dialog';
  d.setAttribute('aria-labelledby', 'compact-dialog-title');
  d.innerHTML = `<header><h2 id="compact-dialog-title">${title}</h2><button class="icon-button" aria-label="Fermer">${icon('close')}</button></header>${body}`;
  d.querySelector('header button').onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
ROOT.addEventListener('keydown', e => {
  if (e.target.matches('.instrument-badge') && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.target.click();
  }
});
