import { miniatureNeck, layoutMiniature, bindScrollableNeck } from './neck-view.js';
import { pitchLabel, noteName, notationFor, fretDistance } from './core.js';
import { segmentedControl, slideSegmentedAcross } from './ui-actions.js';

const LAST_FRET = 24,
  NATURALS = [0, 2, 4, 5, 7, 9, 11],
  ALTERED = [1, 3, 6, 8, 10],
  esc = s =>
    String(s).replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );

/** Visible frets for a viewport width: 0–5 on a phone, 0–8/10 in landscape, 0–12 on a computer. */
export function explorerScale(width) {
  const shown = width < 520 ? 5 : width < 700 ? 8 : width < 1000 ? 10 : 12;
  return Math.max(400, (width - 38) / fretDistance(shown + 0.45, 1));
}
/** Every position of a pitch class, from the nut to the last fret, low to high. */
export function positionsOf(tuning, pitchClass, lastFret = LAST_FRET) {
  const out = [];
  tuning.forEach((open, string) => {
    for (let fret = 0; fret <= lastFret; fret++)
      if ((((open + fret) % 12) + 12) % 12 === pitchClass)
        out.push({ string, fret, midi: open + fret });
  });
  return out.sort((a, b) => a.midi - b.midi || b.string - a.string);
}

