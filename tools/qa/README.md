# Recettes navigateur

Python, Playwright et Chromium sont nécessaires (`pip install playwright==1.56.0 pillow==12.0.0`).
Les outils de recette restent hors du ZIP FTP ; l’application n’a aucune dépendance d’exécution.

Toutes les recettes de ce dossier tournent en CI (`.github/workflows/verify.yml`), sauf
`update-v029.py`, modèle lu et adapté par `update-current.py`, et les modules d’appui
`pilot_support.py`. Les recettes historiques qui ne correspondaient plus à l’application (51
scripts v0.11 à v0.33, toutes en échec ou bloquées à l’audit du 14 déc. 2026) ont été retirées :
elles restent dans l’historique git.

## Lancer

```sh
npm run verify -- --qa            # toutes les recettes de verify.yml, trois groupes en parallèle
npm run verify -- --qa --serial   # les mêmes, un groupe après l'autre
python3 tools/qa/<recette>.py     # une seule, serveur lancé (npm start)
```

Variables : `ADH_BASE_URL` (défaut `http://localhost:4173/`), `CHROMIUM_BIN`, `ADH_QA_OUTPUT`
(dossier des rapports et captures, `work/ci` en CI). Plusieurs recettes visent
`/usr/bin/chromium` en dur : la CI et `npm run verify -- --qa` créent ce lien.

## Répartition en CI

`ui-visual` compare les composants (`ui-consistency.py`, 32 références de
`tests/visual/ui-consistency/` ; `npm run qa:ui:update` régénère des candidates à examiner, jamais
pour masquer une divergence). Puis trois jobs parallèles, chacun limité à 30 min :

| Job | Recettes |
| --- | --- |
| `instrument-tour` | `anatomy.py`, `no-dead-end.py` |
| `courses-and-game` | `beta-browser.py`, `full-curriculum.py`, `niveau-zero.py`, `course-curriculum.py`, `gameplay-ux.py`, `octave-wheel.py`, `orphans.py` |
| `beta-and-production` | toutes les autres, puis `beta-offline.py` sur `dist/`, `card-skins-offline.py` et `production-smoke.py` |

`sandbox-dft.yml` ne rejoue que `sandbox.py` et `sandbox-update.py`, qui vérifient l’essai
réellement construit : les recettes d’interface sont déjà passées par `verify.yml`.

## Recettes à connaître

- `anatomy.py` : visite animée « Votre instrument » et ses questions, 4 formats par instrument.
  Visite complète (pause, ×2, mauvaise réponse) sur l’instrument de référence seulement
  (`ANATOMY_REFERENCE`, défaut `bass4`) ; contrôles courts sur les autres (fin de visite via
  « Passer », ajustement à l’écran, questions). `ANATOMY_REFERENCE=all` après une modification
  du moteur (`anatomy-engine.js`), `ANATOMY_INSTRUMENTS=guitar7` pour un seul instrument,
  `ANATOMY_FULL=1` pour des captures image par image.
- `beta-browser.py` : 25 dispositions, sept parties complètes, neuf cours, simulation de
  progression. Ses fonctions `seed`, `launch` et `finish` sont réutilisées par d’autres recettes.
- `beta-offline.py` : modules précachés, cours hors ligne, correction d’octave, commandes sur
  petit écran.
- `octave-wheel.py` : roue Do · Ré · Mi avec octaves négatives, libellés contenus, cibles
  distinctes, en 390×844, 320×568, 844×390 et 1280×720.
- `game-controls.py` : commandes des deux vrais modes de jeu.
- `exercise-tutorials.py` : tutoriels « Retrouvez ! » et « Jouez la suite ! » (V1-09) en 390×844,
  844×390 et 568×320 : Passer mémorisé pour l'appli, démonstration de la mélodie jusqu'à « C'est
  parti », grand manche à gauche de la suite en paysage court.
- `position-grid.py` : grille de boutons de « Retrouvez ! », basse 4, guitares 6 et 8, 8 formats : toutes
  les cordes visibles sans défiler (sauf 8 cordes en 320×568 : 7), cases de 44 px (40 sur petit
  téléphone, 38 en 568×320), diagramme d'accord en paysage court, « À vide » sur une ligne.
- `open-string-hit.py` : la zone à toucher des cordes à vide déborde sur le premier quart de la case 1
  (exercice, leçon, Explorer ; 320×568, 390×844, 844×390), vrai toucher à droite du sillet dans la leçon.
- `dom-view.py` : moteur de rendu `dom-view.js` (identité des nœuds à clé, focus, cinq exceptions
  `data-*-owned`, remise à zéro au changement de vue).
- `card-skins*.py` : cartes à collectionner (thèmes, dispositions, toucher, hors ligne).
- `refinement-v028.py` : géométrie du manche sur neuf configurations, roues, réponses rapides,
  progrès.
- `product-tour.py` : visite de l’interface après le premier réglage (4 formats, clavier, 4 apparences, « Plus tard », relance, joueur existant).
- `accessibility-criteria.py` : critère V1-13, cibles de 44 px (étoiles et record du résultat, résumés des Réglages) et étoiles contrastées à 3:1, pleines ou en contour, dans les 4 apparences.
- `orphans.py` : aucun mot orphelin (charte, 18 déc. 2026), 12 écrans et toutes les pages du Niveau 0
  en 320×568, 390×844 et 844×390 (≈ 150 écrans, ≈ 4 min) : mesure les lignes rendues, signale tout
  texte de 3 mots ou plus finissant sur un mot seul, et toute ponctuation double en début de ligne.
- `screen-sweep.py` : critère V1-13, 11 écrans (onglets, question, boutons de position, résultat, pause, fenêtre) × 4 apparences × 320×568, 390×844, 844×390, animations réduites : cibles de 44 px, 0 défilement horizontal, 0 animation de plus de 200 ms, Tab avec anneau et sans piège, Échap ; manche lisible en paysage, alerte de sauvegarde sous le jeu.
- `full-curriculum.py` : critère V1-11, un chapitre de chaque type (cordes à vide, note, corde
  seule, corde 0–24, paire de cordes, plage mixte, dernier chapitre du manche 24 cases) joué par
  les commandes visibles jusqu'à « terminé », plus le cours le plus long, sur les 6 instruments,
  0 erreur JavaScript. Trois navigateurs en parallèle (`QA_WORKERS`), ≈ 3 min.
- `no-dead-end.py` : critère V1-11, aucun écran sans issue. 14 types d'écran, guitare 6 et
  basse 4, 390×844 et 844×390 : au moins une commande touchable (rien ne la recouvre) et un retour
  vérifié (bouton, Échap ou retour du navigateur). Rapport `no-dead-end.json`, ≈ 4 min.
- `niveau-zero.py` : critère V1-11, Niveau 0 facultatif : passé depuis l'accueil, Niveau 1 joué
  jusqu'au résultat sans lui, puis Niveau 0 repris et une leçon terminée.
- `play_support.py` (pas une recette) : jouer une séance, une découverte ou un cours jusqu'au bout.
- `tips.py` : astuces contextuelles (états vides de Progrès, Succès, Arcade ; balise sur ⚙ et sa bulle au clavier ; terme touchable des Succès ; interrupteur « Astuces » ; 4 apparences).
- `onboarding-v029.py` : six instruments, réglage personnalisé, formats portrait et paysage.
- `explorer.py` : onglet Explorer, page tenue sur une hauteur d'écran (6 formats, 4 apparences),
  « Où est… ? », mode Noms, défilement à la souris sans note jouée, retour du navigateur.

Un contrôle sur iPhone réel reste nécessaire : ces recettes ne le remplacent pas.
