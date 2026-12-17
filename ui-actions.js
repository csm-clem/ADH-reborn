import { esc } from './html.js';
/** Labels and action names are text; body is trusted component markup. */
export function actionButton({
  action,
  attribute = 'data-action',
  label,
  body,
  variant = 'quiet-button',
  iconOnly = false,
  classes = '',
  disabled = false,
  pressed,
}) {
  if (!/^data-[a-z-]+$/.test(attribute)) throw new TypeError('Invalid action attribute');
  return `<button class="${iconOnly ? 'icon-button' : `button ${variant}`} ${classes}" ${attribute}="${esc(action)}"${label ? ` aria-label="${esc(label)}"` : ''}${pressed === undefined ? '' : ` aria-pressed="${!!pressed}"`}${disabled ? ' disabled' : ''}>${body}</button>`;
}
/**
 * Interrupteur (docs/DESIGN-SYSTEM.md, « Interrupteur ») : préférence durable des Réglages.
 * L'état est porté par aria-checked ; ON = réglage actif (par exemple son actif).
 */
export function switchControl({ id, action, attribute = 'data-action', checked, label }) {
  if (!/^data-[a-z-]+$/.test(attribute)) throw new TypeError('Invalid action attribute');
  return `<button type="button" class="switch"${id ? ` id="${esc(id)}"` : ''} role="switch" aria-checked="${!!checked}" ${attribute}="${esc(action)}"${label ? ` aria-label="${esc(label)}"` : ''}><span class="switch-thumb"></span></button>`;
}
/**
 * Choix en pastilles (docs/DESIGN-SYSTEM.md, « Choix en pastilles ») : contrôle segmenté de deux
 * à quatre options courtes et exclusives. Groupe radio : aria-checked, une seule pastille dans
 * l'ordre de tabulation, flèches pour changer (bindSegmented). Options :
 * [valeur, texte affiché, nom accessible facultatif]. La pastille blanche (.seg-thumb) glisse
 * sous l'option choisie ; data-label réserve la largeur du texte en gras.
 */
export function segmentedControl({ action, attribute = 'data-action', label, value, options }) {
  if (!/^data-[a-z-]+$/.test(attribute)) throw new TypeError('Invalid action attribute');
  return `<div class="seg" role="radiogroup" aria-label="${esc(label)}"><span class="seg-thumb" aria-hidden="true"></span>${options
    .map(
      ([v, text, name]) =>
        `<button type="button" role="radio"${/^[♯♭]+$/.test(text) ? ' class="seg-sym"' : ''} aria-checked="${v === value}" tabindex="${v === value ? 0 : -1}" ${attribute}="${esc(action)}" data-value="${esc(v)}" data-label="${esc(text)}"${name ? ` aria-label="${esc(name)}" title="${esc(name)}"` : ''}>${esc(text)}</button>`,
    )
    .join('')}</div>`;
}
/** Choisit une option d'un contrôle segmenté sans nouveau rendu : la pastille glisse. */
export function setSegmented(button) {
  for (const r of button?.parentElement?.querySelectorAll('[role="radio"]') || []) {
    r.setAttribute('aria-checked', String(r === button));
    r.tabIndex = r === button ? 0 : -1;
  }
}
/**
 * Garde le glissement de la pastille quand fn() reconstruit l'écran : chaque contrôle segmenté
 * dont le choix a changé repart de l'ancienne position (repéré par son aria-label).
 */
export function slideSegmentedAcross(root, fn) {
  const index = seg =>
    [...seg.querySelectorAll('[role="radio"]')].findIndex(
      r => r.getAttribute('aria-checked') === 'true',
    );
  const before = new Map(
    [...root.querySelectorAll('.seg[aria-label]')].map(s => [
      s.getAttribute('aria-label'),
      index(s),
    ]),
  );
  fn();
  for (const seg of root.querySelectorAll('.seg[aria-label]')) {
    const old = before.get(seg.getAttribute('aria-label')),
      thumb = seg.querySelector('.seg-thumb');
    if (old == null || old < 0 || old === index(seg) || !thumb) continue;
    thumb.style.transition = 'none';
    seg.style.setProperty('--i', old);
    void thumb.offsetWidth;
    thumb.style.transition = '';
    seg.style.removeProperty('--i');
  }
}
/**
 * Flèches dans un contrôle segmenté : l'option voisine reçoit le focus et est choisie.
 * Appui sur l'option choisie : la pastille gonfle en loupe et suit le doigt ; au relâcher, elle
 * se pose sur l'option la plus proche (un clic est alors envoyé à cette option).
 */
