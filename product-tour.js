/**
 * Visite de l'interface (product tour) : invitation puis 5 étapes Projecteur + bulle ancrée.
 * Textes validés par Clément le 14 déc. 2026 (décisions 1A 2A 3B 4A 5A). Chaque étape vise un
 * attribut data-guide ; un élément absent fait sauter l'étape, un élément hors de l'écran est
 * amené à l'écran par défilement.
 */
export const TOUR_ID = 'tour:app';
export const TOUR_VERSION = 1;

export const TOUR_INVITATION = Object.freeze({
  title: 'Bienvenue dans Daily Fretboard Trainer',
  text: 'Une visite de 30 secondes pour savoir où trouver chaque chose ?',
});
export const TOUR_STEPS = Object.freeze([
  {
    anchors: ['paths'],
    title: 'Les chemins',
    text: 'Niveau 0 si vous débutez complètement, Progression guidée pas à pas, ou Pratique ciblée pour une zone ou une corde.',
  },
  {
    // Variante validée le 15 déc. 2026 : dès que l'onglet Explorer existe (fil Explorer).
    anchors: ['nav-arcade', 'nav-explorer'],
    requires: 'nav-explorer',
    title: 'Arcade et Explorer',
    text: 'Arcade : des parties chronométrées avec trois vies, pour gagner en vitesse. Explorer : touchez le manche pour entendre chaque note, ou choisissez une note pour voir toutes ses positions. Rien n’y est obligatoire.',
  },
  {
    anchors: ['nav-arcade'],
    unless: 'nav-explorer',
    title: 'Arcade',
    text: 'Des parties chronométrées avec trois vies, pour gagner en vitesse. Rien n’y est obligatoire.',
  },
  {
    anchors: ['nav-stats', 'nav-achievements'],
    title: 'Progrès et Succès',
    text: 'Progrès montre la carte de votre manche, case par case. Succès réunit les cartes gagnées en relevant des défis.',
  },
  {
    anchors: ['nav-settings'],
    title: 'Réglages',
    text: 'Instrument, accordage, son et apparence. Vous pourrez revoir cette visite dans Réglages, rubrique Aide.',
  },
  {
    anchors: ['study'],
    title: 'Votre prochaine séance',
    text: 'Le plus simple : revenez ici chaque jour. L’appli choisit la séance utile pour vous.',
  },
]);

/** How many times « Plus tard » may be answered before the tour stops offering itself. */
export const TOUR_MAX_OFFERS = 2;

/**
 * Whether the invitation is due. Only a first setup records the tour as `pending`: existing
 * players have no entry and are never invited (décision 3B). « Plus tard » offers it once more,
 * on a later launch.
 */
export function tourDue(entry, { deferredThisLaunch = false } = {}) {
  if (!entry || entry.v !== TOUR_VERSION) return false;
  if (entry.how === 'pending') return true;
  return entry.how === 'later' && (entry.n || 0) < TOUR_MAX_OFFERS && !deferredThisLaunch;
}

/** The steps whose anchor exists now, in order; a missing anchor skips its step. */
export function availableSteps(hasAnchor, steps = TOUR_STEPS) {
  return steps.filter(
    step =>
      step.anchors.some(hasAnchor) &&
      (!step.requires || hasAnchor(step.requires)) &&
      (!step.unless || !hasAnchor(step.unless)),
  );
}

