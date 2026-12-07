# Daily Fretboard Trainer (DFT)

PWA d’apprentissage des notes du manche de guitare et de basse, adaptée à l’instrument et à l’accordage choisis. Issue de l’Atlas des harmoniques ([ADH-Legacy](https://github.com/csm-clem/ADH-Legacy)), dont elle est devenue un produit autonome.

## Pilotage

**Source unique : le suivi [dft-roadmap](https://github.com/csm-clem/dft-roadmap)** (roadmap, décisions, statuts, conditions commerciales, preuves de recette). Ce dépôt ne recopie pas l’état du projet ; les documents de `docs/` qui décrivent une roadmap ou une offre sont historiques.

## Environnements et flux de travail

| Environnement | URL | Branche / source |
|---|---|---|
| Lab (bac à sable) | https://media.lecompositeur.com/DFT/lab/ | chaque push sur `sandbox/dft` est vérifié puis déployé comme nouvel essai `v0.x.y`, conservé sous `lab/builds/<build>/` |
| Live | https://media.lecompositeur.com/DFT/ | promotion manuelle d’un essai précis, approuvé explicitement, par le workflow « Publier un essai DFT en live » |

1. On expérimente sur `sandbox/dft` (essais lab).
2. Un essai approuvé est promu tel quel en live, depuis son archive immuable (jamais reconstruit).
3. `main` est le miroir du live : elle pointe sur le commit source de l’essai publié en live, et n’avance qu’après une promotion live vérifiée. Elle ne déclenche aucun déploiement.

Détails : [docs/ENVIRONNEMENTS.md](docs/ENVIRONNEMENTS.md). Changements non publiés : [pending-changes.json](pending-changes.json). Journal public : [docs/JOURNAL-DFT.md](docs/JOURNAL-DFT.md). Version live courante : `live_version` dans [release-ledger.json](release-ledger.json).

## Lancer et vérifier

Node.js 20 ou supérieur ; aucune dépendance JavaScript d’exécution, aucun bundler. Le formulaire de signalement utilise PHP 8.1+ et `mail()` sur l’hébergement.

```sh
npm start              # http://localhost:4173
npm run check          # syntaxe de tous les modules
npm test               # tests Node
python3 tests/environments_test.py
npm run verify:release
npm run format         # Prettier (npm run format:check pour contrôler)
```

Les recettes navigateur sont dans [tools/qa/](tools/qa/README.md) et tournent en CI. Contrôles de livraison : [docs/MAINTENANCE-VALIDATION.md](docs/MAINTENANCE-VALIDATION.md).

### Contraintes de format

- `sw.js`, `release.js` et `release-history.js` restent compacts et hors Prettier : les outils de livraison les réécrivent par expressions régulières.
- Le code réservé au débug est entouré de lignes `// debug:start` et `// debug:end` ; `tools/package.mjs --production` retire ces blocs et échoue s’il en reste une trace.

## Architecture

PWA statique en modules ES natifs. Services partagés dans `services/` (stockage, audio, mise à jour, plateforme, navigation, état). Points d’entrée :

- Composition : `app.js`, rendu `dom-view.js`.
- Configuration : `onboarding.js`, `core.js` (instruments, accordages, hauteurs, notation), `tuning.js`, `state.js`.
- Parcours : `beta-catalog.js`, `beta-home.js`, `beta-courses.js`, `curriculum-rules.js`, `course-ui.js`.
- Exercices : `pilot.js`, `pilot-ui.js` ; Arcade : `arcade-rules.js`, `arcade-ui.js` ; Explorer : `explorer.js`.
- Manche : `neck-view.js`, `neck.css`, `answer-wheel.css`.
- Résultats et progrès : `results.js`, `result-ui.js`, `progress.js`, `learning-evidence.js`.
- Succès : `achievement-*.js`, `achievements-ui.js`.
- Audio et musiques : `services/audio-service.js`, `sound.js`, `melodies.js`, `reward-music.js`, `octave-music.js`.
- PWA et livraison : `sw.js`, `release.js`, `update.json`, `release-ledger.json`, `tools/`, `.github/workflows/`.

Conception détaillée : [Game Design Document](docs/GDD-DFT.md), [système de design](docs/DESIGN-SYSTEM.md).

## Archives

Les anciens paquets ZIP, rapports et dossiers qui étaient versionnés dans `downloads/` restent accessibles dans l’historique Git, au commit [`b498fc7`](https://github.com/csm-clem/ADH-reborn/tree/b498fc7d48756a5630b733f75cf0d4ee5abc7a68/downloads) (lab v0.40.10). `downloads/` ne contient plus que les paquets générés localement et n’est plus versionné.
