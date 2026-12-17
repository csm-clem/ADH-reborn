import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASE_HISTORY, CHANGE_TYPES, CHANGE_ORDER, renderChangelog } from '../changelog.js';
import { RELEASE, releaseLabel } from '../release.js';
import { readFile, readdir } from 'node:fs/promises';
import { packageFiles, precacheAssets } from '../tools/assets.mjs';
test('History is unique, newest first, and every entry has a defined category and a report', async () => {
  const seen = new Set();
  let previous = null;
  for (const e of RELEASE_HISTORY) {
    assert.ok(!seen.has(e.version));
    seen.add(e.version);
    const parts = e.version.split('.').map(Number);
    while (parts.length < 3) parts.push(0);
    if (previous) {
      const diff = parts.findIndex((x, i) => x !== previous[i]);
      assert.ok(diff >= 0 && parts[diff] < previous[diff]);
    }
    previous = parts;
    assert.ok(e.items.length);
    for (const [type, text] of e.items) {
      assert.ok(CHANGE_TYPES[type]);
      assert.ok(text.length > 10);
    }
    await readFile(
      new URL(
        '../docs/CHANGES-v' + e.version.split('.').slice(0, 2).join('.') + '.md',
        import.meta.url,
      ),
      'utf8',
    );
  }
  const latest = RELEASE_HISTORY[0].version.split('.').map(Number),
    current = RELEASE.split('.').map(Number);
  while (latest.length < 3) latest.push(0);
  const differing = latest.findIndex((v, i) => v !== current[i]);
  assert.ok(differing === -1 || latest[differing] < current[differing]);
  const ledger = JSON.parse(
      await readFile(new URL('../release-ledger.json', import.meta.url), 'utf8'),
    ),
    folder = new URL('../changes/', import.meta.url),
    names = (await readdir(folder)).filter(n => n.endsWith('.json') && n !== 'release.json'),
    pending = {
      changes: await Promise.all(
        names.map(async n => ({
          id: n.slice(0, -5),
          ...JSON.parse(await readFile(new URL(n, folder), 'utf8')),
        })),
      ),
    };
  await assert.rejects(
    readFile(new URL('../pending-changes.json', import.meta.url)),
    /ENOENT/,
    'pending-changes.json est remplacé par changes/<identifiant>.json',
  );
  for (const c of pending.changes) {
    assert.match(c.id, /^[a-z0-9-]+$/);
    assert.ok(['feature', 'improvement', 'bug', 'event'].includes(c.type), c.id);
    assert.ok(typeof c.text === 'string' && c.text.trim(), c.id);
  }
  assert.deepEqual(RELEASE_HISTORY, ledger.history);
  for (const c of pending.changes.filter(c => !ledger.included_change_ids.includes(c.id)))
    assert.ok(
      !RELEASE_HISTORY.some(e => e.items.some(([, text]) => text === c.text)),
      'Unpublished intermediate work stays out of the public history',
    );
});
test('Journal offers version disclosures and a settings return, and is available offline', async () => {
  const html = renderChangelog(RELEASE);
  assert.match(html, /data-action="settings"/);
  assert.equal((html.match(/<details/g) || []).length, RELEASE_HISTORY.length);
  assert.equal((html.match(/ open>/g) || []).length, 1);
  assert.ok(packageFiles().includes('changelog.js'));
  assert.ok(precacheAssets().includes('./changelog.js'));
});

test('Live version labels always show two components', () => {
  assert.equal(releaseLabel('0.46.0'), 'v0.46');
  assert.equal(releaseLabel('v0.46'), 'v0.46');
  assert.equal(releaseLabel('0.37.0'), 'v0.37');
});

test('Each release lists events, features, improvements, then fixes', () => {
  const html = renderChangelog(RELEASE);
  for (const release of html.split('<details').slice(1)) {
    const types = [...release.matchAll(/data-change-type="(\w+)"/g)].map(m => m[1]);
    const ranks = types.map(t => CHANGE_ORDER.indexOf(t));
    assert.ok(ranks.every(r => r >= 0));
    assert.deepEqual(
      ranks,
      [...ranks].sort((a, b) => a - b),
    );
  }
  assert.match(html, /data-change-action="toggle-all"/);
  assert.doesNotMatch(html, /change-count|data-change-action="filters"/);
});
