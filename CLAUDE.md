# CLAUDE.md — carte du dépôt DFT (Daily Fretboard Trainer)

Règles métier et décisions de Clément : voir `AGENTS.md`, importé ci-dessous. Ce fichier-ci ne
contient que la carte, les commandes et les pièges. **Il est relu à chaque tour : le garder sous
150 lignes, mettre des renvois plutôt que du contenu, et le corriger dans toute PR qui rend un de
ses faits faux.**

@AGENTS.md

## Économie de lecture (à lire avant d'explorer)

- Commencer par cette carte, puis `grep -n` ciblé et `sed -n 'A,Bp'` ; ne pas lister ni lire des
  dossiers entiers.
- Ne jamais lire en entier : `instruments/*.svg` (≈ 430 Ko chacun, chemins d'une ligne),
  `release-history.js` (une ligne de 24 Ko), `beta.css` (lignes jusqu'à 5 400 car.),
  `pilot-ui.js` (81 Ko), `release-ledger.json`, `card-assets-manifest.json`,
  `tests/fixtures/*.zip`, `docs/GDD-DFT.md` (66 Ko, lire par section).
- Toujours exclure des recherches : `docs/audits`, `docs/beta-v0.24`,
  `achievement-art/raster`, `tests/visual`, `work/`, `dist*/`, `downloads/`. Exemple :
  `grep -rn --exclude-dir={docs,work,dist,dist-sandbox,achievement-art,tests} motif .`
- Images : regarder une capture précise et petite (viewport, pas `fullPage`), jamais un dossier.
  Les captures CI vont dans `work/`.
- Tests : `npm test` est concis (points + échecs). `npm run verify` résume tout en une ligne par
  étape. N'utiliser `npm run test:verbose` que pour déboguer un test précis :
  `node --test --test-name-pattern="motif" tests/fichier.test.mjs`.

## Architecture

PWA statique sans dépendance d'exécution ni bundler : modules ES servis tels quels, `index.html`
charge `app.js`. Hors ligne via `sw.js`, en deux temps : le jeu (`CORE`) à l'installation, puis les
images lourdes (`LATER` : `achievement-art/raster`, `instruments`) en fond. Aucun `node_modules` requis.

| Fichier(s) | Rôle |
| --- | --- |
| `app.js` | Point d'entrée : instancie les contrôleurs, branche navigation et services |
| `core.js` | Règles musicales pures (notes, octaves `octaveNumber()`, instruments) |
| `state.js` | Forme des préférences sauvegardées (lecture tolérante, `version: 1`) |
| `services/*.js` | Store, stockage, audio, navigation, plateforme, mises à jour |
| `pilot.js` / `pilot-ui.js` | Activités d'entraînement : logique / interface (le plus gros fichier). Format de la progression : `PILOT_VERSION`, étapes dans `PILOT_MIGRATIONS` |
| `html.js` | `esc()`, seul échappement HTML : l'importer, ne pas le recopier |
| `typography.js` | Aucun mot orphelin : insécables posées sur tout le DOM rendu (`installTypography`, `renderView`) ; ne pas en mettre à la main dans les chaînes |
| `beta-catalog.js`, `beta-courses.js`, `beta-home.js`, `course-ui.js` | Parcours, chapitres, accueil, leçons (Niveau 0 facultatif = route `beginner`, `BEGINNER_CHAPTERS`) |
| `curriculum-rules.js`, `learning-evidence.js`, `mastery.js`, `progress.js` | Progression et preuves d'apprentissage |
| `anatomy-engine.js` (moteur), `anatomy-<id>.js` (données), `anatomy-instruments.js` (registre), `instrument-*.js`, `instruments/` | Visite animée de l'instrument (voir `docs/ANIMATIONS.md`) |
| `neck-view.js`, `answer-wheel.js`, `tuning.js` | Manche, roue de réponse, accordages |
| `arcade-rules.js` / `arcade-ui.js`, `trajectory.js` | Mode Arcade |
| `achievement-*.js`, `achievements-ui.js` | Succès et cartes à collectionner |
| `sound.js`, `octave-music.js`, `melodies.js`, `reward-music.js` | Synthèse et passages musicaux |
| `onboarding.js`, `beginner-guide.js` | Premier lancement ; guide d'installation iPhone (`installGuide`) |
| `guidance.js`, `product-tour.js`, `tips.js`, `exercise-tutorial.js` | Cœur commun des aides (mémoire `state.guidance.seen`, file unique) ; visite de l'interface (ancres `data-guide`) ; astuces contextuelles, termes touchables, états vides ; tutoriel avant chaque geste (Nommez, Retrouvez, mélodie, mélange, encart de découverte ; `tutorial:<clé>`) |
| `debug-mode.js`, `bug-report.js`, `api/bug-report.php` | Mode débug (reste en live jusqu'à la V1), signalement |
| `release.js`, `release-history.js`, `sw.js` | Réécrits par le packaging : ne pas formater, ne pas éditer à la main |
| `tools/assets.mjs` | Listes du paquet et du précache, déduites de l'arborescence. Après ajout ou retrait d'un fichier publié : `npm run assets` (réécrit `ASSETS` de `sw.js`, un test le vérifie) |
| `changes/` | Changements non publiés : un fichier `<identifiant>.json` par thème, `release.json` pour la release visée, `historique/` pour regrouper le texte de versions publiées (voir `changes/README.md`) |
| `*.css` | `ui.css` déclare les couches (`tokens, base, components, pages, overlays`) : toute feuille s'y importe, aucune n'est liée dans `index.html`. `tokens.css` (variables), `components.css` (états des boutons, source unique), un CSS par écran |
| `tests/*.test.mjs` | Tests Node (`node:test`), ~330 |
| `tests/*_test.py` | `environments_test.py`, `deploy_economy_test.py`, `deploy_purge_test.py` |
| `tools/qa/*.py` | Recettes Playwright (52, toutes en CI ; répartition dans `tools/qa/README.md`) |
| `tools/package.mjs`, `tools/release.mjs`, `tools/environments.py` | Paquet, release, essais lab |
| `tools/deploy/` | FTPS o2switch (`ftps.py`, `tls_chain.py`) |
| `tools/anatomy/` | Dessins d'anatomie : vectorisation (`<id>.py`, `lib.py`, `parts.py`), rastérisation (`raster.py`), page de validation |
| `docs/` | Docs de référence : `ECRITURE.md`, `GLOSSAIRE.md`, `DESIGN-SYSTEM.md`, `ANIMATIONS.md`, `ENVIRONNEMENTS.md`. Le reste est historique |

Moteur d'animation et anatomie des instruments : se référer à `docs/ANIMATIONS.md` (source unique).
Suivi des tâches : issues de `csm-clem/dft-roadmap` (ne pas recopier d'état ici).

## Commandes

```sh
npm start                      # serveur local http://localhost:4173/ (PORT pour changer)
npm run verify                 # syntaxe, tests, tests Python, cohérence release, format (≈ 30 s)
npm run verify -- --qa         # + recettes de verify.yml, 3 groupes en parallèle (≈ 10 min mesurés)
npm run verify -- --only=test,format
npm test                       # tests Node, sortie concise
npm run check                  # syntaxe de tous les .js/.mjs
npm run assets                 # réécrit la liste préchargée de sw.js depuis l'arborescence
npm run format                 # Prettier 3.10.2 (format:check en lecture seule)
npm run release                # paquet bêta dans dist/ ; release:production pour la prod
node tools/package.mjs --production   # échoue s'il reste un bloc debug
python3 tools/qa/<recette>.py  # une recette, serveur lancé
npm run qa:ui                  # comparaison visuelle des composants
```

Recettes navigateur en session cloud : `pip install playwright==1.56.0 pillow==12.0.0`, puis
`CHROMIUM_BIN=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`. Plusieurs recettes visent
`/usr/bin/chromium` en dur : `npm run verify -- --qa` crée le lien. Variables :
`ADH_BASE_URL`, `ADH_QA_OUTPUT`. Détail des recettes : `tools/qa/README.md`.

Ne lancer que ce qui a échoué pendant une correction ; `--qa` une fois, avant la PR. La visite
d'instrument complète ne tourne que sur la basse 4 (`ANATOMY_REFERENCE=all` après une
modification d'`anatomy-engine.js`). Les recettes retirées le 14 déc. 2026 restent dans git.

## Conventions

- Prettier pour JS/MJS/CSS/HTML ; `sw.js`, `release.js`, `release-history.js`, `*.json`, `*.md`
  et `docs/` sont exclus (`.prettierignore`).
- Code de débogage entre `// debug:start` et `// debug:end` : retiré par
  `tools/package.mjs --production`, qui échoue s'il en reste une trace.
- Textes d'interface : `docs/ECRITURE.md`, `docs/GLOSSAIRE.md`, vouvoiement (vérifié par
  `tests/ui-vocabulary.test.mjs`).
- Toute modification publiable ajoute un fichier `changes/<identifiant>.json` (identifiant inédit).
- Travail visuel : itérer sur un aperçu sans commit ni CI ; intégrer (tests, recettes, push) une
  seule fois après validation de Clément.
- Tout visuel suit la charte de Le Compositeur (lien dans `AGENTS.md`), à lire avec l'outil Docs
  avant le premier aperçu.

## Branches et CI

- `sandbox/dft` = lab. Chaque push lance `sandbox-dft.yml`, qui publie un essai `/DFT/lab/`.
  Les PR visent `sandbox/dft`.
- `main` = miroir du live ; n'avance qu'après une promotion live vérifiée. Ne jamais y pousser.
- `deploy-dft.yml` (live) : déclenchement manuel uniquement, sur approbation explicite par
  Clément d'un essai précis.
- `verify.yml` : sur chaque PR, et sur les push vers `sandbox/dft` et `main` (source-checks avec
  `format:check`, ui-visual, puis trois jobs de recettes en
  parallèle : instrument-tour, courses-and-game, beta-and-production). `sandbox-dft.yml` ne rejoue
  que les recettes du bac à sable.

## Pièges connus

- Runners des recettes épinglés `ubuntu-24.04` (Playwright 1.56 refuse 26.04) ; `deploy-dft.yml`,
  sans navigateur, reste sur `ubuntu-latest`.
- Changer `PILOT_VERSION` : ajouter l'étape dans `PILOT_MIGRATIONS` et figer une sauvegarde de
  l'ancienne version dans `tests/fixtures/` (`tests/pilot-migration.test.mjs`).
- Sessions cloud : création de GitHub Release refusée (403) ; `media.lecompositeur.com` bloqué
  par le proxy, donc `tools/environments.py` doit recevoir `--ledger release-ledger.json`.
- `tools/qa/onboarding.py` échouait déjà sur la base au format 240×320 (constat du 9 déc. 2026,
  hors CI).
- `npx prettier` télécharge le paquet au premier appel (registre npm autorisé).
