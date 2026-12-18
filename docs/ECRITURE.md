# Règles d'écriture de l'interface

Ces règles complètent `docs/GLOSSAIRE.md` et la règle des termes techniques d'`AGENTS.md`. Elles viennent du [diagnostic pédagogique](https://claude.ai/artifact/LmtQE8DDNnEwgvB9BoGqzZ) (PED-01, csm-clem/dft-roadmap#50). `tests/ui-vocabulary.test.mjs` vérifie automatiquement les règles 1, 2 et 5.

1. **Aucun mot interne du GDD à l'écran.** Bilan, couverture, famille, contrat, synthèse, périmètre et fluidité restent dans le code et la documentation.
2. **Un concept, un mot.**

   | Ce que voit l'utilisateur | Mot à employer | Mots à ne plus employer |
   |---|---|---|
   | Une corde et une case précises | position | emplacement, place, croisement, coordonnées, départ |
   | Le point qui pose la question | pastille | point, pastille de jeu |
   | Le point incrusté du manche | repère de touche | repère fixe ; repère au sens de « note apprise » |
   | Ce que l'utilisateur a appris | vos notes, les notes apprises | vos repères |
   | Les unités de travail | niveau › chapitre › exercice ; une découverte est une étape du chapitre ; la séance est ce qu'on fait aujourd'hui | activité, contrat |
   | La rapidité | vitesse, temps moyen | fluidité |
   | Écran libre sans score | Explorer | — |
   | Écran qui fait toucher toutes les positions d'une note | Découvrir | Explorer |

   Une corde se désigne par son numéro (« corde 3 »), jamais par un nom de note seul (« Sol case 4 »).
3. **Une consigne par écran**, à l'impératif, sous le titre, en 12 mots au plus. Un bouton ne répète pas la consigne. Un bouton désactivé dit pourquoi.
4. **Rouge = erreur, vert = juste.** Aucun autre texte en rouge. Les consignes et liens d'aide en rouge qui existent encore sont à corriger avec le feedback d'erreur (étape 5 du plan).
5. **Vouvoiement partout.** Phrases de moins de 15 mots pendant le jeu. Les seuils et précautions statistiques vont dans un détail repliable ou dans « Comment c'est calculé ».
6. **Aucun mot orphelin** (charte Le Compositeur, 18 déc. 2026) : un texte ne finit jamais sur une ligne d'un seul mot, et les signes : ; ! ? % et le guillemet fermant ne commencent jamais une ligne. C'est automatique : `typography.js` pose les espaces insécables sur tout ce qui s'affiche ; écrire les chaînes avec des espaces ordinaires. Vérifié à chaque PR par `tools/qa/orphans.py` (320, 390 et 844 px). Pour un texte qui ne doit pas être touché : `data-no-tie`.
7. **Infinitif pour une action générale** (Clément, 18 déc. 2026) : dans une animation ou une explication, une action décrite en général s'écrit à l'infinitif, sans « vous » ni « votre » : « Placer un doigt dans la case », et non « Placez votre doigt dans la case ». L'impératif vouvoyé reste pour ce que le joueur doit faire maintenant (consigne d'un exercice, « Écoutez », « À vous de repérer »).

Chiffre d'octave : il suit la notation choisie (Do · Ré · Mi : La3 = 440 Hz ; C · D · E : A4 = 440 Hz). Un texte n'écrit jamais un nom de note avec son chiffre en dur : il passe par `pitchLabel()`.
