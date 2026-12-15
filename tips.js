/**
 * Astuces contextuelles (Guidance patterns) : Tooltip de terme à la demande, Hotspot (balise) et
 * Contextual hint (bulle automatique). Se branche sur le cœur commun guidance.js : mémoire
 * seen[id] = { v, at, n, how }, file unique (tutoriel > visite > astuce), budget des astuces.
 * Les écrans signalent des faits ; ce module décide de l'aide.
 */
import { anchorRect, placeBubble } from './product-tour.js';

/** Hypothèses de départ, à régler après le playtest (une seule table). */
export const TIP_BUDGET = Object.freeze({
  perScreen: 1,
  perSession: 3,
  gapMs: 90_000,
  quickCloseMs: 1500,
  quickStreak: 3,
  quietDays: 7,
  hotspotVisits: 3,
  optOutFrom: 3,
});

export const TIPS = Object.freeze({
  'tip:accidentals': {
    v: 1,
    form: 'hotspot',
    screen: 'pilot',
    anchor: '[data-pilot-action="game-settings"]',
    label: 'astuce sur les dièses et les bémols',
    title: 'Dièses ou bémols ?',
    text: 'Ici, dans Altérations, choisissez des noms en dièses ♯, en bémols ♭, ou les deux.',
  },
  'tip:explorer': {
    v: 1,
    form: 'hotspot',
    screen: 'home',
    // Onglet Explorer du menu principal (fourni par le fil « Améliorer le mode Explorer »).
    anchor: '[data-guide="nav-explorer"]',
    label: 'astuce sur l’onglet Explorer',
    title: 'Explorer le manche',
    text: 'Toutes les cases, sans score : touchez une position pour lire sa note et l’entendre.',
  },
  'tip:position-buttons': {
    v: 1,
    form: 'hint',
    screen: 'pilot',
    anchor: 'position-buttons',
    title: 'Le manche est petit ?',
    text: 'Touchez « Répondre avec des boutons », sous le manche.',
    action: { label: 'Afficher les boutons', selector: '[data-pilot-action="toggle-positions"]' },
  },
});

/** Termes du glossaire touchables (docs/GLOSSAIRE.md). */
export const TERMS = Object.freeze({
  'exercice-final': {
    v: 1,
    match: /exercices? finals?/i,
    title: 'Exercice final',
    text: 'Le dernier exercice d’une zone ou d’une corde. Il mélange toutes ses notes.',
  },
  recapitulatif: {
    v: 1,
    match: /récapitulatifs?/i,
    title: 'Récapitulatif',
    text: 'Un exercice qui mélange les notes de plusieurs chapitres déjà faits.',
  },
});

/**
 * Wraps the first occurrence of each glossary term of an already escaped text in a button.
 * `known(id)` says whether the term was already opened (no dotted underline then).
 */
export function termify(html, known = () => false) {
  let out = String(html);
  for (const [id, term] of Object.entries(TERMS))
    out = out.replace(
      term.match,
      m =>
        `<button type="button" class="term${known(id) ? ' is-known' : ''}" data-term="${id}" aria-haspopup="dialog">${m}</button>`,
    );
  return out;
}

/** Budget of automatic tips (hotspot or hint) for this launch. Pure, for the tests. */
export function tipAllowed(log, screen, now, { quietUntil = 0, tourRan = false } = {}) {
  if (tourRan || now < quietUntil) return false;
  if (log.length >= TIP_BUDGET.perSession) return false;
  if (log.filter(e => e.screen === screen).length >= TIP_BUDGET.perScreen) return false;
  const last = log.at(-1);
  return !last || now - last.at >= TIP_BUDGET.gapMs;
}

/** Gesture, not knowledge: a wrong tap right next to the target (one string or one fret away). */
export function nearMiss(target, tap) {
  if (!target || !tap) return false;
  const ds = Math.abs(target.string - tap.string),
    df = Math.abs(target.fret - tap.fret);
  return ds + df > 0 && ds <= 1 && df <= 1;
}

/** Whether an entry `seen[id]` still lets its tip appear. */
export function tipDue(entry, tip) {
  if (!entry || entry.v < tip.v) return true;
  if (entry.how) return false;
  return tip.form === 'hotspot' && (entry.n || 0) < TIP_BUDGET.hotspotVisits;
}

/** First-use state: an empty screen says what to do, with one button towards the first action. */
export function firstUse({ title, text, button = '', icon = '', className = '' }) {
  return `<section class="panel first-use ${className}">${icon ? `<span class="first-use-icon" aria-hidden="true">${icon}</span>` : ''}<div><h2>${title}</h2><p>${text}</p>${button}</div></section>`;
}

