import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { precacheAssets, readAssets } from '../tools/assets.mjs';
const root = resolve(import.meta.dirname, '..');
test('Offline shell includes every runtime file and valid install icons', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) {
    const bytes = await readFile(resolve(root, icon.src));
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    assert.equal(bytes.readUInt32BE(16), Number(icon.sizes.split('x')[0]));
  }
  const sw = await readFile(resolve(root, 'sw.js'), 'utf8');
  const assets = readAssets(sw);
  assert.deepEqual(
    assets,
    precacheAssets(root),
    'sw.js : liste ASSETS périmée, lancer « npm run assets »',
  );
  for (const a of assets) await access(resolve(root, a === './' ? 'index.html' : a));
  for (const required of [
    './achievement-rules.js',
    './achievement-data.js',
    './achievements-ui.js',
    './achievements.css',
    './themes.js',
    './curriculum-rules.js',
    './interaction.css',
    './services/audio-service.js',
    './services/storage-service.js',
    './services/app-store.js',
    './services/platform-service.js',
    './index.html',
    './ui.css',
    './neck-view.js',
    './neck.css',
    './answer-wheel.css',
    './discovery-feedback.js',
    './tokens.css',
    './components.css',
    './progress.css',
    './progress.js',
    './app.js',
    './release.js',
    './state.js',
    './instrument-art.js',
    './learning-help.js',
    './tuning.js',
    './onboarding.js',
    './onboarding.css',
    './pilot.js',
    './pilot-ui.js',
    './pilot.css',
    './core.js',
    './results.js',
    './result-ui.js',
    './octave-music.js',
    './melodies.js',
    './result.css',
    './style.css',
    './manifest.webmanifest',
  ])
    assert.ok(assets.includes(required));
});
test('Browser and installed app consistently use the product name', async () => {
  const { APP_NAME, RELEASE } = await import('../release.js'),
    html = await readFile(resolve(root, 'index.html'), 'utf8'),
    manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  assert.ok(
    (await readFile(resolve(root, 'sw.js'), 'utf8')).includes(`const WORKER_RELEASE='${RELEASE}';`),
  );
  assert.equal(JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8')).version, RELEASE);
  assert.equal(APP_NAME, 'Daily Fretboard Trainer');
  assert.equal(manifest.name, APP_NAME);
  assert.ok(html.includes(`<title>${APP_NAME}`));
  assert.equal(manifest.background_color, '#ffffff');
});

test('Le précache se fait en deux temps : le jeu d’abord, les images lourdes ensuite', async () => {
  const sw = await readFile(resolve(root, 'sw.js'), 'utf8');
  const source = sw.match(/const DEFERRED=\/(.+?)\/;/)?.[1];
  assert.ok(source, 'sw.js : motif DEFERRED introuvable');
  const deferred = new RegExp(source),
    assets = readAssets(sw),
    later = assets.filter(path => deferred.test(path)),
    core = assets.filter(path => !deferred.test(path));
  // Le premier temps doit suffire à jouer : aucun module, style, page ni police n'est différé.
  assert.deepEqual(
    later.filter(path => !/\.(?:webp|svg)$/.test(path)),
    [],
  );
  for (const needed of ['./', './index.html', './app.js', './release.js', './ui.css'])
    assert.ok(core.includes(needed), needed + ' absent du premier temps');
  assert.ok(later.length > 50 && later.every(path => assets.includes(path)));
  const size = async list =>
    (await Promise.all(list.map(path => stat(resolve(root, path === './' ? 'index.html' : path)))))
      .map(s => s.size)
      .reduce((a, b) => a + b, 0);
  // Garde-fou de poids : le premier temps reste sous 3 Mo (2,3 Mo le 17 décembre 2026).
  assert.ok((await size(core)) < 3_000_000, 'premier temps du précache au-dessus de 3 Mo');
  // Les images différées gardent leur contrôle d'intégrité et la reprise depuis l'ancien cache.
  assert.match(sw, /for\(const path of LATER\)if\(ASSET_HASHES\[path\]\)for\(const prior of old\)/);
  assert.match(sw, /digestOf\(body\)!==ASSET_HASHES\[path\]\)throw new Error\('Fichier de version/);
});
