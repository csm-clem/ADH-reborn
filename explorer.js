import { miniatureNeck, layoutMiniature, bindScrollableNeck } from './neck-view.js';
import { pitchLabel, notationFor } from './core.js';
export class ExplorerController {
  constructor(host) {
    this.host = host;
    this.point = null;
  }
  render() {
    const s = this.host.state(),
      p = s.profile;
    return `<section class="explorer-page"><h1>Explorer le manche</h1><p>Toutes les cases, à votre rythme. Touchez une position pour lire sa note et l’entendre si le son est activé. Aucun score, aucune pénalité.</p><div class="explorer-neck" style="overflow-x:auto">${miniatureNeck(p, { id: 'explorer', interactive: true, scrollable: true, lastFret: 24, points: this.point ? [this.point] : [], showNames: true, notation: notationFor(s) })}</div><p role="status">${this.point ? pitchLabel(this.point.midi, notationFor(s)) + ' · corde ' + (p.tuning.length - this.point.string) + ' · ' + (this.point.fret ? 'case ' + this.point.fret : 'à vide') : 'Choisissez une position.'}</p><button class="button secondary" data-action="mute-global">${s.sound ? 'Couper' : 'Activer'} le son</button><button class="button secondary" data-action="home">Retour au parcours</button></section>`;
  }
  tap(string, fret) {
    const s = this.host.state();
    if (
      !Number.isInteger(string) ||
      !Number.isInteger(fret) ||
      string < 0 ||
      string >= s.profile.tuning.length ||
      fret < 0 ||
      fret > 24
    )
      return;
    this.point = { string, fret, midi: s.profile.tuning[string] + fret };
    this.host.play(this.point.midi);
    const focused = this.host.root
      .querySelector('.explorer-page')
      ?.contains(document.activeElement);
    const viewport = this.host.root.querySelector('.explorer-neck'),
      left = viewport?.scrollLeft || 0;
    this.host.render();
    const next = this.host.root.querySelector('.explorer-neck');
    if (next) {
      layoutMiniature(next.querySelector('svg'), s.profile);
      next.scrollLeft = left;
      if (focused)
        next
          .querySelector(`[data-lesson-string="${string}"][data-lesson-fret="${fret}"]`)
          ?.focus({ preventScroll: true });
    }
  }
  bind() {
    const root = this.host.root;
    bindScrollableNeck(root, {
      viewportSelector: '.explorer-neck',
      viewportGuard: '.explorer-page',
      hitSelector: '[data-lesson-string]',
      coordinates: e => [+e.dataset.lessonString, +e.dataset.lessonFret],
      canTap: () => this.host.active(),
      onTap: (s, f) => this.tap(s, f),
    });
    root.addEventListener('keydown', e => {
      if (!this.host.active() || !['Enter', ' '].includes(e.key)) return;
      const hit = e.target.closest('[data-lesson-string]');
      if (hit) {
        e.preventDefault();
        this.tap(+hit.dataset.lessonString, +hit.dataset.lessonFret);
      }
    });
  }
}
