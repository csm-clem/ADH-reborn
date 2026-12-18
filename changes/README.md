# Changements non publiés

Un fichier par changement : `changes/<identifiant>.json`, avec `type` (`feature`, `improvement`,
`bug`, `event`) et `text` (la phrase du journal). L'identifiant est le nom du fichier : inédit, en
minuscules, chiffres et tirets, terminé par la date `AAAAMMJJ` qui fixe l'ordre d'affichage.

Une entrée par thème ou par écran, une ou deux phrases, 40 mots au plus ; elle garde le type du
changement principal. Un changement qui poursuit un thème déjà en attente complète ce fichier au
lieu d'en ajouter un (décision de Clément, 18 décembre 2026). Un événement (`event`) est un jalon que
tout joueur remarque (nouvel onglet ou mode, nouveau nom, contenu entier ouvert) : un au plus par
version, et il remplace la nouveauté qu'il annonce. Les entrées d'outillage (lab, tests, publication)
n'entrent pas dans le journal.

`release.json` porte la release visée et son titre. Deux PR n'écrivent donc jamais dans le même
fichier. Après une promotion live vérifiée, supprimer les fichiers des changements inclus et mettre
`release.json` à la release suivante. Lecture : `load_pending()` de `tools/environments.py`.

`historique/v<version>.json` (`version`, `items`) regroupe le texte d'une version déjà publiée.
L'essai du lab l'affiche ; la promotion live l'applique au registre (`rewrite_history()`), jamais
avant. Après la promotion, supprimer ces fichiers comme les changements inclus.