export function bindSegmented(doc = globalThis.document) {
  const radios = seg => [...seg.querySelectorAll('[role="radio"]:not(:disabled)')];
  const key = e => {
    swallow = null;
    const b = e.target.closest?.('.seg [role="radio"]');
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!b || !step) return;
    const items = radios(b.parentElement),
      next = items[(items.indexOf(b) + step + items.length) % items.length];
    e.preventDefault();
    next.focus();
    next.click();
  };
  let drag = null,
    swallow = null;
  const down = e => {
    swallow = null;
    const b = e.target.closest?.('.seg [role="radio"][aria-checked="true"]');
    const seg = b?.parentElement,
      thumb = seg?.querySelector('.seg-thumb');
    if (!b || b.disabled || e.button > 0 || !thumb) return;
    const items = radios(seg);
    drag = {
      seg,
      items,
      i: items.indexOf(b),
      w: thumb.offsetWidth || 1,
      x: e.clientX,
      d: 0,
      id: e.pointerId,
    };
    seg.classList.add('is-pressed');
  };
  const target = () => Math.round(drag.i + drag.d / drag.w);
  const move = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 4) return;
    // Le rail ne capture le pointeur qu'une fois le glissement commencé : un simple toucher
    // reste un clic ordinaire sur l'option (toucher la note choisie la retire, dans Explorer).
    if (!drag.moved) drag.seg.setPointerCapture?.(drag.id);
    drag.moved = true;
    drag.seg.classList.add('is-dragging');
    drag.d = Math.max(-drag.i * drag.w, Math.min((drag.items.length - 1 - drag.i) * drag.w, dx));
    drag.seg.style.setProperty('--drag', `${drag.d}px`);
    drag.items.forEach((r, k) => r.classList.toggle('is-target', k === target()));
  };
  const up = e => {
    if (!drag) return;
    const { seg, items, moved, i } = drag,
      to = target();
    seg.classList.remove('is-pressed', 'is-dragging');
    seg.style.removeProperty('--drag');
    items.forEach(r => r.classList.remove('is-target'));
    drag = null;
    if (!moved || e.type === 'pointercancel') return;
    // Après un glissement, le clic natif éventuel est ignoré ; l'option d'arrivée reçoit le sien.
    swallow = seg;
    if (to !== i) items[to]?.click();
  };
  const click = e => {
    if (!swallow || !e.isTrusted || !swallow.contains(e.target)) return;
    swallow = null;
    e.stopPropagation();
    e.preventDefault();
  };
  doc.addEventListener('keydown', key);
  doc.addEventListener('click', click, true);
  doc.addEventListener('pointerdown', down);
  doc.addEventListener('pointermove', move);
  doc.addEventListener('pointerup', up);
  doc.addEventListener('pointercancel', up);
  return () => {
    doc.removeEventListener('keydown', key);
    doc.removeEventListener('click', click, true);
    doc.removeEventListener('pointerdown', down);
    doc.removeEventListener('pointermove', move);
    doc.removeEventListener('pointerup', up);
    doc.removeEventListener('pointercancel', up);
  };
}
/** Sets a switch's state without re-rendering, so the thumb slides. */
export function setSwitch(button, checked) {
  button?.setAttribute('aria-checked', String(!!checked));
}
/**
 * La pastille d'un interrupteur suit le doigt. Au relâcher, elle se pose du côté le plus proche :
 * si l'état change, un clic est envoyé au bouton (les gestionnaires existants s'appliquent) ;
 * le clic natif qui suit un glissement est ignoré. Toucher sans glisser = clic ordinaire.
 */
