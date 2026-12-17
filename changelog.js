import { releaseLabel } from './release.js';
/** Player-facing history, curated from docs/CHANGES-v*.md. No planned features. */
export const CHANGE_TYPES = Object.freeze({
  feature: ['⭐️', 'Nouveautés'],
  improvement: ['⚙️', 'Améliorations'],
  bug: ['🐛', 'Corrections'],
  event: ['🎉', 'Événements'],
});
import { LIVE_RELEASES } from './release-history.js';
import { esc } from './html.js';
export const RELEASE_HISTORY = Object.freeze(LIVE_RELEASES.map(e => Object.freeze(e)));
/** Order inside a release: features, then improvements, then fixes. Events head the release. */
export const CHANGE_ORDER = Object.freeze(['event', 'feature', 'improvement', 'bug']);
const FILTERS = [
  ['all', 'Tout'],
  ...['event', 'feature', 'improvement', 'bug'].map(k => [k, CHANGE_TYPES[k].join(' ')]),
];
const sorted = items =>
  CHANGE_ORDER.flatMap(type => items.filter(([t]) => t === type))
    .map(
      ([type, text]) =>
        `<li data-change-type="${type}"><span aria-hidden="true">${CHANGE_TYPES[type][0]}</span><span><span class="visually-hidden">${CHANGE_TYPES[type][1]} : </span>${esc(text)}</span></li>`,
    )
    .join('');
export function renderChangelog(release) {
  return `<header class="page-heading"><div><h1>Journal des modifications</h1><p>Les changements des versions publiées en live.</p><p class="change-installed">Version installée : ${esc(release)}</p></div></header><div class="change-toolbar"><button class="button quiet-button" data-action="settings">← Retour aux paramètres</button><button class="button quiet-button compact" data-change-action="toggle-all">Tout déplier</button></div><label class="change-filters">Afficher<select data-change-filter>${FILTERS.map(([type, label]) => `<option value="${type}">${label}</option>`).join('')}</select></label><div class="change-history">${RELEASE_HISTORY.map((entry, i) => `<details class="panel change-release" ${i === 0 ? 'open' : ''}><summary><strong>${esc(releaseLabel(entry.version))}</strong><span>${esc(entry.title)}</span></summary><ul>${sorted(entry.items)}</ul></details>`).join('')}</div>`;
}

/** Delegated controls preserve native disclosure state and keyboard operation. */
export function bindChangelog(root) {
  const visible = () => [...root.querySelectorAll('.change-release')].filter(el => !el.hidden);
  const syncToggle = () => {
    const button = root.querySelector('[data-change-action="toggle-all"]');
    if (button)
      button.textContent = visible().every(el => el.open) ? 'Tout replier' : 'Tout déplier';
  };
  root.addEventListener('toggle', e => e.target.matches?.('.change-release') && syncToggle(), true);
  root.addEventListener('click', e => {
    if (e.target.closest('[data-change-action]')?.dataset.changeAction !== 'toggle-all') return;
    const open = !visible().every(el => el.open);
    for (const el of visible()) el.open = open;
    syncToggle();
  });
  // Filtre : liste « Afficher » (plus de 4 options, règle du contrôle segmenté).
  root.addEventListener('change', e => {
    if (!e.target.matches?.('[data-change-filter]')) return;
    const filter = e.target.value;
    for (const el of root.querySelectorAll('.change-release')) {
      let matches = 0;
      for (const item of el.querySelectorAll('[data-change-type]')) {
        item.hidden = filter !== 'all' && item.dataset.changeType !== filter;
        if (!item.hidden) matches++;
      }
      el.hidden = !matches;
    }
    syncToggle();
  });
}
