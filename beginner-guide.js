import { miniatureNeck } from './neck-view.js';
import { pitchLabel, notationFor } from './core.js';
const esc = v =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/** An optional visual primer, separate from the learning curriculum. */
export class BeginnerGuide {
  constructor({ getState, onDone }) {
    this.getState = getState;
    this.onDone = onDone;
    this.index = 0;
  }
  open() {
    this.close(false);
    this.index = 0;
    this.origin = document.activeElement;
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'guide-dialog';
    this.dialog.addEventListener('click', e => {
      const b = e.target.closest('[data-guide]');
      if (!b) return;
      if (b.dataset.guide === 'skip') this.close(true);
      if (b.dataset.guide === 'back') {
        this.index--;
        this.render();
      }
      if (b.dataset.guide === 'next') {
        if (this.index === 4) this.close(true);
        else {
          this.index++;
          this.render();
        }
      }
    });
    this.dialog.addEventListener('cancel', e => {
      e.preventDefault();
      this.close(true);
    });
    document.body.append(this.dialog);
    this.render();
    this.dialog.showModal();
  }
  close(done = false) {
    this.dialog?.close();
    this.dialog?.remove();
    this.dialog = null;
    if (done) {
      this.onDone();
      this.origin?.focus?.({ preventScroll: true });
    }
  }
  render() {
    const state = this.getState(),
      profile = state.profile;
    if (!profile) return;
    const n = profile.tuning.length,
      ordered = profile.tuning.every((m, i) => i === 0 || m >= profile.tuning[i - 1]),
      notation = notationFor(state),
      point = { string: 0, fret: 0, midi: profile.tuning[0] },
      pressed = { string: 0, fret: 3, midi: profile.tuning[0] + 3 },
      neck = (points = [], names = false) =>
        miniatureNeck(profile, {
          id: 'primer',
          points,
          showNames: names,
          notation,
          lesson: true,
          label: 'Schéma du manche, corde 1 en haut',
        }),
      pages = [
        [
          'Votre instrument, en dessin',
          'Une ligne = une corde.',
          neck() +
            `<div class="guide-keys"><span>En haut : corde 1${ordered ? ', la plus aiguë' : ''}</span><span>En bas : corde ${n}${ordered ? ', la plus grave' : ' · numéros physiques'}</span></div>`,
        ],
        [
          'À vide, sans appuyer',
          'Avant le sillet : la corde sonne librement.',
          neck([point], true) +
            `<div class="guide-keys"><strong>Sillet</strong><span>La barre verticale épaisse, au début du manche.</span></div>`,
        ],
        [
          'Les cases et leurs repères',
          'Les barres séparent les cases.',
          neck([{ ...pressed, color: 'var(--note-neutral)' }]) +
            `<div class="guide-keys"><span class="guide-inlay">● <b>Repère de touche</b> : aide à compter les cases.</span><span class="guide-note">● <b>Pastille</b> : la note à nommer ou à trouver.</span></div>`,
        ],
        [
          'Quel est son nom ?',
          'Regardez la pastille, puis choisissez son nom.',
          `<div class="guide-example">${neck([pressed], false)}<span class="guide-arrow" aria-hidden="true">↓</span><span class="guide-answer">${esc(pitchLabel(pressed.midi, notation))}</span></div>`,
        ],
        [
          'Où se joue cette note ?',
          'Lisez la corde. Touchez la bonne case.',
          `<div class="guide-example"><strong class="guide-answer">${esc(pitchLabel(point.midi, notation))} · corde ${n}</strong><span class="guide-arrow" aria-hidden="true">↓</span>${neck([point], true)}</div>`,
        ],
      ];
    const [title, text, visual] = pages[this.index];
    this.dialog.innerHTML = `<header class="guide-header"><span>Les bases · ${this.index + 1} / ${pages.length}</span><button class="text-button" data-guide="skip">Ignorer</button></header><section class="guide-page"><h1 tabindex="-1">${title}</h1><p>${text}</p><div class="guide-visual">${visual}</div></section><nav class="guide-navigation">${this.index ? '<button class="button secondary" data-guide="back">Précédent</button>' : '<span></span>'}<button class="button primary" data-guide="next">${this.index === 4 ? 'À moi de jouer' : 'Suivant →'}</button></nav>`;
    this.dialog.querySelector('h1')?.focus({ preventScroll: true });
  }
}
export function installGuide() {
  const d = document.createElement('dialog');
  d.className = 'guide-dialog install-guide';
  d.innerHTML =
    '<h1>Installer sur iPhone</h1><ol class="install-steps"><li><b>1</b><span>Ouvrez ce site dans <strong>Safari</strong>.</span></li><li><b>2</b><span>Touchez <strong>Partager ↑</strong> dans le menu de Safari.</span></li><li><b>3</b><span>Choisissez <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.</span></li></ol><button class="button primary">Compris</button>';
  d.querySelector('button').onclick = () => {
    d.close();
    d.remove();
  };
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
