import { RATING_HELP } from './rating.js';
import { ExplorerController } from './explorer.js';
import { gameKeyboard, bindInputModality } from './ui-actions.js';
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
import { BeginnerGuide, installGuide } from './beginner-guide.js';
import { UpdateController } from './services/update-service.js';
import { GuidanceQueue, markSeen, forget } from './guidance.js';
import { ProductTour, TOUR_ID, TOUR_VERSION } from './product-tour.js';
import { TipLayer, TIPS } from './tips.js';
// debug:start (retiré par tools/package.mjs --production)
import { debugAvailable } from './debug-mode.js';
// debug:end
import { bugReportPanel, BugReportController, bugConfiguration } from './bug-report.js';
import { AchievementsController } from './achievements-ui.js';
import { themeChoices } from './themes.js';
import { renderView } from './dom-view.js';
import { noteName, pitchLabel, notationFor, INSTRUMENTS } from './core.js';
import { appStore } from './services/app-store.js';
import { storageService } from './services/storage-service.js';
import { audioService } from './services/audio-service.js';
import { platformService } from './services/platform-service.js';
import { APP_NAME, RELEASE, CHANNEL, BUILD_ID, DISPLAY_VERSION, releaseLabel } from './release.js';
import { PilotController } from './pilot-ui.js';
import { OnboardingController } from './onboarding.js';
const ROOT = document.querySelector('#app');
bindChangelog(ROOT);
if (CHANNEL === 'sandbox') document.title = 'DFT · Bac à sable · ' + DISPLAY_VERSION;
appStore.initialize();
audioService.configure({ getState: appStore.getState });
const { unlockAudio, stopAudio, playNote, playSequence, playArrangement } = audioService;
let screen = 'home',
  installPrompt = null,
  updates = null,
  navigation = null,
  resizeLayoutFrame = 0;
