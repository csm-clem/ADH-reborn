import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorageService } from '../services/storage-service.js';
import { initialState } from '../state.js';
import { initialPilotStore } from '../pilot.js';
import { STATE_KEY, PILOT_KEY } from '../release.js';
function fixture() {
  const m = new Map();
  let fail = 0;
  const s = {
    get length() {
      return m.size;
    },
    key: i => [...m.keys()][i],
    getItem: k => m.get(k) ?? null,
    setItem(k, v) {
      if (fail && --fail === 0) throw Error('quota');
      m.set(k, v);
    },
    removeItem: k => m.delete(k),
  };
  return { m, service: createStorageService({ getStorage: () => s }), failAt: n => (fail = n) };
}
test('New and legacy backup envelopes restore; a future envelope never modifies existing data', () => {
  const f = fixture(),
    state = initialState(),
    pilot = initialPilotStore(),
    raw = JSON.parse(f.service.backup(state, pilot));
  assert.equal(raw.backupFormat.version, 1);
  f.service.restoreBackup(raw);
  const before = [...f.m];
  assert.throws(() =>
    f.service.restoreBackup({ ...raw, backupFormat: { name: 'DFT', version: 99 } }),
  );
  assert.deepEqual([...f.m], before);
  delete raw.backupFormat;
  f.service.restoreBackup(raw);
  assert.ok(f.m.has(PILOT_KEY));
});
test('A failure on the second restored key rolls back both settings and progress', () => {
  const f = fixture();
  f.m.set(STATE_KEY, 'old-settings');
  f.m.set(PILOT_KEY, 'old-progress');
  f.failAt(2);
  assert.throws(() =>
    f.service.restoreBackup(JSON.parse(f.service.backup(initialState(), initialPilotStore()))),
  );
  assert.equal(f.m.get(STATE_KEY), 'old-settings');
  assert.equal(f.m.get(PILOT_KEY), 'old-progress');
});
test('Migration from a versioned key keeps the original backup and protects malformed stable data', () => {
  const f = fixture(),
    key = 'fretboard-trainer:pilot:0.28.0',
    raw = JSON.stringify(initialPilotStore());
  f.m.set(key, raw);
  assert.equal(f.service.readPilot().ok, true);
  assert.equal(f.m.get(key), raw);
  f.m.set(PILOT_KEY, '{broken');
  assert.equal(f.service.readPilot().ok, false);
  assert.equal(f.service.savePilot(initialPilotStore()).ok, false);
  assert.equal(f.m.get(PILOT_KEY), '{broken');
});

test('Unreadable or future settings are protected until a valid backup is explicitly restored', () => {
  for (const raw of ['{broken', JSON.stringify({ ...initialState(), version: 999 })]) {
    const f = fixture();
    f.m.set(STATE_KEY, raw);
    f.service.readSettings();
    assert.equal(f.service.status.settings, false);
    assert.equal(f.service.saveSettings(initialState()).ok, false);
    assert.equal(f.m.get(STATE_KEY), raw);
    f.service.restoreBackup(JSON.parse(f.service.backup(initialState(), initialPilotStore())));
    assert.equal(f.service.saveSettings(initialState()).ok, true);
  }
});
