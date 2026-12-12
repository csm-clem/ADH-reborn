import test from 'node:test';
import assert from 'node:assert/strict';
import { makeProfile, INSTRUMENTS } from '../core.js';
import {
  pilotPlan,
  practiceActivities,
  questionsFor,
  initialPilotStore,
  validatePilotStore,
} from '../pilot.js';
import { simulatedCompletion, debugAvailable } from '../debug-mode.js';
import { ACHIEVEMENTS, achievementProgress } from '../achievement-rules.js';
import { betaEvidence } from '../beta-catalog.js';
import { PilotController } from '../pilot-ui.js';
const profile = makeProfile('guitar6'),
  plan = pilotPlan(profile),
  activities = practiceActivities(plan);
function controller() {
  const value = initialPilotStore(),
    saved = [],
    sounds = [],
    host = {
      getState: () => ({ profile, notation: 'international', sound: true }),
      storage: {
        readPilot: () => ({ value, ok: true }),
        savePilot: s => {
          saved.push(JSON.stringify(s));
          return { ok: true };
        },
      },
      stopAudio() {},
      showPilot() {},
      playNote: n => sounds.push(n),
      home() {
        host.returned = true;
      },
    };
  return { c: new PilotController(host), saved, sounds, host };
}
test('Debug fixture reaches all available achievements and every position with real evaluators', () => {
  for (const i of INSTRUMENTS) {
    const p = makeProfile(i.id),
      plan = pilotPlan(p),
      store = simulatedCompletion(p, plan),
      data = store.profiles[p.key];
    assert.equal(validatePilotStore(store).profiles[p.key].attempts.length, 100);
    for (const def of ACHIEVEMENTS.filter(d =>
      [
        'open-strings',
        'first-family',
        'clean-session',
        'first-chain',
        'personal-fluidity',
        'one-second',
        'first-sleeve',
        'three-sleeves',
      ].includes(d.id),
    ))
      assert.ok(
        store.achievements.some(a => a.id === def.id),
        i.id + ': ' + def.id,
      );
    assert.equal(
      new Set(data.attempts.flatMap(a => a.events.map(e => e.target.string + ':' + e.target.fret)))
        .size,
      p.tuning.length * 5,
    );
    assert.ok(data.attempts.every(a => a.events.every(e => e.correct)));
    assert.ok(data.seenInstructions.includes('name'));
  }
  assert.throws(() => simulatedCompletion(profile, plan, { version: '1.0.0' }));
  assert.equal(debugAvailable('1.0.0'), false);
});
test('Debug is reversible, never writes simulated data, and exports the real store', () => {
  const { c, saved } = controller();
  c.data.later = [{ mode: 'find', target: activities[0].pool[0] }];
  c.save();
  const before = JSON.stringify(c.store),
    disk = saved.at(-1);
  c.setDebug(true);
  assert.equal(c.debugActive, true);
  assert.ok(c.data.attempts.length <= 1000);
  const proof = betaEvidence(c.catalog, c.data);
  assert.ok(c.catalog.activities.every(a => proof.passed(a.id)));
  c.save();
  assert.equal(saved.at(-1), disk);
  assert.equal(JSON.stringify(c.exportData()), before);
  assert.throws(() => c.importData(initialPilotStore()));
  c.setDebug(false);
  assert.equal(JSON.stringify(c.store), before);
  assert.equal(saved.at(-1), disk);
  assert.equal(c.debugActive, false);
});
test('Exit and home both return directly, without pausing', () => {
  for (const action of ['exit', 'home']) {
    const { c, host } = controller();
    c.session = {
      activity: 'opens',
      stage: 'practice',
      queue: questionsFor(activities[0]),
      index: 0,
      events: [],
    };
    c.action(action, {});
    assert.equal(host.returned, true);
    assert.equal(c.session, null);
    assert.equal(c.paused, false);
  }
});
test('Discovery freezes after all exact positions are found, for either input route', () => {
  const { c, sounds } = controller(),
    module = activities.find(a => a.id === 'note-4');
  c.session = {
    activity: module.id,
    stage: 'discovery',
    queue: questionsFor(module),
    index: 0,
    events: [],
    explored: [],
  };
  c.data.seenInstructions = ['family-4'];
  for (const p of module.focus) c.neckTap(p.string, p.fret);
  assert.equal(c.session.discoveryDone, true);
  const state = JSON.stringify(c.session),
    count = sounds.length;
  c.neckTap(0, 1);
  c.action('position', { dataset: { string: '0', fret: '0' } });
  assert.equal(JSON.stringify(c.session), state);
  assert.equal(sounds.length, count);
  assert.match(c.positionButtons(), /button disabled data-pilot-action="position"/);
  assert.match(c.discoveryCounter(), /Toutes trouvées/);
});
test('Every achievement has bounded progress, qualified results, and no premature 100%', () => {
  const defs = Object.fromEntries(ACHIEVEMENTS.map(d => [d.id, d])),
    fixture = simulatedCompletion(profile, plan),
    attempts = fixture.profiles[profile.key].attempts;
  for (const d of ACHIEVEMENTS) {
    assert.equal(achievementProgress(d, [], plan, null).percent, 0);
    assert.equal(achievementProgress(d, attempts, plan, { id: d.id }).percent, 100);
    assert.ok(achievementProgress(d, attempts, plan, null).percent < 100);
  }
  assert.equal(
    achievementProgress(
      defs['open-strings'],
      attempts.filter(a => a.activity === 'opens'),
      plan,
      null,
    ).percent,
    50,
  );
  assert.equal(
    achievementProgress(defs['personal-fluidity'], attempts.slice(0, 1), plan, null).percent,
    50,
  );
  const a = { ...attempts[0], events: attempts[0].events.map(e => ({ ...e, ms: 2000 })) };
  assert.equal(achievementProgress(defs['one-second'], [a], plan, null).percent, 50);
  const aided = { ...a, events: a.events.map(e => ({ ...e, aids: ['open-names'] })) };
  assert.equal(achievementProgress(defs['one-second'], [aided], plan, null).percent, 0);
  const session = { activity: 'opens-find', queue: Array(24), events: Array(12) };
  assert.equal(achievementProgress(defs['first-chain'], [], plan, null, [], session).percent, 25);
});