export function bindSwitches(doc = globalThis.document) {
  let drag = null,
    swallow = 0,
    allow = false;
  const thumbOf = b => b.querySelector('.switch-thumb');
  const down = e => {
    const b = e.target.closest?.('.switch');
    if (!b || b.disabled || e.button > 0 || !thumbOf(b)) return;
    drag = {
      b,
      x: e.clientX,
      k: b.getBoundingClientRect().width / b.offsetWidth || 1,
      travel: b.clientWidth - 6 - thumbOf(b).offsetWidth,
      on: b.getAttribute('aria-checked') === 'true',
      moved: false,
      pos: 0,
    };
    b.classList.add('is-pressed');
    b.setPointerCapture?.(e.pointerId);
  };
  const move = e => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / drag.k;
    if (!drag.moved && Math.abs(dx) < 4) return;
    drag.moved = true;
    drag.b.classList.add('is-dragging');
    drag.pos = Math.max(0, Math.min(drag.travel, (drag.on ? drag.travel : 0) + dx));
    drag.b.style.setProperty('--drag', `${drag.pos}px`);
  };
  const up = e => {
    if (!drag) return;
    const { b, moved, pos, travel, on } = drag;
    drag = null;
    b.classList.remove('is-pressed', 'is-dragging');
    b.style.removeProperty('--drag');
    if (!moved || e.type === 'pointercancel') return;
    swallow = Date.now() + 400;
    if (pos > travel / 2 !== on) {
      allow = true;
      b.click();
      allow = false;
    }
  };
  const click = e => {
    if (allow || Date.now() > swallow || !e.target.closest?.('.switch')) return;
    swallow = 0;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  doc.addEventListener('pointerdown', down);
  doc.addEventListener('pointermove', move);
  doc.addEventListener('pointerup', up);
  doc.addEventListener('pointercancel', up);
  doc.addEventListener('click', click, true);
  return () => {
    doc.removeEventListener('pointerdown', down);
    doc.removeEventListener('pointermove', move);
    doc.removeEventListener('pointerup', up);
    doc.removeEventListener('pointercancel', up);
    doc.removeEventListener('click', click, true);
  };
}
/** A single dispatch contract, with adapters for mode-specific state machines. */
export function dispatchGameControl(
  action,
  { actions, paused = false, introduction = false, handlers },
) {
  const key = Object.keys(actions).find(k => actions[k] === action);
  if (!key) return false;
  if (introduction && ['replay', 'pause', 'resume'].includes(key)) return true;
  handlers[key]?.();
  return true;
}
export function focusGameControl(root, attribute, action) {
  const buttons = [...(root?.querySelectorAll?.(`[${attribute}="${action}"]`) || [])];
  buttons
    .find(b => !b.closest('[inert]') && b.getClientRects().length)
    ?.focus({ preventScroll: true });
}
/** Escape and focus containment obey one contract in both game modes. */
export function gameKeyboard(event, { root, active, paused, pause, resume }) {
  if (!active || event.defaultPrevented) return false;
  if (event.key === 'Escape') {
    if (
      event.target?.closest?.('input,textarea,select') ||
      root?.ownerDocument?.querySelector('dialog[open]')
    )
      return false;
    event.preventDefault();
    (paused ? resume : pause)();
    return true;
  }
  if (event.key === 'Tab' && paused) {
    const items = [
      ...(root?.querySelectorAll(
        '.game-header button,.launch-tools button,.pause-card button,.arcade-pause button',
      ) || []),
    ].filter(b => !b.disabled && !b.closest('[inert]') && b.getClientRects().length);
    if (!items.length) return false;
    const current = items.indexOf(root.ownerDocument.activeElement);
    if (event.shiftKey && current <= 0) {
      event.preventDefault();
      items.at(-1).focus();
      return true;
    }
    if (!event.shiftKey && (current === -1 || current === items.length - 1)) {
      event.preventDefault();
      items[0].focus();
      return true;
    }
  }
  return false;
}
/** Focus rings follow keyboard navigation consistently, including in the gallery. */
export function bindInputModality(doc = globalThis.document) {
  doc.documentElement.dataset.keyboard = 'false';
  const keyboard = e => {
    if (e.key === 'Tab') doc.documentElement.dataset.keyboard = 'true';
  };
  const pointer = () => (doc.documentElement.dataset.keyboard = 'false');
  // iOS Safari only paints :active (the button press) when a touch listener exists.
  const touch = () => {};
  doc.addEventListener('keydown', keyboard, true);
  doc.addEventListener('pointerdown', pointer, true);
  doc.addEventListener('touchstart', touch, { passive: true });
  const unbindSwitches = bindSwitches(doc),
    unbindSegmented = bindSegmented(doc);
  return () => {
    unbindSwitches();
    unbindSegmented();
    doc.removeEventListener('keydown', keyboard, true);
    doc.removeEventListener('pointerdown', pointer, true);
    doc.removeEventListener('touchstart', touch, { passive: true });
  };
}
