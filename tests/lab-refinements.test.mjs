import test from 'node:test';
import assert from 'node:assert/strict';
import { parentNavigation } from '../navigation-rules.js';
import { rewardFor } from '../reward-music.js';
import { melodyById } from '../melodies.js';
test('Parent navigation retains the chosen branch and never renumbers a route', () => {
  const chapter = { branch: 'guided', route: 'guided', chapter: 'z1-natural' };
  assert.deepEqual(parentNavigation(chapter), { branch: 'guided', route: 'guided', chapter: null });
  assert.deepEqual(parentNavigation(parentNavigation(chapter)), {
    branch: 'guided',
    route: null,
    chapter: null,
  });
  assert.deepEqual(parentNavigation({ branch: 'targeted' }), {
    branch: null,
    route: null,
    chapter: null,
  });
  assert.equal(parentNavigation({}), null);
  assert.deepEqual(parentNavigation({ route: 'z1', chapter: null }), {
    branch: 'targeted',
    route: null,
    chapter: null,
  });
});
test('Around the World rises C-D-E over notes 11 to 13', () => {
  assert.deepEqual(
    rewardFor(melodyById('around-world'))
      .events.slice(10, 13)
      .map(e => e.midi),
    [36, 38, 40],
  );
});
test('Feel Good Inc. keeps the score rests, tie and staccato in its original recorded key', () => {
  const r = rewardFor(melodyById('feel-good-inc'));
  assert.deepEqual(
    r.events.map(e => e.start),
    [0, 1.5, 2, 2.5, 3.5, 4.5, 8, 9.5, 10, 10.5, 11.5, 12.5],
  );
  assert.equal(r.events[5].beats, 3.5);
  assert.equal(r.totalBeats, 16);
  assert.equal(r.events[0].midi, 27);
  assert.equal(r.events[0].beats, 0.5);
  assert.equal(r.events[6].beats, 0.5);
});
