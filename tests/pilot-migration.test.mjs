import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PILOT_VERSION,
  PILOT_MIGRATIONS,
  migratePilotStore,
  validatePilotStore,
} from '../pilot.js';
import { createStorageService } from '../services/storage-service.js';
import { PILOT_KEY } from '../release.js';

// Sauvegarde réelle de version 3, figée le 17 déc. 2026 (basse 4 cordes, parcours joué).
// Ne jamais la régénérer : elle représente ce que les joueurs ont déjà sur leur appareil.
const frozen = () =>
  JSON.parse(readFileSync(new URL('./fixtures/pilot-store-v3.json', import.meta.url), 'utf8'));

test('A frozen version 3 save still loads with its progress', () => {
  const saved = frozen();
  assert.equal(saved.version, 3);
  const loaded = validatePilotStore(saved),
    [key] = Object.keys(saved.profiles);
  assert.equal(loaded.version, PILOT_VERSION);
  assert.equal(loaded.profiles[key].attempts.length, saved.profiles[key].attempts.length);
  assert.deepEqual(loaded.profiles[key].evidence.stats, saved.profiles[key].evidence.stats);
  assert.deepEqual(loaded.achievements, saved.achievements);
});

test('The storage service reads the frozen save without blocking it', () => {
  const raw = JSON.stringify(frozen()),
    items = new Map([[PILOT_KEY, raw]]),
    storage = createStorageService({
      getStorage: () => ({
        getItem: k => items.get(k) ?? null,
        setItem: (k, v) => items.set(k, v),
        get length() {
          return items.size;
        },
        key: i => [...items.keys()][i],
      }),
    }),
    read = storage.readPilot();
  assert.equal(read.ok, true);
  assert.equal(read.unreadableRaw, null);
});

test('Every version below the current one has a migration step', () => {
  for (let version = 3; version < PILOT_VERSION; version++)
    assert.equal(typeof PILOT_MIGRATIONS[version], 'function', `étape ${version} manquante`);
});

test('Migration steps run in order and stop at the target version', () => {
  const steps = {
    3: s => ({ ...s, version: 4, added: 'a' }),
    4: s => ({ ...s, version: 5, added: s.added + 'b' }),
  };
  assert.deepEqual(migratePilotStore({ version: 3 }, steps, 5), { version: 5, added: 'ab' });
  assert.deepEqual(migratePilotStore({ version: 5 }, steps, 5), { version: 5 });
  // Sans étape connue, la sauvegarde reste telle quelle : la validation la refusera sans l'effacer.
  assert.deepEqual(migratePilotStore({ version: 2 }, steps, 5), { version: 2 });
  assert.equal(migratePilotStore(null, steps, 5), null);
  assert.throws(() => migratePilotStore({ version: 3 }, { 3: s => s }, 4), /incohérente/);
});
