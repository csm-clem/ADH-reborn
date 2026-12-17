import test from 'node:test';
import assert from 'node:assert/strict';
import { PilotController } from '../pilot-ui.js';
import { makeProfile } from '../core.js';
import { initialState } from '../state.js';
import { initialPilotStore, questionsFor } from '../pilot.js';
import { ExerciseTutorial, TUTORIAL_KEYS, tutorialKey } from '../exercise-tutorial.js';

function setup(seen = {}) {
  const profile = makeProfile('guitar6'),
    marked = [];
  let state = { ...initialState(), profile, guidance: { seen } };
  const c = new PilotController({
    getState: () => state,
    icon: () => '',
    markGuidance: (id, fields) => marked.push([id, fields]),
    storage: {
      readPilot: () => ({ ok: true, value: initialPilotStore() }),
      savePilot: () => ({ ok: true }),
    },
  });
  const m = c.catalog.activities.find(m => m.mode === 'name' && m.kind === 'opens');
  c.session = { activity: m.id, stage: 'practice', queue: questionsFor(m), index: 0 };
  return { c, marked };
}

test('The « Nommez ! » tutorial is remembered for the whole app in guidance.seen', () => {
  const { c } = setup();
  const help = c.introduction;
  assert.ok(TUTORIAL_KEYS.includes(help.key));
  assert.ok(ExerciseTutorial.handles(help, 'practice'));
  assert.equal(setup({ ['tutorial:' + help.key]: { v: 1, at: 1 } }).c.introduction, null);
});

test('Older saves that already saw the presentation are not shown the tutorial again', () => {
  const { c } = setup();
  const key = c.introduction.key;
  c.data.seenInstructions = [key];
  assert.equal(c.introduction, null);
});

test('Ending the tutorial, read or skipped, marks it seen with how it ended', () => {
  const { c, marked } = setup();
  const help = c.introduction;
  c.startCount = () => {};
  c.host.stopAudio = () => {};
  c.tutorial = { help, key: tutorialKey(help.key), kind: 'name', replay: false, dispose() {} };
  c.endTutorial('closed');
  assert.deepEqual(marked, [['tutorial:' + help.key, { v: 1, how: 'closed' }]]);
  assert.equal(c.tutorial, null);
});

test('The tutorial demo and trial never give away the answer of the real first question', () => {
  const { c } = setup();
  const t = new ExerciseTutorial(c, { help: c.introduction }),
    real = c.session.queue[0].target;
  assert.notEqual(t.value(t.demoQ.target), t.value(real));
  assert.notEqual(t.value(t.trialQ.target), t.value(real));
});

test('The position hint appears only after two misses in a row, until the next right answer', () => {
  const { c } = setup({ 'tutorial:name': { v: 1, at: 1 }, 'tutorial:name-pitch': { v: 1, at: 1 } });
  const q = c.question,
    spot = `corde ${c.profile.tuning.length - q.target.string}`;
  const hint = () => c.render().match(/<section class="question-copy"[^]*?<\/section>/)[0];
  c.missStreak = 1;
  assert.ok(!hint().includes(spot));
  c.missStreak = 2;
  assert.ok(hint().includes(spot));
  c.missStreak = 0;
  assert.ok(!hint().includes(spot));
});
