/**
 * Visite de l'interface (product tour) : invitation puis 5 étapes Projecteur + bulle ancrée.
 * Textes validés par Clément le 14 déc. 2026 (décisions 1A 2A 3B 4A 5A). Chaque étape vise un
 * attribut data-guide ; un élément absent fait sauter l'étape, un élément hors de l'écran est
 * amené à l'écran par défilement.
 */
export const TOUR_ID = 'tour:app';
export const TOUR_VERSION = 1;

export const TOUR_INVITATION = Object.freeze({
  title: 'Bienvenue dans Daily Fretboard Trainer 🎸',
  text: 'Une petite visite de 30 secondes pour découvrir votre terrain de jeu ?',
});
/** Textes de Clément (15 déc. 2026). Une étape peut avoir une surtitre et plusieurs sections. */
export const TOUR_STEPS = Object.freeze([
  {
    anchors: ['nav-home'],
    title: 'Parcours',
    text: 'Les leçons de zéro à héros. Laissez-vous guider ou choisissez un cours ciblé.',
  },
  {
    anchors: ['nav-arcade', 'nav-explorer'],
    requires: 'nav-explorer',
    title: 'Arcade & Explorer',
    sections: [
      ['Arcade', 'Trois vies. Le chrono tourne. Jusqu’où irez-vous ? ⚡'],
      [
        'Explorer',
        'Touchez, écoutez, explorez ! Ici, pas de chrono : laissez parler votre curiosité.',
      ],
    ],
  },
  {
    // Tant que l'onglet Explorer n'existe pas.
    anchors: ['nav-arcade'],
    unless: 'nav-explorer',
    title: 'Arcade',
    text: 'Trois vies. Le chrono tourne. Jusqu’où irez-vous ? ⚡',
  },
  {
    anchors: ['nav-stats', 'nav-achievements'],
    title: 'Progrès & Succès',
    sections: [
      [
        'Progrès',
        'Mesurez, comprenez, progressez. Analysez vos résultats pour savoir quoi travailler.',
      ],
      ['Succès', 'Un défi relevé, une carte gagnée ! À vous de compléter la collection. 🏆'],
    ],
  },
  {
    anchors: ['study'],
    title: 'Prêt à jouer ?',
    text: 'Votre prochaine séance vous attend ici. Un peu chaque jour, le manche devient plus familier.',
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

/** Motion grammar of the brand (charte, section 9), off when the system asks for less motion. */
export const TOUR_MOTION = Object.freeze({ move: 550, leave: 260, pulse: 650 });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, calm() ? 0 : ms));

/** Espace fine insécable avant ! ? : et avant un pictogramme final, pour qu'ils ne passent pas seuls à la ligne. */
const typo = t => t.replace(/ ([!?:⚡🏆🎸])/gu, '\u202f$1');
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
    layer.className = 'tour-layer is-entering';
    setTimeout(() => layer.classList.remove('is-entering'), 400);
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
    if (this.closing) return;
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
    // Charte : face à un choix, l'action souhaitée (bouton principal) à droite, l'autre à gauche.
    // Une étape à sections n'a pas de titre visible : chaque section porte le sien (encre).
    const body = `<h2 id="tour-title"${step.sections ? ' class="visually-hidden"' : ''}>${esc(typo(step.title))}</h2><div id="tour-text">${step.sections ? step.sections.map(([label, text]) => `<div class="tour-section"><h3>${esc(label)}</h3><p>${esc(typo(text))}</p></div>`).join('') : `<p>${esc(typo(step.text))}</p>`}</div>`;
    bubble.innerHTML = invite
      ? `${body}<div class="tour-actions"><button class="button secondary" data-tour="later">Plus tard</button><button class="button primary" data-tour="visit">C’est parti !</button></div>`
      : `<div class="tour-progress"><div class="tour-dots" aria-hidden="true">${this.steps.map((_, i) => `<i class="${i < this.index ? 'on' : i === this.index ? 'on now' : ''}"></i>`).join('')}</div><span class="tour-count"><span aria-hidden="true">${this.index + 1} / ${total}</span><span class="visually-hidden">Étape ${this.index + 1} sur ${total}</span></span></div>${body}<div class="tour-actions">${this.index > 0 ? '<button class="button secondary" data-tour="prev">Précédent</button>' : '<button class="text-button" data-tour="skip">Passer</button>'}<button class="button primary" data-tour="${last ? 'end' : 'next'}">${last ? 'Lancer ma séance' : 'Suivant'}</button></div>`;
    [...bubble.children].forEach((el, i) => el.style.setProperty('--i', i));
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
      bw = Math.min(400, vw - 24);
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
    if (spot.hidden) {
      // Transformation plutôt que coupure : the projector grows out of the invitation bubble.
      const b = bubble.getBoundingClientRect();
      spot.classList.add('no-move');
      Object.assign(spot.style, {
        left: b.left + 'px',
        top: b.top + 'px',
        width: b.width + 'px',
        height: b.height + 'px',
      });
      spot.hidden = false;
      spot.getBoundingClientRect();
      spot.classList.remove('no-move');
    }
    const key = `${this.index}:${Math.round(r.left)}:${Math.round(r.top)}`;
    if (key !== this.landed) {
      this.landed = key;
      clearTimeout(this.pulseTimer);
      spot.classList.remove('is-landing');
      this.pulseTimer = setTimeout(
        () => {
          spot.classList.remove('is-landing');
          spot.getBoundingClientRect();
          spot.classList.add('is-landing');
        },
        calm() ? 0 : TOUR_MOTION.move,
      );
    }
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
  /** Leaves with a short fade; « Commencer ma séance » first sends the projector onto its button. */
  async close(fields, after) {
    if (this.closing) return;
    this.closing = true;
    this.save(fields);
    const layer = this.layer;
    if (layer && !calm()) {
      const target = after && this.root.querySelector('[data-pilot-action="study-next"]');
      if (target) {
        const r = target.getBoundingClientRect(),
          spot = layer.querySelector('.tour-spot');
        layer.classList.add('is-focusing');
        Object.assign(spot.style, {
          left: r.left - 6 + 'px',
          top: r.top - 6 + 'px',
          width: r.width + 12 + 'px',
          height: r.height + 12 + 'px',
        });
        await wait(TOUR_MOTION.move);
      }
      layer.classList.add('is-leaving');
      await wait(TOUR_MOTION.leave);
    }
    this.closing = false;
    if (this.layer) {
      document.removeEventListener('keydown', this.onKey, true);
      removeEventListener('resize', this.onMove);
      removeEventListener('scroll', this.onMove, true);
      cancelAnimationFrame(this.frame);
      clearTimeout(this.pulseTimer);
      this.frame = 0;
      this.landed = null;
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
