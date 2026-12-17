import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageService } from '../services/storage-service.js';
import { initialState, loadState } from '../state.js';
import { PILOT_KEY, STATE_KEY } from '../release.js';
import { makeProfile } from '../core.js';
import { initialPilotStore, pilotPlan, practiceActivities, questionsFor } from '../pilot.js';
import { achievementContext } from '../achievement-rules.js';
import { simulatedCompletion } from '../debug-mode.js';
import { newerVersion, updateTarget } from '../services/update-service.js';
import { renderNote, instrumentVoice } from '../sound.js';
import { rewardFor } from '../reward-music.js';
import { melodiesForPlan, melodyById } from '../melodies.js';
import { PilotController } from '../pilot-ui.js';
const profile = makeProfile('guitar6'),
  plan = pilotPlan(profile);
class Memory {
  constructor(entries = {}) {
    this.m = new Map(Object.entries(entries));
  }
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i];
  }
  getItem(k) {
    return this.m.get(k) ?? null;
  }
  setItem(k, v) {
    this.m.set(k, v);
  }
  removeItem(k) {
    this.m.delete(k);
  }
}
test('A real complete v0.22 store migrates without losing attempts, achievements or its legacy backup', () => {
  const old = simulatedCompletion(profile, plan),
    raw = JSON.stringify(old),
    disk = new Memory({
      'fretboard-trainer:pilot:0.22.0': raw,
      [STATE_KEY]: JSON.stringify({ ...initialState(), epoch: '0.22.0', profile }),
    });
  loadState(disk);
  assert.equal(disk.getItem('fretboard-trainer:pilot:0.22.0'), raw);
  const storage = createStorageService({ getStorage: () => disk }),
    r = storage.readPilot();
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, old);
  assert.deepEqual(JSON.parse(disk.getItem(PILOT_KEY)), old);
  const saved = JSON.stringify(r.value);
  disk.setItem('fretboard-trainer:pilot:0.99.0', JSON.stringify(initialPilotStore()));
  assert.equal(JSON.stringify(storage.readPilot().value), saved);
  assert.equal(
    storage.parseBackup({ ...initialState(), epoch: '0.22.0', pilotBackup: old }).settings.epoch,
    'stable',
  );
});
test('Unreadable old data stays protected and a failed migration cannot silently start a new save', () => {
  for (const quota of [false, true]) {
    const raw = quota ? JSON.stringify(initialPilotStore()) : 'bad-json',
      disk = new Memory({ 'fretboard-trainer:pilot:0.22.0': raw });
    if (quota)
      disk.setItem = () => {
        throw Error('quota');
      };
    const storage = createStorageService({ getStorage: () => disk }),
      r = storage.readPilot();
    assert.equal(r.ok, false);
    assert.equal(r.unreadableRaw, raw);
    assert.equal(storage.savePilot(initialPilotStore()).ok, false);
    assert.equal(disk.getItem('fretboard-trainer:pilot:0.22.0'), raw);
  }
});
test('Success challenge resumes the missing activity, including strict and family criteria', () => {
  const attempts = simulatedCompletion(profile, plan).profiles[profile.key].attempts;
  const next = (id, subset) =>
    achievementContext({ profile, data: { attempts: subset } }).definitions.find(d => d.id === id)
      .target.id;
  assert.equal(
    next(
      'open-strings',
      attempts.filter(a => a.activity === 'opens'),
    ),
    'opens-find',
  );
  const completed = ['note-4', 'note-4-find', 'mix-4'];
  assert.equal(
    next(
      'first-family',
      attempts.filter(a => completed.includes(a.activity)),
    ),
    'note-4-discover',
  );
  const natural = plan.order.filter(n => [0, 2, 4, 5, 7, 9, 11].includes(n)).at(-1);
  assert.equal(
    next(
      'natural-map',
      attempts.filter(a => a.activity === 'mix-' + natural),
    ),
    'mix-' + natural + '-find',
  );
});
test('Update manifests cannot redirect to another origin or a non-newer version', () => {
  assert.ok(newerVersion('0.24.0', '0.23.0'));
  assert.ok(newerVersion('0.100.0', '0.99.0'));
  assert.ok(!newerVersion('0.22.0', '0.23.0'));
  assert.ok(!newerVersion('0.23.0', '0.23.0'));
  for (const url of ['https://evil.test/', 'javascript:alert(1)', '//evil.test/app/'])
    assert.equal(
      updateTarget(
        { version: '0.24.0', url },
        'https://media.test/adh/latest.json',
        'https://media.test/adh/v0.23/',
        '0.23.0',
      ),
      null,
    );
  assert.equal(
    updateTarget(
      { version: '0.24.0', url: './v0.24/' },
      'https://media.test/adh/latest.json',
      'https://media.test/adh/v0.23/',
      '0.23.0',
    ).url,
    'https://media.test/adh/v0.24/',
  );
});
test('Background pause preserves active audio, while an explicit pause still stops it', () => {
  for (const keepAudio of [true, false]) {
    let stopped = 0;
    const host = {
      getState: () => ({ ...initialState(), profile }),
      storage: {
        readPilot: () => ({ ok: true, value: initialPilotStore() }),
        savePilot: () => ({ ok: true }),
      },
      stopAudio: () => stopped++,
      showPilot() {},
    };
    const c = new PilotController(host),
      m = practiceActivities(plan)[0];
    c.session = { activity: m.id, stage: 'practice', index: 0, queue: questionsFor(m), events: [] };
    c.data.seenInstructions = ['name', 'name-pitch', 'find'];
    c.pause({ keepAudio });
    assert.equal(c.paused, true);
    assert.equal(stopped, keepAudio ? 0 : 1);
  }
});
test('Distorted guitar is selectable and finite, but source riffs retain their original timbre and register', () => {
  assert.equal(instrumentVoice('guitar6', 'lespaul'), 'lespaul');
  assert.equal(instrumentVoice('guitar6', 'guitar-driven'), 'lespaul');
  const samples = renderNote('lespaul', 45, 8000, 0.1);
  assert.equal(samples.length, 800);
  assert.ok(samples.every(v => Number.isFinite(v) && Math.abs(v) < 1));
  assert.ok(samples.some(v => Math.abs(v) > 0.1));
  for (const id of ['smoke-water', 'iron-man', 'seven-nation'])
    assert.ok(rewardFor(melodyById(id, 12)).events.every(e => e.voice === 'lespaul'));
  assert.equal(rewardFor(melodyById('higher-ground', 24)).events[0].midi, 28);
  assert.equal(rewardFor(melodyById('my-sharona')).events[0].midi, 31);
  const assigned = melodiesForPlan(plan);
  assert.equal(assigned.get('note-7-find').id, 'my-sharona');
  assert.ok(
    ![...assigned.values()].some(m =>
      ['twinkle', 'cuckoo', 'frere', 'thunderstruck'].includes(m.id),
    ),
  );
});
import { createAudioService } from '../services/audio-service.js';
test('Safari audio requests playback routing and resumes inside the initial gesture before async work', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    session = { type: 'auto' },
    calls = [],
    param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { audioSession: session },
  });
  let release;
  const ctx = {
    state: 'suspended',
    sampleRate: 8000,
    currentTime: 0,
    destination: {},
    resume() {
      calls.push('resume');
      return new Promise(
        r =>
          (release = () => {
            this.state = 'running';
            r();
          }),
      );
    },
    createBuffer: (_, n) => ({ length: n, copyToChannel() {} }),
    createBufferSource: () => ({
      connect() {},
      disconnect() {},
      start(t) {
        calls.push(t === 0 ? 'primed' : 'note');
      },
      stop() {},
    }),
    createGain: () => ({ connect() {}, gain: param() }),
    createBiquadFilter: () => ({ connect() {}, frequency: param(), Q: param() }),
  };
  try {
    const engine = createAudioService({
        getState: () => ({ ...initialState(), profile }),
        createContext: () => ctx,
      }),
      pending = engine.playNote(40);
    assert.equal(session.type, 'playback');
    assert.deepEqual(calls, ['resume', 'primed']);
    release();
    await pending;
    assert.equal(calls.length, 3);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else delete globalThis.navigator;
  }
});
