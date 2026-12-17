# Changements non publiés

Un fichier par changement : `changes/<identifiant>.json`, avec `type` (`feature`, `improvement`,
`bug`, `event`) et `text` (la phrase du journal). L'identifiant est le nom du fichier : inédit, en
minuscules, chiffres et tirets, terminé par la date `AAAAMMJJ` qui fixe l'ordre d'affichage.

`release.json` porte la release visée et son titre. Deux PR n'écrivent donc jamais dans le même
fichier. Après une promotion live vérifiée, supprimer les fichiers des changements inclus et mettre
`release.json` à la release suivante. Lecture : `load_pending()` de `tools/environments.py`.
