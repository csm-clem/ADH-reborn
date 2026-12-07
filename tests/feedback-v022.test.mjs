import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BugReportController, bugReportPanel } from '../bug-report.js';
import { rewardFor } from '../reward-music.js';
import { melodyById, MELODIES, melodiesForPlan } from '../melodies.js';
import { createAudioService } from '../services/audio-service.js';
import { makeProfile, INSTRUMENTS } from '../core.js';
test('Feedback stays in-app and no browser source contains a recipient or mailto link', async () => {
  const panel = bugReportPanel();
  assert.match(panel, /data-action="report-bug"/);
  assert.ok(!panel.includes('textarea'));
  const c = new BugReportController({ getConfiguration: () => ({}) });
  c.configuration = {};
  c.description = '<script>alert(1)</script>';
  assert.match(c.render(), /&lt;script&gt;/);
  const script = await readFile(new URL('../bug-report.js', import.meta.url), 'utf8');
  assert.ok(!script.includes('clement@'));
  assert.ok(!script.includes('mailto:'));
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /includes\('\/api\/'\)\)return/);
});
test('Listening rewards restore the source key and register, independently of training transposition', () => {
  for (const m of MELODIES) {
    const original = rewardFor(melodyById(m.id, 0)),
      shifted = rewardFor(melodyById(m.id, -3));
    if (!original) continue;
    assert.equal(original.registerShift, 0);
    assert.equal(shifted.registerShift, 0);
    const a = original.events.filter(e => e.velocity === 1),
      b = shifted.events.filter(e => e.velocity === 1);
    assert.deepEqual(
      b.map(e => e.midi),
      a.map(e => e.midi),
      m.id,
    );
  }
  assert.equal(rewardFor(melodyById('higher-ground', 12)).events[0].midi, 28);
  assert.equal(rewardFor(melodyById('my-sharona', -3)).events[0].midi, 31);
});
test('Reference tempi and the documented Daft Punk intro are preserved', () => {
  for (const [id, bpm] of [
    ['singing-rain', 204],
    ['christmas-song', 80],
    ['rainbow', 156],
    ['trek', 144],
    ['bride', 216],
    ['seven-nation', 120],
    ['iron-man', 76],
    ['entertainer', 92],
  ])
    assert.equal(rewardFor(melodyById(id)).step, 60 / bpm, id);
  const lead = rewardFor(melodyById('around-world')).events;
  assert.equal(lead.length, 23);
  assert.equal(lead[0].midi, 33);
  assert.deepEqual(
    lead.slice(-7).map(e => e.midi),
    [42, 40, 38, 36, 35, 33, 31],
  );
  assert.equal(lead[6].start, 4);
  assert.equal(lead.at(-1).start + lead.at(-1).beats, 15.5);
});

test('Timed sequences finish synthesis before scheduling and held notes get a long enough buffer', async () => {
  let now = 0;
  const sources = [],
    buffers = [],
    param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }),
    context = {
      state: 'running',
      sampleRate: 8000,
      get currentTime() {
        return now;
      },
      destination: {},
      resume: async () => {},
      createBuffer(_, n) {
        now += 0.1;
        buffers.push(n);
        return { length: n, copyToChannel() {} };
      },
      createBufferSource() {
        const s = {
          connect() {},
          disconnect() {},
          start(t) {
            this.when = t;
            this.createdAt = now;
          },
          stop(t) {
            this.stopped = t;
          },
        };
        sources.push(s);
        return s;
      },
      createGain: () => ({ connect() {}, disconnect() {}, gain: param() }),
      createBiquadFilter: () => ({ connect() {}, disconnect() {}, frequency: param(), Q: param() }),
    };
  const audio = createAudioService({
    getState: () => ({ sound: true, voice: 'guitar-clean', profile: makeProfile('guitar6') }),
    createContext: () => context,
    yieldFrame: () => Promise.resolve(),
  });
  await audio.playSequence(
    [
      { midi: 40, beats: 6 },
      { midi: 47, beats: 1 },
      { midi: 40, beats: 1 },
    ],
    { step: 0.5 },
  );
  assert.ok(sources.every(s => s.when >= s.createdAt));
  assert.equal(sources[1].when - sources[0].when, 3);
  assert.ok(sources[0].buffer.length >= 2.975 * 8000);
  assert.equal(sources[0].buffer, sources[2].buffer);
  assert.equal(buffers.length, 2);
});

import { pilotPlan } from '../pilot.js';
test('For every instrument and custom tuning, training uses the source prefix and listening independently restores the source MIDI', () => {
  for (const profile of [
    ...INSTRUMENTS.map(i => makeProfile(i.id)),
    makeProfile('guitar6', 'D2 A2 D3 G3 A3 D4'),
    makeProfile('guitar7', 'B1 F#2 B2 E3 A3 C#4 F#4'),
  ])
    for (const [id, m] of melodiesForPlan(pilotPlan(profile))) {
      const lead = rewardFor(m).events.filter(e => e.velocity === 1);
      for (let i = 0; i < m.sequence.length; i++) {
        assert.equal(
          lead[i].midi + m.shift,
          m.sequence[i].midi,
          profile.label + ': ' + id + ' pitch ' + i,
        );
        assert.equal(lead[i].midi + m.shift, m.events[i].midi);
        assert.equal(lead[i].beats, m.events[i].beats);
      }
    }
});
