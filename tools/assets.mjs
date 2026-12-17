/**
 * Source unique des listes de fichiers : ce que le paquet contient et ce que le service worker
 * précharge. Les deux se déduisent de l'arborescence ; ajouter un module ne demande aucune
 * inscription. `npm run assets` réécrit la liste ASSETS de sw.js, un test vérifie qu'elle est à jour.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
/** Dossiers copiés tels quels dans le paquet. */
export const PACKAGE_FOLDERS = [
  'achievement-finishes',
  'achievement-art',
  'icons',
  'fonts',
  'instruments',
  'services',
  'api',
];
const ROOT_EXTENSIONS = new Set(['.js', '.css', '.html', '.webmanifest']),
  ROOT_DATA = new Set(['update.json', 'release-ledger.json']),
  // Jamais préchargés : la réparation et le manifeste de mise à jour doivent venir du réseau.
  NETWORK_ONLY = new Set(['repair.html', 'repair.js', 'update.json', 'sw.js']),
  PRECACHED_FOLDERS = [
    'achievement-finishes',
    'achievement-art',
    'fonts',
    'instruments',
    'services',
  ],
  // Les icônes lab-* et live-* sont posées par tools/environments.py selon l'environnement.
  PRECACHED_ICONS = ['icon-192.png', 'icon-512.png', 'icon.svg', 'maskable-512.png'],
  DEBUG_ONLY = /^(debug-mode\.js|ui-kit\.html|component-gallery\.(html|js|css))$/;

const filesIn = (root, folder) =>
  readdirSync(resolve(root, folder), { recursive: true, withFileTypes: true })
    .filter(e => e.isFile())
    .map(e =>
      resolve(e.parentPath, e.name)
        .slice(resolve(root).length + 1)
        .replaceAll('\\', '/'),
    )
    .sort();

/** Fichiers de la racine publiés dans le paquet, triés. */
export function packageFiles(root = ROOT) {
  return readdirSync(root)
    .filter(
      name =>
        statSync(resolve(root, name)).isFile() &&
        (ROOT_EXTENSIONS.has(extname(name)) || ROOT_DATA.has(name)),
    )
    .sort();
}
/** Chemins préchargés par le service worker, triés, `./` en tête. */
export function precacheAssets(root = ROOT, { production = false } = {}) {
  const paths = [
    ...packageFiles(root).filter(name => !NETWORK_ONLY.has(name)),
    ...PRECACHED_FOLDERS.flatMap(folder => filesIn(root, folder)).filter(p => !p.endsWith('.txt')),
    ...PRECACHED_ICONS.map(name => 'icons/' + name),
  ]
    .filter(path => !production || !DEBUG_ONLY.test(path))
    .sort();
  return ['./', ...paths.map(path => './' + path)];
}
/** Texte de la déclaration ASSETS : un chemin par ligne, pour des fusions git sans conflit. */
export const assetsLiteral = assets =>
  'const ASSETS=[\n' + assets.map(path => `'${path}'`).join(',\n') + '\n];';
const ASSETS_PATTERN = /const ASSETS=\[[^;]*\];/;
export function readAssets(source) {
  return JSON.parse(source.match(/const ASSETS=(\[[^;]*\]);/)[1].replaceAll("'", '"'));
}
export function writeAssets(file, assets) {
  const source = readFileSync(file, 'utf8');
  if (!ASSETS_PATTERN.test(source)) throw new Error('Liste ASSETS introuvable dans ' + file);
  writeFileSync(
    file,
    source.replace(ASSETS_PATTERN, () => assetsLiteral(assets)),
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const assets = precacheAssets();
  writeAssets(resolve(ROOT, 'sw.js'), assets);
  console.log(`sw.js : ${assets.length} ressources préchargées.`);
}
