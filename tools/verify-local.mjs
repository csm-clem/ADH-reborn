#!/usr/bin/env node
/**
 * Vérification locale silencieuse : une ligne par étape, et seulement les
 * échecs en détail. Les journaux complets restent dans work/verify/.
 *
 *   npm run verify            vérifications de source (≈ 30 s)
 *   npm run verify -- --qa    + recettes navigateur de la CI (plusieurs minutes)
 *   npm run verify -- --qa --serial   les mêmes, un groupe après l'autre
 *   npm run verify -- --only=test,format
 *
 * La liste des recettes est lue dans .github/workflows/verify.yml (étapes
 * « Recettes : … ») : la CI reste la seule source de vérité. Chaque étape est
 * un job parallèle en CI ; ici, les groupes tournent aussi en parallèle (les
 * recettes passent surtout leur temps à attendre des animations).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const logs = join(root, 'work/verify');
mkdirSync(logs, { recursive: true });
const args = process.argv.slice(2);
const withQa = args.includes('--qa');
const serial = args.includes('--serial');
const only = args
  .find(a => a.startsWith('--only='))
  ?.slice(7)
  .split(',');
const MAX_LINES = 40;
const PINNED_CHROME = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';

const env = { ...process.env, NO_COLOR: '1', npm_config_update_notifier: 'false' };
if (!env.CHROMIUM_BIN && existsSync(PINNED_CHROME)) env.CHROMIUM_BIN = PINNED_CHROME;
// Plusieurs recettes visent /usr/bin/chromium en dur, comme la CI qui crée ce lien.
if (process.argv.includes('--qa') && !existsSync('/usr/bin/chromium') && existsSync(PINNED_CHROME))
  spawnSync('ln', ['-sf', PINNED_CHROME, '/usr/bin/chromium']);

function run(command) {
  return spawnSync('bash', ['-c', command], {
    cwd: root,
    env,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  });
}

/** Garde la partie utile d'une sortie d'échec, sans piles internes de Node. */
function excerpt(name, output) {
  let text = output;
  const failing = text.indexOf('✖ failing tests:');
  if (failing >= 0) text = text.slice(failing);
  const raw = text.split('\n');
  // Sans piles internes de Node, cadres de site-packages ni soulignements ~~~ ^^^.
  const lines = raw.filter(
    (l, i) =>
      !/\(node:internal|node:async_hooks|^npm (notice|warn)|site-packages\//.test(l) &&
      !/site-packages\//.test(raw[i - 1] || '') &&
      !/^\s*[~^]+\s*$/.test(l),
  );
  const cut = lines.length > MAX_LINES ? lines.slice(-MAX_LINES) : lines;
  const more =
    lines.length > MAX_LINES
      ? `  … ${lines.length - MAX_LINES} lignes masquées, voir work/verify/${name}.log\n`
      : '';
  return more + cut.map(l => '  ' + l).join('\n');
}

const failures = [];
const seen = new Set();
function report(name, started, result) {
  const output = (result.stdout || '') + (result.stderr || '');
  writeFileSync(join(logs, name + '.log'), output);
  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  if (result.status === 0) {
    const summary = output.match(/ℹ pass (\d+)/);
    console.log(`ok   ${name} (${seconds} s${summary ? `, ${summary[1]} tests` : ''})`);
  } else {
    failures.push(name);
    console.log(`ÉCHEC ${name} (${seconds} s, code ${result.status})\n${excerpt(name, output)}`);
  }
}
function step(name, command) {
  seen.add(name);
  if (only && !only.includes(name)) return;
  report(name, Date.now(), run(command));
}
/** Même chose sans bloquer : permet de lancer plusieurs groupes de recettes à la fois. */
function stepAsync(name, command) {
  const started = Date.now();
  return new Promise(resolve => {
    const child = spawn('bash', ['-c', command], { cwd: root, env });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', d => (stdout += d));
    child.stderr.on('data', d => (stderr += d));
    child.on('close', status => resolve(report(name, started, { status, stdout, stderr })));
  });
}

step('syntax', 'node tools/check-syntax.mjs');
step('test', 'node --test --test-reporter=spec tests/*.test.mjs');
step('environments', 'python3 tests/environments_test.py');
step('deploy-economy', 'python3 tests/deploy_economy_test.py');
step('deploy-purge', 'python3 tests/deploy_purge_test.py');
step('release-check', 'node tools/verify-release.mjs');
step('format', 'npx --yes prettier@3.10.2 --check . --log-level warn');
// Python : contrôlé si ruff est installé (pip install ruff==0.16.9) ; la CI le contrôle toujours.
if (run('python3 -m ruff --version').status === 0)
  step('format-python', 'python3 -m ruff format --check .');
else if (!only || only.includes('format-python'))
  console.log('saut format-python : ruff absent (pip install ruff==0.16.9)');

if (withQa) {
  const probe = run('python3 -c "import playwright"');
  if (probe.status !== 0) {
    console.log(
      'ÉCHEC qa : Playwright absent. Installer : pip install playwright==1.56.0 pillow==12.0.0',
    );
    process.exit(1);
  }
  const workflow = readFileSync(join(root, '.github/workflows/verify.yml'), 'utf8');
  const groups = workflow
    .split(/- name: '?Recettes :/)
    .slice(1)
    .map(part =>
      part
        .split(/\n\s+- (?:run|uses|name):/)[0]
        .split('\n')
        .map(l => l.trim())
        .filter(l => /^(?:[A-Z_]+=\S+ )*(?:python|node) tools\//.test(l)),
    )
    .filter(group => group.length);
  if (!groups.length) {
    console.log('ÉCHEC qa : liste des recettes introuvable dans verify.yml');
    process.exit(1);
  }
  step('release', 'npm run --silent release');
  const server = spawn('node', ['tools/serve.mjs'], { cwd: root, env, stdio: 'ignore' });
  try {
    let up = false;
    for (let i = 0; i < 30 && !up; i++) {
      up = run('curl -fsS -o /dev/null http://localhost:4173/').status === 0;
      if (!up) run('sleep 1');
    }
    if (!up) failures.push('serveur');
    else {
      const runGroup = async lines => {
        for (const line of lines) {
          let name = line.match(/tools\/(?:qa\/)?([\w.-]+?)\.(?:py|mjs)/)?.[1] || 'recette';
          if (seen.has(name)) name += '-qa';
          seen.add(name);
          if (only && !only.includes(name)) continue;
          await stepAsync(
            name,
            line.replace(/^python /, 'python3 ').replace(/ python /, ' python3 '),
          );
        }
      };
      if (serial) for (const group of groups) await runGroup(group);
      else await Promise.all(groups.map(runGroup));
    }
    // Comme en CI : le paquet de production est servi par le même serveur.
    step('release-production', 'npm run --silent release:production');
    step('production-smoke', 'python3 tools/qa/production-smoke.py');
  } finally {
    server.kill();
  }
}

console.log(
  failures.length ? `\n${failures.length} échec(s) : ${failures.join(', ')}` : '\nTout est vert.',
);
process.exit(failures.length ? 1 : 0);