const esc = value =>
  String(value).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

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
  return `<p class="muted setting-note" data-octave-note>${pitchLabel(40, 'latin')} en Do · Ré · Mi = ${pitchLabel(40, 'international')} en C · D · E : même son, autre chiffre. Changer de notation ne change ni les sons, ni les cases, ni vos progrès.${link}</p>`;
}
// debug:start (retiré par tools/package.mjs --production)
function debugPanel() {
  if (!debugAvailable(RELEASE)) return '';
  return `<section class="panel debug-panel"><h2>Mode débug <small>· réservé à la v0</small></h2><p>${pilot.debugActive ? 'Simulation active : tous les exercices sont réussis à 100 % et tous les succès disponibles sont débloqués.' : 'Testez un parcours terminé et sa collection complète, pour cet instrument.'} Vos vrais résultats restent conservés. La simulation disparaît aussi au rechargement.</p><button class="button ${pilot.debugActive ? 'secondary' : 'quiet-button'}" data-action="debug" aria-pressed="${!!pilot.debugActive}">${pilot.debugActive ? 'Retrouver mes vrais résultats' : 'Simuler un parcours à 100 %'}</button></section>`;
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
    )}</nav><div class="sidebar-bottom"><div class="instrument-badge" role="button" tabindex="0" data-action="edit-profile" aria-label="Changer d’instrument ou d’accordage"><span class="status-dot"></span><div>${instrument}</div></div><p>Un peu chaque jour.<br>Un manche qui devient familier.</p></div></aside><div class="main-shell"><header class="topbar">${navigationHeader()}</header><main class="content ${screen === 'settings' ? 'settings-content' : ''}" id="main-content" tabindex="-1">${pilot.debugActive ? '<p class="notice debug-notice" role="status"><strong>Simulation débug</strong> · vos vrais résultats sont conservés.</p>' : ''}${!storageAvailable ? '<p class="notice" role="alert">La sauvegarde locale est indisponible. Exportez vos progrès avant de fermer.</p>' : ''}${body}</main></div><nav class="mobile-nav">${[
    ['home', 'Parcours', 'route'],
    ['arcade', 'Arcade', 'invader'],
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
    return `${version}<span class="current-section">${{ stats: 'Progrès', achievements: 'Succès', settings: 'Réglages', changelog: 'Journal des modifications', arcade: 'Arcade' }[screen] || 'Parcours'}</span>`;
  const trail = navigationTrail(pilot),
    parent = trail.at(-2);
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
  return `<div class="settings-item review-guidance"><h3>Revoir les explications</h3><fieldset><legend>Choisissez ce qui sera montré de nouveau.</legend>${[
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
    )}</fieldset><button class="button secondary" data-action="review-guidance">Revoir les explications</button><p id="review-guidance-status" role="status"></p></div>`;
}
function tipsSetting(state) {
  const on = state.tips !== false;
  // Same two-state button as the sound: pressed = tips switched off (crossed-out icon).
  return `<div class="setting-row settings-item tips-setting"><label for="setting-tips">Astuces<small>${on ? 'Activées' : 'Coupées'} · une courte bulle au bon moment, au plus trois par séance. Les termes soulignés restent toujours touchables.</small></label><button id="setting-tips" class="icon-button" data-action="toggle-tips" aria-label="${on ? 'Couper' : 'Activer'} les astuces" aria-pressed="${!on}">${icon(on ? 'tip' : 'tip-off')}</button></div>`;
}
function settings() {
  const state = appStore.getState();
  return shell(
    `<div class="page-heading"><div><h1>Réglages</h1><p>Votre instrument, votre jeu, votre confort.</p></div></div>${debugPanel()}<section class="panel"><h2>Instrument</h2><div class="profile-card"><button class="icon-button accent profile-audio" data-action="preview-tuning" aria-label="Écouter mon accordage" title="Écouter mon accordage" ${!state.sound ? 'disabled' : ''}>${icon('play')}</button><div><strong>${esc(state.profile.label)}</strong><small>${state.profile.tuning.map(n => esc(pitchLabel(n, notationFor(state)))).join(' · ')}</small></div></div><button class="text-button" data-action="edit-profile">Changer d’instrument ou d’accordage</button><p class="muted">Les résultats restent associés à chaque configuration.</p><div class="setting-row"><label for="setting-notation">Noms des notes<small>Appliqué à tout le parcours et aux résultats.</small></label><select id="setting-notation"><option value="international" ${state.notation === 'international' ? 'selected' : ''}>C · D · E</option><option value="latin" ${state.notation === 'latin' ? 'selected' : ''}>Do · Ré · Mi</option></select></div>${octaveNotationNote()}<div class="setting-row"><label for="setting-accidentals">Notes altérées<small>Change les noms affichés, sans changer les sons.</small></label><select id="setting-accidentals"><option value="sharp" ${state.accidentals === 'sharp' ? 'selected' : ''}>Dièses ♯</option><option value="flat" ${state.accidentals === 'flat' ? 'selected' : ''}>Bémols ♭</option><option value="mixed" ${state.accidentals === 'mixed' ? 'selected' : ''}>Mixte ♯♭</option></select></div><button class="text-button" data-action="accidentals-help">Dièses, bémols et mode mixte : les comprendre →</button></section><section class="panel"><h2>Jeu et son</h2><button class="button secondary" data-action="fullscreen" aria-pressed="${!!document.fullscreenElement}">${fullscreenContent()}</button><div class="setting-row"><label for="setting-sound">Son de toute l’application<small>${state.sound ? 'Activé' : 'Coupé'} · notes, démonstrations et mélodies.</small></label><button id="setting-sound" class="icon-button sound-toggle" data-action="mute-global" aria-label="${state.sound ? 'Couper' : 'Activer'} tous les sons" aria-pressed="${!state.sound}">${icon(state.sound ? 'sound' : 'mute')}</button></div><div class="setting-row"><label for="setting-voice">Son de l’instrument<small>Automatique ou choisissez votre timbre préféré.</small></label><div class="voice-controls"><select id="setting-voice">${[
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
      )}</select><button class="icon-button" data-action="preview-voice" aria-label="Écouter le son sélectionné" title="Écouter le son sélectionné" ${!state.sound ? 'disabled' : ''}>${icon('play')}</button></div></div></section><section class="panel appearance-panel" aria-label="Apparence">${themeChoices(state.theme)}</section><section class="panel settings-separated"><h2>Sauvegardes et mises à jour</h2><div class="settings-item"><h3>Mises à jour</h3><p class="version-label">${CHANNEL === 'sandbox' ? 'Bac à sable · ' + esc(DISPLAY_VERSION) : 'Version ' + releaseLabel(RELEASE)}</p>${CHANNEL === 'sandbox' ? `<p>Copie expérimentale : ses réglages et sa progression sont séparés du live.</p><details><summary>Informations techniques</summary><p>${esc(BUILD_ID)} : numéro d’archive puis empreinte du code. La version de cet essai est ${esc(DISPLAY_VERSION)}.</p></details><p><a class="button secondary" href="${esc(sandboxHistoryURL())}">Historique des essais</a></p>` : ''}</div><div class="settings-item"><h3>Journal</h3><button class="text-button" data-action="changelog">Journal des modifications →</button></div><div class="settings-item"><h3>Exporter et importer</h3><p>Vos progrès restent enregistrés sur cet appareil entre les mises à jour, même sans compte. Exportez une sauvegarde pour les garder aussi ailleurs.</p><div class="button-row"><button class="button secondary" data-action="export">${icon('download')} Exporter mes progrès</button><button class="button secondary" data-action="choose-import">${icon('upload')} Importer une sauvegarde</button><input type="file" id="import-file" accept="application/json,.json" hidden></div></div><div class="settings-item"><h3>Réinitialiser une progression</h3><p>Choisissez la configuration à remettre à zéro.</p><label class="visually-hidden" for="reset-instrument">Instrument</label><select id="reset-instrument">${INSTRUMENTS.map(i => `<option value="${i.id}" ${i.id === state.profile.instrumentId ? 'selected' : ''}>${esc(i.name)} ${i.strings} cordes</option>`).join('')}</select><label class="visually-hidden" for="reset-tuning">Accordage</label><select id="reset-tuning">${resetTuningOptions(state.profile.instrumentId)}</select><p><button class="button secondary" data-action="reset-instrument">Réinitialiser cet accordage</button></p><p id="reset-scope-hint" role="status">Seul l’accordage sélectionné sera effacé.</p></div></section><section class="panel help-panel settings-separated"><h2>Aide</h2><details class="keyboard-help settings-item"><summary>Utiliser le clavier</summary><p>Tab et Maj + Tab : passer d’un bouton à l’autre. Entrée ou Espace : choisir.</p><p>Sur le manche : flèches pour changer de corde ou de case ; Début et Fin pour les extrémités. Entrée ou Espace pour jouer.</p><p>Échap : mettre en pause ou reprendre. Dans une fenêtre : Échap pour fermer.</p></details><div class="settings-item"><button class="button secondary" data-action="beginner-guide">Comprendre le manche et le jeu</button></div>${tipsSetting(state)}${reviewGuidancePanel()}${bugReportPanel().replace('<section class="panel bug-report-entry">', '<div class="bug-report-entry settings-item">').replace('<h2>Un problème ?</h2>', '<h3>Un problème ?</h3>').replace('</section>', '</div>')}<div class="settings-item"><h3>Installer ${esc(APP_NAME)}</h3><p>Lancez le jeu depuis votre écran d’accueil. Après le chargement complet, vous pouvez jouer sans connexion.</p><div id="pwa-state" class="notice">${navigator.serviceWorker?.controller ? 'Les fichiers du jeu sont disponibles hors ligne.' : 'Préparation du mode hors ligne… Une connexion est nécessaire au premier chargement.'}</div>${installPrompt ? '<button class="button primary" data-action="install">Installer l’application</button>' : '<button class="button secondary" data-action="install-help">Installer sur iPhone · Comment faire ?</button>'}</div></section>`,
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
      const svg = ROOT.querySelector('.explorer-neck svg');
      if (svg) layoutMiniature(svg, state.profile);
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
  if (!button) return;
  e.preventDefault();
  switch (button.dataset.action) {
    case 'accidentals-help':
      setScreen('accidentals-help');
      break;
    case 'explorer':
      stopAudio();
      explorer.point = null;
      setScreen('explorer');
      break;
    case 'arcade':
      if (pilot.debugActive) pilot.setDebug(false);
      stopAudio();
      setScreen('arcade');
      arcade.open();
      break;
    case 'mute-global':
      setSound(!state.sound);
      render();
      document.querySelector('#setting-sound')?.focus({ preventScroll: true });
      break;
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
    case 'beginner-guide':
      beginner.open();
      break;
    case 'review-guidance':
      reviewGuidance();
      break;
    case 'toggle-tips':
      appStore.update({ tips: appStore.getState().tips === false });
      render();
      document.querySelector('#setting-tips')?.focus({ preventScroll: true });
      break;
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
    if (!appStore.getState().beginnerGuide) beginner.open();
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
        : ['home', 'stats', 'achievements', 'settings', 'changelog', 'arcade'].includes(s.screen)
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
bindNeckKeyboard(ROOT);
bindProgress(ROOT);
onboarding.bind(ROOT);
pilot.bind(ROOT);
courses.bind(ROOT);
achievements.bind(ROOT);
render();

const beginner = new BeginnerGuide({
  getState: appStore.getState,
  onDone: () => {
    appStore.update({ beginnerGuide: true });
    offerTour();
    updates.offer();
  },
});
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
    wasPaused = controller.paused;
  controller.pause();
  const s = appStore.getState();
  const d = openCompactDialog(
    'Réglages',
    `<div class="compact-settings"><button class="button quiet-button sound-toggle" data-pref="sound" aria-pressed="${!s.sound}">${icon(s.sound ? 'sound' : 'mute')} Son ${s.sound ? 'activé' : 'coupé'}</button><button class="button quiet-button" data-pref="fullscreen">${icon('fullscreen')} Plein écran</button><label>Altérations<select data-pref="accidentals"><option value="sharp">Dièses ♯</option><option value="flat">Bémols ♭</option><option value="mixed">Mixte ♯♭</option></select></label><label>Notes<select data-pref="notation"><option value="international">C · D · E</option><option value="latin">Do · Ré · Mi</option></select></label><label>Thème<select data-pref="theme">${[
      ['light', 'Clair'],
      ['dark', 'Sombre'],
      ['system', 'Système'],
      ['accessible', 'Contraste'],
      ['paper', 'Papier'],
    ]
      .map(([v, l]) => `<option value="${v}">${l}</option>`)
      .join('')}</select></label></div>`,
  );
  for (const key of ['accidentals', 'notation', 'theme'])
    d.querySelector(`[data-pref="${key}"]`).value = s[key];
  d.addEventListener('change', e => {
    const key = e.target.dataset.pref;
    if (!['accidentals', 'notation', 'theme'].includes(key)) return;
    appStore.update({ [key]: e.target.value });
    if (key === 'theme') platformService.setTheme(e.target.value);
    controller === arcade ? arcade.show() : pilot.emit();
  });
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-pref]');
    if (b?.dataset.pref === 'fullscreen') toggleFullscreen();
    if (b?.dataset.pref === 'sound') {
      setSound(!appStore.getState().sound);
      const muted = !appStore.getState().sound;
      b.setAttribute('aria-pressed', String(muted));
      b.innerHTML = `${icon(muted ? 'mute' : 'sound')} Son ${muted ? 'coupé' : 'activé'}`;
      controller === arcade ? arcade.show() : pilot.emit();
    }
  });
  d.addEventListener('close', () => {
    if (!wasPaused) {
      controller === arcade ? arcade.resume() : pilot.resumePause();
    }
    focusGameControlAfterSettings();
  });
});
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
