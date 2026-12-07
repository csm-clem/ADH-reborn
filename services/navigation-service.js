import { parentNavigation } from '../navigation-rules.js';
/** Reopening a chapter provides its real ancestors once; refresh never duplicates them. */
export function initialHistoryStates(state, existing) {
  if (
    (existing?.profile === state.profile && existing.historyVersion === 1) ||
    state.screen !== 'home'
  )
    return [state];
  const chain = [state];
  let nav = state.nav || {};
  while ((nav = parentNavigation(nav)))
    chain.unshift({ ...state, nav, course: null, activity: null });
  return chain;
}
/** Browser history and presentation memory. No learning result is stored in history. */
export class NavigationController {
  constructor({ root, read, restore, window: win = globalThis.window }) {
    this.root = root;
    this.read = read;
    this.restore = restore;
    this.win = win;
    this.views = new Map();
    this.current = null;
    this.restoring = false;
    this.frame = 0;
    this.index = 0;
    this.maximum = 0;
    this.win.history.scrollRestoration = 'manual';
    this.win.addEventListener('popstate', e => {
      const state = e.state?.dftNavigation;
      if (!state) return;
      this.capture();
      this.index = state.historyIndex ?? 0;
      this.restoring = true;
      try {
        restore(state);
      } finally {
        this.restoring = false;
      }
    });
  }
  back() {
    if (this.index <= 0) return false;
    this.win.history.back();
    return true;
  }
  forward() {
    if (this.index >= this.maximum) return false;
    this.win.history.forward();
    return true;
  }
  key(s) {
    return JSON.stringify([
      s.profile,
      s.screen,
      s.nav?.branch,
      s.nav?.route,
      s.nav?.chapter,
      s.course,
      s.activity,
    ]);
  }
  capture() {
    if (!this.current) return;
    const details = [...this.root.querySelectorAll('details')].map((el, i) => ({
      key: el.dataset.memoryKey || el.id || String(i),
      open: el.open,
    }));
    const focus = this.root.contains(this.win.document.activeElement)
      ? this.win.document.activeElement
      : null;
    this.views.set(this.key(this.current), {
      scroll: this.win.scrollY,
      details,
      focus: focus?.id || null,
    });
  }
  beforeRender() {
    this.capture();
  }
  afterRender() {
    const state = this.read();
    if (!state.profile) return;
    const changed = !this.current || this.key(state) !== this.key(this.current);
    if (!this.restoring) {
      if (!this.current) {
        const states = initialHistoryStates(state, this.win.history.state?.dftNavigation);
        this.win.history.replaceState(
          {
            ...this.win.history.state,
            dftNavigation: { ...states[0], historyVersion: 1, historyIndex: 0 },
          },
          '',
        );
        this.index = 0;
        for (const s of states.slice(1)) {
          this.index++;
          this.win.history.pushState(
            { dftNavigation: { ...s, historyVersion: 1, historyIndex: this.index } },
            '',
          );
        }
        this.maximum = this.index;
      } else if (changed) {
        this.index++;
        this.maximum = this.index;
        this.win.history.pushState(
          { dftNavigation: { ...state, historyVersion: 1, historyIndex: this.index } },
          '',
        );
      }
    }
    this.current = structuredClone(state);
    const memory = this.views.get(this.key(state));
    if (memory) {
      for (const [i, el] of [...this.root.querySelectorAll('details')].entries()) {
        const item = memory.details.find(
          d => d.key === (el.dataset.memoryKey || el.id || String(i)),
        );
        if (item) el.open = item.open;
      }
    }
    const motion = this.root.dataset?.navigationMotion;
    if (motion && changed) {
      delete this.root.dataset.navigationMotion;
      if (!this.win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const node = this.root.querySelector('.content,.course-page,.pilot-game');
        node?.animate?.(
          [
            { opacity: 0.85, transform: `translateX(${motion === 'back' ? -24 : 24}px)` },
            { opacity: 1, transform: 'translateX(0)' },
          ],
          { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
      }
    }
    const restoreFocus = this.restoring;
    this.win.cancelAnimationFrame(this.frame);
    this.frame = this.win.requestAnimationFrame(() => {
      this.win.scrollTo(0, memory?.scroll || 0);
      if (restoreFocus && memory?.focus)
        this.win.document.getElementById(memory.focus)?.focus({ preventScroll: true });
      else if (changed) this.root.querySelector('#main-content')?.focus({ preventScroll: true });
    });
  }
}