const visible = el => {
  if (!el || !el.getClientRects().length) return false;
  const css = getComputedStyle(el);
  return css.visibility !== 'hidden' && css.display !== 'none';
};
export function anchorRect(root, names) {
  const rects = names
    .flatMap(name => [...root.querySelectorAll(`[data-guide="${name}"]`)])
    .filter(visible)
    .map(el => el.getBoundingClientRect());
  if (!rects.length) return null;
  const left = Math.min(...rects.map(r => r.left)),
    top = Math.min(...rects.map(r => r.top)),
    right = Math.max(...rects.map(r => r.right)),
    bottom = Math.max(...rects.map(r => r.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/**
 * Where to put a bubble of size bw × bh next to `r` in a viewport vw × vh. Order: right of a
 * left column (computer), below, above, left; else a panel at the bottom of the screen.
 */
export function placeBubble(r, bw, bh, vw, vh, gap = 14, margin = 12) {
  const clampX = x => Math.max(margin, Math.min(vw - bw - margin, x)),
    clampY = y => Math.max(margin, Math.min(vh - bh - margin, y));
  if (r.right + gap + bw + margin <= vw && r.left < vw / 3 && r.width < vw / 3)
    return { side: 'right', left: r.right + gap, top: clampY(r.top + r.height / 2 - bh / 2) };
  if (r.bottom + gap + bh + margin <= vh)
    return { side: 'below', left: clampX(r.left + r.width / 2 - bw / 2), top: r.bottom + gap };
  if (r.top - gap - bh >= margin)
    return { side: 'above', left: clampX(r.left + r.width / 2 - bw / 2), top: r.top - gap - bh };
  if (r.left - gap - bw >= margin)
    return { side: 'left', left: r.left - gap - bw, top: clampY(r.top + r.height / 2 - bh / 2) };
  return { side: 'panel', left: clampX((vw - bw) / 2), top: vh - bh - margin };
}

const esc = v =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export class ProductTour {
  /**
   * @param {object} o
   * @param {HTMLElement} o.root application root, made inert during the tour
   * @param {() => object|undefined} o.entry the saved entry of the tour
   * @param {(fields: object) => void} o.save merges fields into the saved entry
   * @param {() => void} o.finish « Commencer ma séance »
   */
  constructor({ root, entry, save, finish }) {
    Object.assign(this, { root, entry, save, finish });
    this.deferredThisLaunch = false;
    this.layer = null;
  }
  get due() {
    return tourDue(this.entry(), { deferredThisLaunch: this.deferredThisLaunch });
  }
  /** Shows the invitation (or, when `direct`, the first step) and calls done() once closed. */
  show(done, { direct = false } = {}) {
    this.done = done;
    this.origin = document.activeElement;
    this.steps = availableSteps(name => !!anchorRect(this.root, [name]));
    if (!this.steps.length) return this.close({ how: 'closed' });
    const n = (this.entry()?.n || 0) + (direct ? 0 : 1);
    this.save(direct ? { how: 'started', s: 0 } : { n });
    this.index = direct ? 0 : -1;
    this.mount();
    this.render();
  }
  mount() {
    this.root.inert = true;
    const layer = (this.layer = document.createElement('div'));
    layer.className = 'tour-layer';
    layer.innerHTML =
      '<div class="tour-veil" aria-hidden="true"></div><div class="tour-spot" aria-hidden="true"></div><div class="tour-bubble" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text"></div><p class="visually-hidden" aria-live="polite" id="tour-live"></p>';
    document.body.append(layer);
    this.onKey = e => this.key(e);
    this.onMove = () => this.schedule();
    document.addEventListener('keydown', this.onKey, true);
    addEventListener('resize', this.onMove);
    addEventListener('scroll', this.onMove, true);
    layer.addEventListener('click', e => {
      const action = e.target.closest('[data-tour]')?.dataset.tour;
      if (action) this.act(action);
    });
  }
  act(action) {
    if (action === 'visit') return this.go(0);
    if (action === 'later') {
      this.deferredThisLaunch = true;
      return this.close({ how: 'later' });
    }
    if (action === 'skip') return this.close({ how: 'closed' });
    if (action === 'prev') return this.go(this.index - 1);
    if (action === 'next') return this.go(this.index + 1);
    if (action === 'end') this.close({ how: 'done' }, this.finish);
  }
  go(index) {
    this.index = Math.max(0, index);
    if (this.index >= this.steps.length) return this.close({ how: 'done' });
    this.save({ how: 'started', s: this.index + 1 });
    this.render();
  }
  key(e) {
    if (!this.layer) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.act(this.index < 0 ? 'later' : 'skip');
      return;
    }
    if (e.key !== 'Tab') return;
    const items = [...this.layer.querySelectorAll('.tour-bubble button')];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
  }
  render() {
    const bubble = this.layer.querySelector('.tour-bubble'),
      invite = this.index < 0,
      step = invite ? TOUR_INVITATION : this.steps[this.index],
      total = this.steps.length,
      last = this.index === total - 1;
    this.layer.dataset.mode = invite ? 'invite' : 'step';
    bubble.innerHTML = invite
      ? `<h2 id="tour-title">${esc(step.title)}</h2><p id="tour-text">${esc(step.text)}</p><div class="tour-actions"><button class="button primary" data-tour="visit">Visiter</button><button class="button secondary" data-tour="later">Plus tard</button></div>`
      : `<div class="tour-dots" aria-hidden="true">${this.steps.map((_, i) => `<i class="${i <= this.index ? 'on' : ''}"></i>`).join('')}</div><h2 id="tour-title">${esc(step.title)}</h2><p id="tour-text">${esc(step.text)}</p><div class="tour-actions"><span class="tour-count"><span aria-hidden="true">${this.index + 1} / ${total}</span><span class="visually-hidden">Étape ${this.index + 1} sur ${total}</span></span>${this.index > 0 ? '<button class="button secondary" data-tour="prev">Précédent</button>' : '<button class="text-button" data-tour="skip">Passer</button>'}<button class="button primary" data-tour="${last ? 'end' : 'next'}">${last ? 'Commencer ma séance' : 'Suivant'}</button></div>`;
    bubble.setAttribute(
      'aria-label',
      invite ? 'Invitation à la visite' : `Visite, étape ${this.index + 1} sur ${total}`,
    );
    this.layer.querySelector('#tour-live').textContent = invite
      ? ''
      : `Étape ${this.index + 1} sur ${total} : ${step.title}`;
    if (!invite) this.reveal(step);
    this.place();
    bubble.querySelector('.button.primary')?.focus({ preventScroll: true });
  }
  /** Brings the anchor on screen; a vanished anchor (page re-rendered) skips its step. */
  anchor(step) {
    return step.anchors
      .flatMap(name => [...this.root.querySelectorAll(`[data-guide="${name}"]`)])
      .find(visible);
  }
  reveal(step) {
    this.fitted = false;
    const el = this.anchor(step);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A target taller than half the screen shows its top; the bubble then sits below it.
    const tall = r.height > innerHeight / 2;
    el.scrollIntoView({
      block: tall ? 'start' : 'center',
      inline: 'nearest',
      behavior: reduce ? 'auto' : 'smooth',
    });
  }
  schedule() {
    if (this.frame || !this.layer) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.place();
    });
  }
  place() {
    if (!this.layer) return;
    const bubble = this.layer.querySelector('.tour-bubble'),
      spot = this.layer.querySelector('.tour-spot'),
      vw = document.documentElement.clientWidth,
      vh = innerHeight,
      bw = Math.min(380, vw - 24);
    bubble.style.width = bw + 'px';
    if (this.index < 0) {
      spot.hidden = true;
      bubble.dataset.side = 'center';
      bubble.style.left = (vw - bw) / 2 + 'px';
      bubble.style.top = Math.max(12, (vh - bubble.offsetHeight) / 2) + 'px';
      return;
    }
    const r = anchorRect(this.root, this.steps[this.index].anchors);
    if (!r) {
      // The page changed under the tour: skip this step without an error.
      this.steps.splice(this.index, 1);
      if (this.index >= this.steps.length) return this.close({ how: 'done' });
      return this.render();
    }
    const pad = 6;
    spot.hidden = false;
    Object.assign(spot.style, {
      left: r.left - pad + 'px',
      top: r.top - pad + 'px',
      width: r.width + 2 * pad + 'px',
      height: r.height + 2 * pad + 'px',
    });
    const p = placeBubble(
      { ...r, left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad },
      bw,
      bubble.offsetHeight,
      vw,
      vh,
    );
    if (p.side === 'panel' && !this.fitted && r.top - pad > 16) {
      // Short screen: bring the target to the top once, so the bubble fits below it.
      this.fitted = true;
      const el = this.anchor(this.steps[this.index]);
      if (el && getComputedStyle(el.closest('nav,aside') || el).position !== 'fixed') {
        el.style.scrollMarginTop = '20px';
        el.scrollIntoView({ block: 'start', behavior: 'auto' });
        el.style.scrollMarginTop = '';
        return this.schedule();
      }
    }
    if (p.side === 'panel') {
      // No room beside the target: the ring keeps to the part left visible above the bubble.
      const bottom = Math.min(r.bottom + pad, p.top - 8);
      spot.style.height = Math.max(24, bottom - (r.top - pad)) + 'px';
    }
    bubble.dataset.side = p.side;
    bubble.style.left = p.left + 'px';
    bubble.style.top = p.top + 'px';
  }
  close(fields, after) {
    this.save(fields);
    if (this.layer) {
      document.removeEventListener('keydown', this.onKey, true);
      removeEventListener('resize', this.onMove);
      removeEventListener('scroll', this.onMove, true);
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.layer.remove();
      this.layer = null;
    }
    this.root.inert = false;
    if (after) after();
    else if (this.origin?.isConnected) this.origin.focus({ preventScroll: true });
    const done = this.done;
    this.done = null;
    done?.();
  }
}
