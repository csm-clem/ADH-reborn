import test from 'node:test';
import assert from 'node:assert/strict';
import { GuidanceQueue, guidanceState, markSeen, forget } from '../guidance.js';
import {
  TOUR_ID,
  TOUR_VERSION,
  TOUR_STEPS,
  tourDue,
  availableSteps,
  placeBubble,
} from '../product-tour.js';
import { initialState, preferences } from '../state.js';
import { readFileSync } from 'node:fs';

test('Guidance memory keeps unknown fields and drops malformed entries', () => {
  const g = guidanceState({
    seen: {
      'tour:app': { v: 1, at: 5, how: 'later', n: 1, extra: true },
      'tip:neck': { v: 2, at: 6, n: 3, how: 'read' },
      'bad id': { v: 1, at: 1 },
      'tip:nov': { at: 1 },
      'tip:obj': { v: 1, at: 1, nested: { x: 1 } },
    },
  });
  assert.deepEqual(Object.keys(g.seen).sort(), ['tip:neck', 'tip:obj', 'tour:app']);
  assert.equal(g.seen['tour:app'].extra, true);
  assert.equal(g.seen['tip:obj'].nested, undefined);
  const next = markSeen(g, 'tip:neck', { how: 'closed' }, 9);
  assert.deepEqual(next.seen['tip:neck'], { v: 2, at: 9, n: 3, how: 'closed' });
  assert.equal(g.seen['tip:neck'].how, 'read', 'markSeen does not mutate');
  assert.deepEqual(Object.keys(forget(next, ['tip:']).seen), ['tour:app']);
});

test('The queue shows one aid at a time, tutorial before tour before tip, update after all', () => {
  const shown = [],
    closers = {};
  let idle = 0,
    allowed = false;
  const q = new GuidanceQueue({ canShow: () => allowed, onIdle: () => idle++ });
  const item = (id, kind) => ({ id, kind, show: done => (shown.push(id), (closers[id] = done)) });
  q.request(item('tip:a', 'tip'));
  q.request(item('tour:app', 'tour'));
  q.request(item('tutorial:name', 'tutorial'));
  assert.deepEqual(shown, [], 'nothing during a question');
  assert.ok(q.pending, 'an update offer must wait');
  allowed = true;
  q.pump();
  assert.deepEqual(shown, ['tutorial:name']);
  q.request(item('tip:b', 'tip'));
  assert.deepEqual(shown, ['tutorial:name'], 'one at a time');
  closers['tutorial:name']();
  closers['tutorial:name']();
  assert.deepEqual(shown, ['tutorial:name', 'tour:app']);
  closers['tour:app']();
  closers['tip:a']();
  closers['tip:b']();
  assert.equal(idle, 1, 'the update offer comes once, after the last aid');
  assert.ok(!q.pending);
});

test('The tip budget slot can hold tips back without blocking other aids', () => {
  const shown = [];
  const q = new GuidanceQueue({ budget: { tip: () => false } });
  q.request({ id: 'tip:a', kind: 'tip', show: () => shown.push('tip:a') });
  assert.deepEqual(shown, []);
  q.request({ id: 'tour:app', kind: 'tour', show: () => shown.push('tour:app') });
  assert.deepEqual(shown, ['tour:app']);
});

test('Only a first setup is invited; « Plus tard » offers the tour once more, on a later launch', () => {
  const v = TOUR_VERSION;
  assert.equal(tourDue(undefined), false, 'existing player: nothing');
  assert.equal(tourDue({ v, how: 'pending', n: 0 }), true);
  assert.equal(tourDue({ v, how: 'later', n: 1 }), true);
  assert.equal(tourDue({ v, how: 'later', n: 1 }, { deferredThisLaunch: true }), false);
  assert.equal(tourDue({ v, how: 'later', n: 2 }), false);
  for (const how of ['started', 'closed', 'done']) assert.equal(tourDue({ v, how, n: 1 }), false);
});

test('Saved settings migrate: older saves get an empty guidance memory, no tour entry', () => {
  const old = { ...initialState(), beginnerGuide: true };
  delete old.guidance;
  const state = preferences(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(state.guidance, { seen: {} });
  assert.equal(tourDue(state.guidance.seen[TOUR_ID]), false);
  const kept = preferences({
    ...initialState(),
    guidance: { seen: { [TOUR_ID]: { v: 1, at: 2, how: 'pending', n: 0 } } },
  });
  assert.equal(kept.guidance.seen[TOUR_ID].how, 'pending');
});

test('A missing anchor skips its step; the validated texts and order are kept', () => {
  assert.deepEqual(
    availableSteps(() => true).map(s => s.title),
    [
      'Les chemins',
      'Arcade et Explorer',
      'Progrès et Succès',
      'Réglages',
      'Votre prochaine séance',
    ],
  );
  assert.deepEqual(
    availableSteps(name => name !== 'nav-explorer').map(s => s.title),
    ['Les chemins', 'Arcade', 'Progrès et Succès', 'Réglages', 'Votre prochaine séance'],
  );
  const steps = availableSteps(name => name !== 'paths' && name !== 'nav-stats');
  assert.deepEqual(
    steps.map(s => s.title),
    ['Arcade et Explorer', 'Progrès et Succès', 'Réglages', 'Votre prochaine séance'],
  );
});

test('Every anchor of the tour is rendered by the app', () => {
  const sources = ['app.js', 'beta-home.js'].map(f => readFileSync(f, 'utf8')).join('');
  assert.match(sources, /data-guide="study"/);
  assert.match(sources, /data-guide="paths"/);
  assert.equal((sources.match(/data-guide="nav-\$\{page\}"/g) || []).length, 2, 'both nav bars');
});

test('The bubble never covers its target when the screen has room', () => {
  // Computer: right of the navigation column.
  assert.equal(
    placeBubble(
      { left: 20, right: 210, top: 300, bottom: 350, width: 190, height: 50 },
      380,
      180,
      1280,
      800,
    ).side,
    'right',
  );
  // Phone, bottom bar: above it.
  const nav = { left: 84, right: 158, top: 782, bottom: 842, width: 74, height: 60 };
  const p = placeBubble(nav, 366, 190, 390, 844);
  assert.equal(p.side, 'above');
  assert.ok(p.top + 190 <= nav.top);
  // No room anywhere: a panel at the bottom.
  assert.equal(
    placeBubble(
      { left: 10, right: 310, top: 10, bottom: 500, width: 300, height: 490 },
      296,
      240,
      320,
      568,
    ).side,
    'panel',
  );
});
