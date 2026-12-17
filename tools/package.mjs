import { createHash } from 'node:crypto';
import { APP_NAME, RELEASE } from '../release.js';
import { mkdir, copyFile, cp, rm, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PACKAGE_FOLDERS, packageFiles, precacheAssets, writeAssets } from './assets.mjs';
const root = resolve(import.meta.dirname, '..'),
  dest = resolve(root, 'dist');
await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
// Les listes viennent de l'arborescence (tools/assets.mjs) : aucun fichier à inscrire ici.
for (const file of packageFiles(root)) await copyFile(resolve(root, file), resolve(dest, file));
for (const folder of PACKAGE_FOLDERS)
  await cp(resolve(root, folder), resolve(dest, folder), { recursive: true });
const production = process.argv.includes('--production');
if (production) {
  // Debug-only code is delimited by `// debug:start` and `// debug:end` comment lines, so the
  // removal does not depend on how the source is formatted. Fails loudly if anything remains.
  const debugBlock = /^[ \t]*\/\/ debug:start\b[^\n]*\n[\s\S]*?^[ \t]*\/\/ debug:end[^\n]*\n/gm;
  for (const [name, expected] of [
    ['app.js', 4],
    ['pilot-ui.js', 2],
  ]) {
    const source = await readFile(resolve(dest, name), 'utf8');
    const found = source.match(debugBlock)?.length ?? 0;
    if (found !== expected)
      throw new Error(`${name} : ${found} bloc(s) debug trouvé(s), ${expected} attendu(s).`);
    const stripped = source.replace(debugBlock, '').replace('${debugPanel()}', '');
    if (
      /debug:(start|end)|debugAvailable|simulatedBetaCompletion|setDebug\(active\)|debug-mode\.js/.test(
        stripped,
      )
    )
      throw new Error(`${name} : du code debug subsiste après le retrait de production.`);
    await writeFile(resolve(dest, name), stripped);
  }
  await rm(resolve(dest, 'debug-mode.js'));
  await rm(resolve(dest, 'ui-kit.html'));
  for (const name of ['component-gallery.html', 'component-gallery.js', 'component-gallery.css'])
    await rm(resolve(dest, name));
}
// La liste préchargée décrit le paquet final : sans les outils de débogage en production.
writeAssets(resolve(dest, 'sw.js'), precacheAssets(root, { production }));
const versionFolder = 'v' + RELEASE.split('.').slice(0, 2).join('.');
await writeFile(
  resolve(dest, 'LISEZ-MOI.txt'),
  `${APP_NAME} — candidat ${RELEASE}

Ce paquet de développement n’est pas une publication live.
Utiliser le workflow « Déployer un essai DFT dans le bac à sable » pour créer
une copie indépendante, numérotée et archivée sous /DFT/lab/.

La publication live se fait uniquement après l’approbation explicite d’un essai,
avec le workflow manuel de promotion. Le code testé est repris depuis son archive ;
les changements intermédiaires sont regroupés dans une seule entrée du journal live.

Les API PHP sont exclues des transferts automatiques, comme pour les versions précédentes.
`,
);
console.log('Fichiers prêts pour FTP : ' + dest);

// Fingerprints describe the exact final files, including production transformations.
{
  const file = resolve(dest, 'sw.js');
  let sw = await readFile(file, 'utf8');
  const assets = JSON.parse(sw.match(/const ASSETS=(\[[^;]+\]);/)[1].replaceAll("'", '"')),
    hashes = {};
  for (const path of assets) {
    const bytes = await readFile(resolve(dest, path === './' ? 'index.html' : path));
    hashes[path] = createHash('sha256').update(bytes).digest('hex');
  }
  sw = sw.replace(
    /const ASSET_HASHES=[^;]+;/,
    'const ASSET_HASHES=' + JSON.stringify(hashes) + ';',
  );
  await writeFile(file, sw);
}