export class ExplorerController {
  constructor(host) {
    this.host = host;
    this.point = null;
    this.target = null;
    this.altered = false;
    this.names = false;
    this.width = 0;
    this.height = 0;
    this.scroll = 0;
  }
  reset() {
    this.point = null;
    this.target = null;
    this.altered = false;
    this.scroll = 0;
  }
  points(s) {
    if (this.target == null) return this.point ? [this.point] : [];
    const found = positionsOf(s.profile.tuning, this.target),
      low = Math.floor(found[0]?.midi / 12);
    return found.map(p => ({
      ...p,
      color: `var(--explorer-octave-${Math.min(4, Math.floor(p.midi / 12) - low + 1)})`,
      selected: this.point?.string === p.string && this.point?.fret === p.fret,
    }));
  }
  neck() {
    const s = this.host.state(),
      p = s.profile,
      notation = notationFor(s),
      points = this.points(s),
      width = this.width || Math.min(globalThis.innerWidth || 390, 1100) - 36,
      height = this.height || 200,
      lit = new Set(points.map(x => x.string + ':' + x.fret)),
      names = this.names
        ? p.tuning.flatMap((open, string) =>
            Array.from({ length: LAST_FRET + 1 }, (_, fret) => ({
              string,
              fret,
              midi: open + fret,
            })).filter(x => !lit.has(x.string + ':' + x.fret)),
          )
        : [];
    if (this.point && this.target != null && !lit.has(this.point.string + ':' + this.point.fret))
      points.push(this.point);
    return miniatureNeck(p, {
      id: 'explorer',
      interactive: true,
      scrollable: true,
      realistic: true,
      scale: explorerScale(width),
      floorWidth: 44,
      openWidth: this.names ? 46 : 18,
      lastFret: LAST_FRET,
      height,
      points,
      names,
      showNames: true,
      notation,
      label: 'Manche, de la case 0 à la case 24',
    });
  }
  /** « Où est… ? » : contrôle segmenté des 7 notes naturelles (ou des 5 altérées). */
  chips() {
    const s = this.host.state(),
      notation = notationFor(s);
    return segmentedControl({
      attribute: 'data-explorer-note',
      action: 'pick',
      label: this.altered ? 'Où est… ? Notes altérées' : 'Où est… ?',
      value: this.target == null ? null : String(this.target),
      options: (this.altered ? ALTERED : NATURALS).map(pc => [String(pc), noteName(pc, notation)]),
    });
  }
  status() {
    const s = this.host.state(),
      notation = notationFor(s),
      n = s.profile.tuning.length;
    if (this.point)
      return `<strong class="explorer-note">${esc(pitchLabel(this.point.midi, notation))}</strong><span>corde ${n - this.point.string} · ${this.point.fret ? 'case ' + this.point.fret : 'à vide'}</span>`;
    if (this.target != null) {
      const found = positionsOf(s.profile.tuning, this.target);
      return `<strong class="explorer-note">${esc(noteName(this.target, notation))}</strong><span>${found.length} positions · de ${esc(pitchLabel(found[0].midi, notation))} à ${esc(pitchLabel(found.at(-1).midi, notation))}</span>`;
    }
    return '';
  }
  render() {
    const s = this.host.state();
    return `<section class="explorer-page"><div class="explorer-head"><h1>Explorer</h1><div class="explorer-tools"><button class="button quiet-button explorer-names" data-explorer-names aria-pressed="${this.names}">Noms</button><button class="button quiet-button explorer-alt" data-explorer-alt aria-pressed="${this.altered}" aria-label="Notes altérées" title="Notes altérées">♯♭</button><button class="icon-button sound-toggle" data-action="mute-global" aria-label="${s.sound ? 'Couper le son' : 'Activer le son'}" aria-pressed="${!s.sound}">${this.host.icon(s.sound ? 'sound' : 'mute')}</button></div></div><p class="explorer-lead">Touchez une case, ou choisissez une note pour la voir partout.</p><div class="explorer-chips">${this.chips()}</div><div class="explorer-neck-frame"><div class="explorer-neck" role="region" aria-label="Manche défilable horizontalement" data-scroll-end="false">${this.neck()}</div></div><div class="explorer-out" role="status">${this.status()}</div></section>`;
  }
  /** Fits the neck to the free width and height, so the whole page stays on one screen. */
  layout() {
    const root = this.host.root,
      frame = root.querySelector('.explorer-neck-frame'),
      viewport = root.querySelector('.explorer-neck');
    if (!frame || !viewport) return;
    const section = root.querySelector('.explorer-page'),
      main = root.querySelector('#main-content'),
      nav = [...root.querySelectorAll('.mobile-nav')].find(x => x.getClientRects().length),
      screenH = globalThis.visualViewport?.height || innerHeight,
      below =
        section.getBoundingClientRect().bottom -
        frame.getBoundingClientRect().bottom +
        Math.max(
          parseFloat(getComputedStyle(main).paddingBottom || 0),
          nav ? nav.getBoundingClientRect().height : 0,
        ),
      free = screenH - frame.getBoundingClientRect().top - below - 4,
      width = Math.round(frame.clientWidth),
      height = Math.round(
        Math.max(screenH > 500 ? 150 : 120, Math.min(screenH > 700 ? 320 : 230, free)),
      );
    if (Math.abs(width - this.width) > 2 || Math.abs(height - this.height) > 2) {
      this.width = width;
      this.height = height;
      viewport.innerHTML = this.neck();
    }
    const svg = viewport.querySelector('svg');
    if (svg) layoutMiniature(svg, this.host.state().profile);
    viewport.scrollLeft = this.scroll;
    this.edges(viewport);
  }
  edges(viewport) {
    viewport.dataset.scrollEnd =
      viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2 ? 'true' : 'false';
    viewport.dataset.scrollStart = viewport.scrollLeft <= 2 ? 'true' : 'false';
  }
  /** Updates only the neck, the note row and the result: no full-page render on each touch. */
  update(focusSelector) {
    const root = this.host.root,
      viewport = root.querySelector('.explorer-neck');
    if (!viewport) return this.host.render();
    const focused = root.querySelector('.explorer-page')?.contains(document.activeElement);
    viewport.innerHTML = this.neck();
    const chips = root.querySelector('.explorer-chips');
    slideSegmentedAcross(chips, () => (chips.innerHTML = this.chips()));
    root.querySelector('[data-explorer-alt]')?.setAttribute('aria-pressed', String(this.altered));
    root.querySelector('.explorer-out').innerHTML = this.status();
    const names = root.querySelector('[data-explorer-names]');
    names?.setAttribute('aria-pressed', String(this.names));
    layoutMiniature(viewport.querySelector('svg'), this.host.state().profile);
    viewport.scrollLeft = this.scroll;
    if (focused && focusSelector) root.querySelector(focusSelector)?.focus({ preventScroll: true });
  }
  tap(string, fret) {
    const s = this.host.state();
    if (
      !Number.isInteger(string) ||
      !Number.isInteger(fret) ||
      string < 0 ||
      string >= s.profile.tuning.length ||
      fret < 0 ||
      fret > LAST_FRET
    )
      return;
    this.point = { string, fret, midi: s.profile.tuning[string] + fret };
    this.host.play(this.point.midi);
    this.update(`[data-lesson-string="${string}"][data-lesson-fret="${fret}"]`);
  }
  choose(pitchClass) {
    const s = this.host.state();
    this.point = null;
    this.target = this.target === pitchClass ? null : pitchClass;
    if (this.target != null) {
      const first = positionsOf(s.profile.tuning, this.target)[0];
      if (first) this.host.play(first.midi);
      this.reveal(first);
    }
    this.update(`[data-explorer-note][data-value="${pitchClass}"]`);
  }
  /** Brings the lowest position into view when it sits outside the visible part. */
  reveal(position) {
    const viewport = this.host.root.querySelector('.explorer-neck');
    if (!position || !viewport) return;
    const hit = viewport.querySelector(
      `[data-lesson-string="${position.string}"][data-lesson-fret="${position.fret}"]`,
    );
    if (!hit) return;
    const a = hit.getBoundingClientRect(),
      b = viewport.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right)
      this.scroll = Math.max(0, viewport.scrollLeft + a.left - b.left - 24);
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
    root.addEventListener(
      'scroll',
      e => {
        if (this.host.active() && e.target.matches?.('.explorer-neck'))
          this.scroll = e.target.scrollLeft;
      },
      true,
    );
    root.addEventListener('click', e => {
      if (!this.host.active()) return;
      const chip = e.target.closest('[data-explorer-note]');
      if (chip) return this.choose(+chip.dataset.value);
      if (e.target.closest('[data-explorer-alt]')) {
        this.altered = !this.altered;
        return this.update('[data-explorer-alt]');
      }
      if (e.target.closest('[data-explorer-names]')) {
        this.names = !this.names;
        this.update('[data-explorer-names]');
      }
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