const esc = v =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export class TipLayer {
  /**
   * @param {object} o
   * @param {HTMLElement} o.root application root
   * @param {() => object} o.guidance current state.guidance
   * @param {(id: string, fields: object) => void} o.save merges fields into seen[id]
   * @param {() => boolean} o.enabled interrupteur « Astuces »
   * @param {() => void} o.optOut « Ne plus afficher d'astuces »
   */
  constructor({ root, guidance, save, enabled, optOut }) {
    Object.assign(this, { root, guidance, save, enabled, optOut });
    this.log = [];
    this.quickCloses = 0;
    this.tourRan = false;
    this.layer = null;
    this.current = null;
    this.onMove = () => this.schedule();
    addEventListener('resize', this.onMove);
    addEventListener('scroll', this.onMove, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.current?.open) {
        e.preventDefault();
        e.stopPropagation();
        this.closeBubble('closed');
      }
    });
    document.addEventListener(
      'click',
      e => {
        if (!this.current) return;
        if (e.target.closest('.tip-layer')) return;
        const a = this.current.tip?.anchor || '';
        const anchor = a && e.target.closest(a.startsWith('[') ? a : `[data-guide="${a}"]`);
        // The player made the gesture: the tip has become useless.
        if (anchor && this.current.tip) return this.finish('acted');
        if (this.current.open && this.current.form !== 'hint') this.closeBubble('closed');
      },
      true,
    );
  }
  entry(id) {
    return this.guidance().seen[id];
  }
  due(id) {
    const tip = TIPS[id];
    return !!tip && this.enabled() && tipDue(this.entry(id), tip);
  }
  /** Budget slot of guidance.js: may this automatic tip be shown on `screen` now? */
  allows(screen, now = Date.now()) {
    const quiet = this.entry('tip:quiet');
    return tipAllowed(this.log, screen, now, {
      quietUntil: quiet?.until || 0,
      tourRan: this.tourRan,
    });
  }
  /** Shows a hotspot or a hint through the queue; `done()` frees the queue. */
  show(id, screen, done) {
    const tip = TIPS[id];
    const el = this.anchorEl(tip.anchor);
    if (!el) return done();
    this.log.push({ id, screen, at: Date.now() });
    this.save(id, { v: tip.v, n: (this.entry(id)?.n || 0) + 1 });
    this.current = { id, tip, form: tip.form, done, open: false, screen };
    this.mount();
    if (tip.form === 'hint') this.openBubble({ live: true });
    else this.place();
  }
  /** Opens the definition of a glossary term (on demand, outside the budget). */
  term(id, button) {
    const term = TERMS[id];
    if (!term) return;
    if (this.current?.open) this.closeBubble('closed');
    const previous = this.current;
    this.current = { id: 'term:' + id, term, form: 'term', origin: button, open: false, previous };
    this.mount();
    this.openBubble({ focus: true });
    this.save('term:' + id, { v: term.v, how: 'read' });
    button.classList.add('is-known');
  }
  anchorEl(name) {
    const selector = name.startsWith('[') ? name : `[data-guide="${name}"]`;
    return [...this.root.querySelectorAll(selector)].find(el => el.getClientRects().length);
  }
  mount() {
    if (this.layer) return;
    const layer = (this.layer = document.createElement('div'));
    layer.className = 'tip-layer';
    layer.innerHTML =
      '<button type="button" class="tip-hotspot" hidden><span aria-hidden="true"></span></button><div class="tip-bubble" hidden></div><p class="visually-hidden" aria-live="polite" id="tip-live"></p>';
    document.body.append(layer);
    layer.addEventListener('click', e => {
      if (e.target.closest('.tip-hotspot')) return this.openBubble({ focus: true });
      const action = e.target.closest('[data-tip]')?.dataset.tip;
      if (action === 'ok') return this.closeBubble('read');
      if (action === 'close') return this.closeBubble('closed');
      if (action === 'off') {
        this.optOut();
        return this.closeBubble('closed');
      }
      if (action === 'act') {
        const target = this.root.querySelector(this.current.tip.action.selector);
        this.finish('acted');
        target?.click();
      }
    });
  }
  openBubble({ focus = false, live = false } = {}) {
    const c = this.current,
      info = c.term || c.tip,
      bubble = this.layer.querySelector('.tip-bubble'),
      auto = c.form === 'hint';
    c.open = true;
    c.openedAt = Date.now();
    const optOut = auto && this.log.length >= TIP_BUDGET.optOutFrom;
    bubble.className = `tip-bubble is-${c.form}`;
    bubble.setAttribute('role', focus ? 'dialog' : 'group');
    bubble.setAttribute('aria-labelledby', 'tip-title');
    bubble.innerHTML = `<button type="button" class="tip-close" data-tip="close" aria-label="Fermer">×</button>${c.form === 'term' ? '<p class="tip-kind">Terme</p>' : '<p class="tip-kind">Astuce</p>'}<h2 id="tip-title">${esc(info.title)}</h2><p>${esc(info.text)}</p><div class="tip-actions">${c.tip?.action ? `<button type="button" class="button primary compact" data-tip="act">${esc(c.tip.action.label)}</button><button type="button" class="button secondary compact" data-tip="ok">Compris</button>` : `<button type="button" class="button ${c.form === 'term' ? 'secondary' : 'primary'} compact" data-tip="ok">Compris</button>`}${optOut ? '<button type="button" class="text-button" data-tip="off">Ne plus afficher d’astuces</button>' : ''}</div>`;
    bubble.hidden = false;
    this.layer.querySelector('.tip-hotspot').hidden = true;
    if (live) this.layer.querySelector('#tip-live').textContent = `${info.title}. ${info.text}`;
    this.place();
    if (focus) bubble.querySelector('[data-tip="ok"]')?.focus({ preventScroll: true });
  }
  closeBubble(how) {
    const c = this.current;
    if (!c) return;
    if (c.form === 'term') {
      this.current = c.previous || null;
      this.layer.querySelector('.tip-bubble').hidden = true;
      if (this.current && !this.current.open) this.place();
      else if (!this.current) this.unmount();
      if (c.origin?.isConnected) c.origin.focus({ preventScroll: true });
      return;
    }
    if (c.form === 'hint' && Date.now() - c.openedAt < TIP_BUDGET.quickCloseMs) {
      if (++this.quickCloses >= TIP_BUDGET.quickStreak)
        this.save('tip:quiet', {
          v: 1,
          until: Date.now() + TIP_BUDGET.quietDays * 86_400_000,
        });
    } else this.quickCloses = 0;
    this.finish(how);
  }
  /** Ends the current tip, saves how it ended and frees the queue. */
  finish(how) {
    const c = this.current;
    if (!c) return;
    if (how) this.save(c.id, { v: c.tip.v, how });
    this.current = null;
    this.unmount();
    c.done?.();
  }
  /** After each render: the hotspot follows its anchor, or ends with its screen. */
  afterRender(screen) {
    const c = this.current;
    if (!c) return;
    if (c.form === 'term') {
      this.current = c.previous || null;
      this.unmount();
      if (this.current) this.mount();
      return this.afterRender(screen);
    }
    if (c.screen !== screen || !this.anchorEl(c.tip.anchor)) return this.finish(null);
    this.place();
  }
  unmount() {
    this.layer?.remove();
    this.layer = null;
  }
  schedule() {
    if (this.frame || !this.layer) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.place();
    });
  }
  place() {
    const c = this.current;
    if (!this.layer || !c) return;
    const el = c.form === 'term' ? c.origin : this.anchorEl(c.tip.anchor);
    if (!el?.isConnected) return;
    const r = el.getBoundingClientRect(),
      dot = this.layer.querySelector('.tip-hotspot'),
      bubble = this.layer.querySelector('.tip-bubble');
    if (c.form === 'hotspot' && !c.open) {
      dot.hidden = false;
      dot.setAttribute('aria-label', 'Nouveau : ' + c.tip.label);
      // Dot centre on the top-right of the element itself (on the rim of a round button).
      const k = el.matches('.icon-button') ? 0.854 : 1;
      dot.style.left = r.left + r.width * k - 22 + 'px';
      dot.style.top = r.top + r.height * (1 - k) - 22 + 'px';
      return;
    }
    const vw = document.documentElement.clientWidth,
      bw = Math.min(320, vw - 24);
    bubble.style.width = bw + 'px';
    const p = placeBubble(
      {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      },
      bw,
      bubble.offsetHeight,
      vw,
      innerHeight,
      12,
    );
    bubble.dataset.side = p.side;
    bubble.style.left = p.left + 'px';
    bubble.style.top = p.top + 'px';
    bubble.style.setProperty(
      '--tip-arrow-x',
      Math.max(16, Math.min(bw - 16, r.left + r.width / 2 - p.left)) + 'px',
    );
  }
}
export { anchorRect };
