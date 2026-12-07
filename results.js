/** Result calculations are scoped to one profile by the caller and one exact activity here. */
export function mean(values) {
  const a = values.filter(Number.isFinite);
  return a.length ? a.reduce((sum, n) => sum + n, 0) / a.length : null;
}
export function resultMetrics(events) {
  const first = events.filter(e => !e.retry),
    correct = first.filter(e => e.correct),
    times = correct.filter(e => !e.aids?.length && e.timingInterpretable !== false).map(e => e.ms);
  return {
    total: first.length,
    correct: correct.length,
    accuracy: first.length ? correct.length / first.length : 0,
    meanMs: mean(times),
  };
}
export function comparisonKey(session) {
  return session.activity.startsWith('review')
    ? `${session.activity}:${session.reviewSource || 'general'}:${[...new Set((session.reviewPool || []).map(p => `${p.string}:${p.fret}`))].sort().join(',')}`
    : session.taskContract
      ? `${session.activity}:${session.taskContract}`
      : session.activity;
}
const better = (a, b) =>
  a.accuracy > b.accuracy ||
  (a.accuracy === b.accuracy && a.meanMs !== null && (b.meanMs === null || a.meanMs < b.meanMs));
export function personalRecord(session, attempts) {
  const current = resultMetrics(session.events),
    key = comparisonKey(session),
    previous = attempts
      .filter(
        a =>
          a.id !== session.id &&
          a.finished === true &&
          a.activity === session.activity &&
          (a.comparisonKey || a.activity) === key,
      )
      .map(a => a.metrics || resultMetrics(a.events))
      .filter(m => m.total);
  if (!previous.length) return { kind: 'first', current, previous: null };
  const best = previous.reduce((a, b) => (better(b, a) ? b : a));
  return {
    kind:
      current.accuracy > best.accuracy
        ? 'accuracy'
        : current.accuracy === best.accuracy &&
            current.meanMs !== null &&
            best.meanMs !== null &&
            current.meanMs < best.meanMs
          ? 'speed'
          : 'none',
    current,
    previous: best,
  };
}
export function mistakeGroups(events) {
  const map = new Map();
  events.forEach((e, index) => {
    if (e.retry || e.correct) return;
    const key = `${e.mode}:${e.target.string}:${e.target.fret}:${JSON.stringify(e.firstAnswer)}`;
    if (map.has(key)) map.get(key).count++;
    else map.set(key, { ...e, index, count: 1 });
  });
  return [...map.values()];
}
