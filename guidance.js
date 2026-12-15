/**
 * Cœur commun des aides (visite, astuces, tutoriels) : mémoire versionnée et file unique.
 * Cœur minimal posé par la visite de l'interface ; les fils « astuces » et « tutoriel avant
 * exercice » l'étendent. Règles : une aide à la fois, tutoriel > visite > astuce, rien pendant
 * une question, la mise à jour passe après tout guidage.
 */
export const GUIDANCE_PRIORITY = Object.freeze({ tutorial: 3, tour: 2, tip: 1 });
const ID = /^(tour|tip|tutorial|term):[a-z0-9-]{1,40}$/;
const MAX_ENTRIES = 512;

export const emptyGuidance = () => ({ seen: {} });

/** Validates a saved `guidance` value. Unknown fields of an entry are kept (n, how, …). */
export function guidanceState(value) {
  const out = emptyGuidance();
  const seen = value && typeof value === 'object' ? value.seen : null;
  if (!seen || typeof seen !== 'object' || Array.isArray(seen)) return out;
  for (const [id, entry] of Object.entries(seen).slice(0, MAX_ENTRIES)) {
    if (!ID.test(id) || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    if (!Number.isFinite(entry.v) || !Number.isFinite(entry.at)) continue;
    const kept = {};
    for (const [k, v] of Object.entries(entry))
      if (/^[a-z]{1,12}$/i.test(k) && ['number', 'string', 'boolean'].includes(typeof v))
        kept[k] = typeof v === 'string' ? v.slice(0, 40) : v;
    out.seen[id] = kept;
  }
  return out;
}

/** Returns a new guidance value where `id` merges `fields` into its entry (unknown fields kept). */
export function markSeen(guidance, id, fields, now = Date.now()) {
  const g = guidanceState(guidance);
  g.seen[id] = { ...(g.seen[id] || {}), at: now, ...fields };
  return g;
}

/** Forgets every entry whose id starts with one of `prefixes` (e.g. 'tour:', 'tip:'). */
export function forget(guidance, prefixes) {
  const g = guidanceState(guidance);
  for (const id of Object.keys(g.seen)) if (prefixes.some(p => id.startsWith(p))) delete g.seen[id];
  return g;
}

/**
 * One aid at a time. `canShow()` says whether the screen allows any aid now (no question, no
 * dialog). Each request is `{ id, kind, show(done) }`; `show` must call `done()` when the aid
 * closes. `budget.tip(request)` is the slot where the « astuces » thread will plug its budget.
 */
export class GuidanceQueue {
  constructor({ canShow = () => true, onIdle = () => {}, budget = {} } = {}) {
    this.canShow = canShow;
    this.onIdle = onIdle;
    this.budget = { tip: () => true, ...budget };
    this.waiting = new Map();
    this.active = null;
  }
  get busy() {
    return !!this.active;
  }
  /** True when an aid is shown or waiting: an update offer must wait. */
  get pending() {
    return !!this.active || this.waiting.size > 0;
  }
  request(item) {
    if (!GUIDANCE_PRIORITY[item.kind]) throw new Error('Aide inconnue : ' + item.kind);
    if (this.active?.id === item.id) return;
    this.waiting.set(item.id, item);
    this.pump();
  }
  cancel(id) {
    this.waiting.delete(id);
  }
  pump() {
    if (this.active || !this.waiting.size) return false;
    // A request may carry its own `when()` (a tip during a question); otherwise canShow().
    const next = [...this.waiting.values()]
      .filter(r => (r.when ? r.when() : this.canShow()))
      .filter(r => r.kind !== 'tip' || this.budget.tip(r))
      .sort((a, b) => GUIDANCE_PRIORITY[b.kind] - GUIDANCE_PRIORITY[a.kind])[0];
    if (!next) return false;
    this.waiting.delete(next.id);
    this.active = next;
    let closed = false;
    next.show(() => {
      if (closed) return;
      closed = true;
      this.active = null;
      if (!this.pump() && !this.pending) this.onIdle();
    });
    return true;
  }
}
