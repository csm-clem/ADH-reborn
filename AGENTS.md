# Suivi DFT

Tout texte affiché suit `docs/ECRITURE.md` (lexique unique, une consigne par écran, vouvoiement) ; `tests/ui-vocabulary.test.mjs` le vérifie.

Avant chaque intervention, consulter le suivi privé GitHub : https://github.com/csm-clem/dft-roadmap/issues . Les 47 issues sont la source de vérité depuis le 28 octobre 2026. L'identifiant de tâche reste dans le titre ; `issue-map.json` du dépôt privé fait la correspondance. Lire la tâche, ses critères et ses commentaires, puis ajouter les preuves et décisions datées sans effacer les précédentes. Les labels `phase:*` et `statut:*` organisent le suivi ; les tâches terminées sont fermées. Le code, les tests, le déploiement et la validation humaine restent distincts. Ne pas marquer une tâche V1 entière terminée pour un correctif partiel. V1-11, V1-12 et V1-13 correspondent aux issues #11, #12 et #13 ; OPS-06 à #47.

L'ancien Site https://daily-fretboard-roadmap.quirkybison9.chatgpt.site/ reste une archive privée ; ne plus y écrire ni demander une recopie manuelle. Le dépôt GitHub privé conserve l'export intégral de la version Sites 15, les sources, décisions et preuves originales. Ne jamais copier ce contenu privé dans le dépôt public de l'application. Si GitHub est indisponible, conserver un journal local explicite et signaler la limite, sans prétendre à une écriture distante.

Décision de Clément du 27 octobre 2026 : la v0 est l’environnement bêta d’expérimentation, sans clients ni bêta-testeurs actuellement. Tous les parcours implémentés sont accessibles par défaut ; aucun paramètre URL de prévisualisation ne doit conditionner leur visibilité. La recette technique et pédagogique se poursuit sans masquer les contenus. UX-24 reste tranché : manche continu défilable pour 0–24, boutons optionnels, affichage 0–12 conservé.

Les développements se déploient dans le bac à sable `/DFT/lab/`, avec des essais immuables sous `/DFT/lab/builds/`. Ne pas publier en live sans instruction explicite de Clément approuvant un essai précis. Le workflow live est manuel uniquement. Garder les données, mises à jour et identités PWA du bac à sable séparées du live. Les changements non publiés vont dans `pending-changes.json` ; seul un essai promu alimente le journal live.

Chaque modification destinée à une future publication doit ajouter un identifiant inédit dans `pending-changes.json`. Ne pas ajouter une version intermédiaire au journal live. Après une promotion vérifiée, récupérer le registre live et retirer les changements déjà inclus avant de préparer le prochain candidat. Ne jamais recopier le code courant à la place de l’archive précise approuvée.

Numérotation validée le 27 octobre 2026 : releases affichées `v0.x`, essais préparatoires `v0.x.y`. Le compteur y avance à chaque essai et repart à 1 pour la prochaine release. Les identifiants techniques de builds restent immuables ; les métadonnées PWA conservent trois composantes numériques pour les mises à jour.

Rôle des branches (décision DEC-04 de Clément, 7 décembre 2026) : `sandbox/dft` = lab, toutes les modifications y arrivent et chaque push publie un essai. `main` = miroir du live : elle pointe sur le commit source de l’essai actuellement publié en live (v0.39 = `1a81e4d`), et n’avance, en avance rapide, qu’après une promotion live vérifiée, jusqu’au commit source de l’essai promu. Ne jamais pousser de travail en cours sur `main`.

Vocabulaire de l’interface (PED-01, 9 décembre 2026) : un écran n’affiche que les termes de `docs/GLOSSAIRE.md`, ou les explique sur place. Les mots internes du GDD (bilan, couverture, famille, contrat, synthèse, périmètre) ne s’affichent pas. « Repère » désigne uniquement le repère fixe du manche. Toujours vouvoyer.
