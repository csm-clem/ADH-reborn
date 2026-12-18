# Composants partagés de Daily Fretboard Trainer

Ce document traduit la charte de Le Compositeur pour le code (lien et règle dans `AGENTS.md`). En cas d'écart, la charte l'emporte : on corrige ce document et le code.

## Contrat de styles

Le point d’entrée unique est `ui.css`. Il déclare l’ordre des couches avant leurs imports :

1. `tokens` : palette, typographies, espacements, arrondis, cibles tactiles et durées.
2. `base` : structure historique et charte, progressivement simplifiées.
3. `components` : apparence commune des actions, panneaux et champs.
4. `pages` : disposition propre à un écran, ses diagrammes et son contenu.

Les anciennes déclarations concurrentes d’apparence des boutons ont été retirées. Les couleurs principales des vues ont été reliées aux variables communes. Les fichiers historiques ne sont pas entièrement réécrits ; leur disposition reste en place pour limiter les régressions.

## Typographie

- Jost seule, pour les titres (`--font-heading`) et le texte (`--font-body`). Open Sans est abandonnée (charte de Le Compositeur).
- Texte de base : 17 px sur téléphone, en portrait (largeur ≤ 700 px) comme en paysage (hauteur ≤ 500 px), 18 px au-delà, 18 px partout en Inclusif-contrasté. Ces valeurs sont réglées une seule fois, sur `:root`, dans `tokens.css`.
- Les tailles de texte s'écrivent en `rem` (taille en px ÷ 16), pour suivre cette base. Exceptions : les cartes à collectionner (`achievements.css`, `achievement-skins.css`), dont la mise en page est fixe, les libellés de la roue de réponse (`answer-wheel.css`), dont la taille suit celle des cercles, et la légende des animations (16 px, 14 px en paysage, validée dans `docs/ANIMATIONS.md`).
- Une flèche finale (« Commencer la séance → ») est précédée d'une espace insécable, pour ne jamais passer seule à la ligne.
- `tests/design-system.test.mjs` vérifie la police et l'absence de taille en px hors exceptions.

## Rythme vertical

- Dans une page (`.content`), deux blocs frères gardent au moins `--block-gap` (16 px, `--space-4`). Les marges verticales fusionnent : un écart déjà plus grand reste tel quel.
- Un bouton posé seul entre deux blocs se comporte en bloc (`.content > .button`), sinon sa marge ne fusionnerait pas.
- Une mise en page ajustée à l’écran (leçon, exercice) applique l’écart elle-même ; sur écran court (hauteur ≤ 600 px), elle peut descendre à `--space-2` pour tenir sur une hauteur.
- `tools/qa/block-spacing.py` échoue si deux frères, dont l’un est encadré (fond ou bordure), sont à moins de 8 px, dans les 4 apparences.

## Actions

```html
<button class="button primary">Exercice suivant</button>
<button class="button secondary">Écouter</button>
<button class="button quiet-button compact">Refaire</button>
<button class="text-button">Retour</button>
<button class="icon-button" aria-label="Écouter">…</button>
```

- Les actions textuelles utilisent un arrondi pilule ; les boutons-icônes sont ronds.
- `primary` porte l’action principale, `secondary` une action complémentaire, `quiet-button` une action sans accent.
- `compact` réduit le texte et les marges internes, sans descendre sous 44 px de hauteur.
- `on-dark` et `accent` sont des variantes explicites de bouton-icône.
- Hover, appui, focus clavier et désactivation sont définis une seule fois.
- Les réponses musicales de la roue sont un composant de jeu distinct : leur cercle et leurs corrections rouge/verte ne sont pas des variantes de navigation.
- Écho des réponses (Clément, 17 déc. 2026), commun à la roue de « Nommez ! », à celle de l'Arcade et aux boutons de position de « Retrouvez ! » : bonne réponse = anneau vert qui s'élargit et s'efface (560 ms) ; erreur = anneau rouge sur la réponse donnée, secousse sèche de 420 ms (charte, « Réponse à une question »), tenue 500 ms, puis le même écho ; la bonne réponse s'entoure de vert à côté. Sur un bouton de position, l'écho est un anneau sans texte : le libellé du bouton n'est jamais doublé. Le survol de ces boutons ne s'applique qu'à la souris (`@media (hover: hover) and (pointer: fine)`), sinon il reste collé au doigt. Rouge d'erreur `--note-wrong` : 4,5:1 sur un bouton, 3:1 sur le bois du manche, dans les quatre apparences (`tests/answer-motion.test.mjs`, recette `tools/qa/answer-motion.py`).

## États des boutons (nomenclature validée le 12 décembre 2026)

Planche de référence : `component-gallery.html?specimen=states` (galerie interne, menu « États des boutons »), dans les quatre thèmes. Chaque case est un vrai bouton rendu par `components.css` ; l’attribut `data-demo-state` y fige un état avec les règles du produit, la planche ne peut donc pas diverger du code.

| État | Bouton rond | Pilule (principal, secondaire, discret) |
|---|---|---|
| Défaut | Fond `--icon-fill` (blanc), filet 1 px `--icon-line` (ardoise à 35 %), icône à l’encre : comme l’interrupteur coupé (charte, 18 déc. 2026) | Inchangé. Secondaire ardoise `--pill-secondary` (niveau « tertiaire » de la charte, choix de Clément du 18 déc. 2026 ; l’orange reste réservé à l’état ON) ; texte blanc avec l’ombre de contact `--pill-tsh` |
| Survol | Le filet passe à l’encre ; ON : double bordure 2 px `--switch-gap` + 1 px `--icon-on`. **Uniquement à la souris** (`@media (hover: hover) and (pointer: fine)`) | Double bordure 2 px `--switch-gap` + 1 px de la couleur du niveau (`--pill-ring-*`), fond inchangé, à la souris seulement |
| Appui | **Enfoncement** : échelle 92 %, ombre intérieure `--switch-press` ; le fond ne change pas | Enfoncement à 97 %, ombre intérieure `--switch-press`, fond inchangé |
| Focus clavier | 3 px d’encre collés au bouton (filet + 2 px intérieurs) ; ON : double bordure 2 px `--switch-gap` + 3 px `--icon-on` | Double bordure 2 px `--switch-gap` + 3 px de la couleur du niveau |
| Désactivé | Gris de l’interrupteur (`--switch-disabled`, filet `--switch-disabled-line`), icône grise | Gris de l’interrupteur (`--switch-disabled`, filet `--switch-disabled-line`) |
| ON (`aria-pressed="true"`) | Fond et bordure `--icon-on` (couleur ON, #f06b46 ; noir en Contrasté et Papier), icône blanche `--icon-on-ink` : comme l’interrupteur activé (choix de Clément, 18 déc. 2026) | Pilule discrète seulement : fond `--ink`, texte `--surface` (filtres du journal, notes et Noms d’Explorer, 15 déc. 2026) |
| ON désactivé | **Même gris que le désactivé OFF** : l’icône (haut-parleur barré) porte l’état | — |

Règles :

- L’appui apparaît en 40 ms (`--motion-press-in`) et se relâche en 140 ms (`--motion-press-out`). Avec le mouvement réduit, l’enfoncement disparaît ; le fond et l’ombre restent.
- Au doigt, il n’y a pas de survol : l’appui est l’état vu le plus souvent, il ne doit jamais ressembler au survol. Ne jamais signaler un état par une simple baisse d’opacité.
- Un bouton à deux états (son coupé, etc.) porte `aria-pressed` ; aucune classe parallèle du type `is-muted`.
- `bindInputModality` installe un écouteur `touchstart` passif : sans lui, Safari iOS n’affiche pas `:active`.
- Les jetons sont dans `tokens.css` (`--press-*`, `--pressed-*`, `--icon-*`). Le bouton rond n’a qu’un aspect : pas de variante `accent` ni `sound-toggle` colorée. Un nouveau bouton reprend ces états ; une page ne les redéfinit pas.

## Interrupteur (validé le 15 décembre 2026)

Quel contrôle pour quel besoin :

- **Interrupteur** (`.switch`, `role="switch"`, `aria-checked`) : préférence durable, dans les Réglages (Son, Astuces, Plein écran), y compris la fenêtre Réglages ouverte depuis la pause. ON = réglage actif (son actif).
- **Bouton rond à deux états** (`aria-pressed`) : action immédiate en jeu (son, pause). Inchangé.
- **Bouton** : action ponctuelle. Plein écran est un interrupteur dans la page Réglages (15 déc. 2026) et reste un bouton rond en jeu.

Le libellé de la ligne (`<label for>`) bascule l’interrupteur ; le texte secondaire ne répète pas l’état (pas de « Activé · » ni « Coupé · »). Markup : `switchControl()` de `ui-actions.js` ; pour changer l’état sans nouveau rendu (la pastille glisse), `setSwitch()`.

| État | Interrupteur (charte Le Compositeur, validé le 16 décembre 2026) |
|---|---|
| OFF | Piste blanche `--switch-off`, filet 1 px `--switch-off-line` (ardoise à 35 %), pastille ardoise `--switch-off-thumb` à gauche : comme l’icône au repos. Une piste grise à pastille blanche se confondrait avec le désactivé |
| ON | Piste et bordure `--switch-on` (couleur ON de la marque, #f06b46), pastille blanche à droite |
| Survol | Double bordure : 2 px `--switch-gap` + 1 px de la couleur de l’état, **uniquement à la souris** |
| Appui | Piste à 97 % (`--press-scale-pill`), ombre intérieure `--switch-press` ; la pastille gonfle de 32 % en loupe translucide (inspiré d’iOS 26) |
| Focus clavier | Double bordure : 2 px `--switch-gap` + 3 px de la couleur de l’état |
| Désactivé | Un seul gris en ON et en OFF (`--switch-disabled*`), pastille grise sans ombre : la position porte l’état |

Mesures : piste 64 × 28 px, pastille en capsule 36 × 22 px, zone de toucher étendue à 72 × 46 px. La pastille glisse en 300 ms avec un léger rebond ; elle suit le doigt quand on la fait glisser (`bindSwitches()`, branché par `bindInputModality`). Mouvement réduit : ni glissement ni enfoncement. Jetons `--switch-*` de `tokens.css`, définis dans les quatre apparences : Studio nuit, coupé = piste `#333c4e`, filet blanc à 40 %, pastille blanche ; Contrasté et Papier, activé en noir, coupé en blanc cerclé de noir. Limite connue : `#f06b46` sur blanc fait 3,0:1, le minimum exact pour un composant.

## Liste de réglages et choix en pastilles (validés le 15 décembre 2026)

La page Réglages est une seule liste groupée (organisation A) : titres de groupe en gris, puis des lignes de 56 px séparées d’un filet (`.settings-list`, `.sgroup`, `.slist`, `.srow`, dans `components.css`).

- **Ligne de réglage** : libellé à gauche, contrôle à droite (interrupteur, choix en pastilles, liste). Un sous-titre seulement s’il tient en quelques mots ; une explication plus longue va derrière ⓘ (`.srow-info`, 44 px), qui ouvre une fenêtre.
- **Ligne-lien** (`.srow-link`, chevron ›) : action rare ou détail (Apparence, Exporter, Réinitialiser…). Elle ouvre une fenêtre `dialog.sheet` (✕, Échap ou toucher hors de la fenêtre pour fermer) ou une page. Survol à la souris seulement ; appui = fond `--surface-soft` ; focus = anneau intérieur.
- **Choix en pastilles** = contrôle segmenté façon iOS 26 (validé par Clément le 17 décembre 2026 ; `.seg`, `role="radiogroup"`, boutons `role="radio"` + `aria-checked`). Tout groupe de deux à quatre options courtes et exclusives : Noms des notes, Notes altérées, collections et affichage des succès. Rail arrondi de 28 px (hauteur de l’interrupteur), cases de même largeur, texte 0,8125 rem ; une pastille blanche (`.seg-thumb`) glisse sous l’option choisie avec le rebond de l’interrupteur (300 ms) ; texte choisi en gras, largeur réservée par `data-label` pour que rien ne bouge. Appui sur l’option choisie : la pastille gonfle en loupe et suit le doigt (`bindSegmented`). Survol : fond léger, à la souris seulement ; focus : double bordure 2 + 3 ; désactivé : gris de l’interrupteur. Contrasté et Papier : pastille noire, texte blanc. Couleurs : jetons `--seg-*` de `tokens.css` (quatre apparences). Une seule pastille dans l’ordre de tabulation, flèches pour changer. Pour garder le glissement quand l’écran est reconstruit : `slideSegmentedAcross(root, render)` ; sans reconstruction : `setSegmented(bouton)`. Au-delà de quatre options, ou si les libellés ne tiennent pas sur un téléphone : liste où l’option choisie est cochée. Ainsi le filtre du journal des modifications (5 options) est une liste « Afficher », comme « Afficher » et « Trier » dans Succès. Exception validée le 17 décembre 2026 : « Où est… ? » d’Explorer, un clavier de notes, est un contrôle segmenté de 7 cases (5 en notes altérées, ♯♭ à côté de « Noms ») ; toucher la note choisie la retire ; sous 360 px, le rail mord sur les marges pour garder des cases de 44 px. Markup : `segmentedControl()` de `ui-actions.js`. Planche : `component-gallery.html?specimen=states`.

Tous les jetons viennent de `tokens.css`, dans les quatre apparences.

**Réglages en jeu** (fenêtre ⚙, variante B validée le 15 décembre 2026) : mêmes lignes, resserrées à 52 px (`.game-sheet`, `.game-settings` dans `hud-layout.css`). Son et Plein écran en interrupteurs, Apparence en ligne-lien qui ouvre une sous-vue dans la même fenêtre (‹ pour revenir), Noms des notes et Notes altérées en pastilles. En paysage court, deux colonnes. ⏸ garde sa propre fenêtre (Continuer, Rejouer, Retour). Voile : `--dialog-veil`.

Une page peut positionner un bouton, définir sa largeur ou l’aligner dans une grille. Elle ne redéfinit pas sa couleur, son fond, son arrondi, sa police ou ses états. Pour un nouveau besoin visuel, ajouter une variante dans `components.css` puis la montrer dans la galerie ; ne pas ajouter un sélecteur du type `.nouvelle-page .button { border-radius:… }`.

Les panneaux réutilisent `.panel` et les contrôles réutilisent les règles communes des champs. Les nouveaux composants de jeu doivent s’appuyer sur les tokens et être mutualisés lorsqu’ils sont utilisés dans plusieurs formats.

## Astuces contextuelles (validées le 15 décembre 2026)

Module `tips.js` / `tips.css`, branché sur la file commune `guidance.js` (une aide à la fois :
tutoriel > visite > astuce). Trois formes, une seule source de couleurs (`--guide-*` de
`tokens.css`, définies dans les quatre apparences, vérifiées par `tests/tips.test.mjs`) :

- **Balise** (hotspot) : pastille posée sur le coin haut droit de l'élément (sur le bord d'un bouton
  rond). Touchée, elle ouvre sa bulle. Elle disparaît dès que le geste est fait.
- **Bulle** (contextual hint) : s'ouvre seule après un signal de l'écran (ex. deux touches à côté
  de la cible en Retrouver), annoncée par `aria-live`. « Compris » ferme ; une action peut faire le
  geste à la place du joueur.
- **Terme touchable** : mot du glossaire souligné en pointillé tant qu'il n'a pas été lu ; ouvre sa
  définition en bulle, hors budget.
- **État vide** (`firstUse()`) : un écran vide (Progrès, Succès, Arcade) dit ce qui s'y affichera et
  propose une seule action.

Budget des astuces automatiques (table `TIP_BUDGET`) : 1 par écran, 3 par séance, 90 s entre
deux, rien dans la séance de la visite ; trois fermetures rapides = silence de 7 jours. Réglages ›
Aide : interrupteur « Astuces » (voir « Interrupteur »), activé par défaut.

## Tutoriel avant exercice (validé le 17 décembre 2026)

Module `exercise-tutorial.js` / `exercise-tutorial.css`, couche posée sur le vrai écran d'exercice
(trou de lumière, doigt, bulle placée dans la plus grande zone libre). Couleurs `--guide-*`. Un
tutoriel par geste, mémorisé pour toute l'appli dans `guidance.seen['tutorial:<clé>']` ; « Passer »
le marque vu ; le bouton « ? » de l'en-tête le rejoue sans chronomètre.

- **Nommez !** (`name`, `name-pitch`) : démonstration, essai facultatif, « C'est parti ».
- **Retrouvez !** (`find`, couvre `find-evaluation`) : consigne, toucher en deux étapes, essai
  facultatif ; la bonne position s'affiche après deux erreurs.
- **Jouez la suite !** (`motif`, toutes les mélodies) : suite d'exemple sur les cordes à vide
  (jamais la vraie mélodie), deux bonnes notes, une fausse, retour au début. Lancement : lumière sur
  « Écouter l'exemple en rythme », ou sur le bouton du son s'il est coupé. Pas d'essai.
- **Ça se corse !** (`mix-intro`) : une seule carte.
- **Découverte** : plus d'écran plein. Encart « Cache-cache » non bloquant sur le manche ; première
  note trouvée = chiffre d'octave ; deuxième position de même hauteur = « même son, deux
  positions », une fois par instrument (`seenInstructions` « same-sound »).
- Barre de progression façon « stories » : un seul dégradé sur toute la largeur.
- Manche des exercices : facteur de hauteur 1,35 (`neckGeometry`, `gameplay`). En paysage court,
  l'écran de mélodie met le manche à gauche sur toute la hauteur, consigne et suite à droite.

## Fenêtres (validé le 17 décembre 2026)

- Une fenêtre s’ouvre avec `dialog.sheet` (`components.css`) : titre `.sheet-head h2`, fermeture par l’icône ✕, Échap ou un toucher hors de la fenêtre. Pas de surtitre en capitales espacées (la charte les réserve aux titres de chapitre).
- Toutes les fenêtres, anciennes comprises (`.guide-dialog`, `.compact-game-dialog`, `.collection-dialog`), prennent l’arrondi `--radius-card` et le voile `--dialog-veil`, défini dans `tokens.css` pour chaque apparence. Aucune couleur de voile en dur.
- Message de réussite : `.notice.is-success` (vert `--success` sur `--success-soft`, avec ✓). Le rouge reste réservé à l’erreur.

## Modes d’apparence des animations

Les visites animées prennent leurs couleurs dans `tokens.css` (`--anatomy-*`), mode par mode : surbrillance, liseré, titre, fond de scène, filtre de l’instrument (gris en Papier). Règle et seuils : `docs/ANIMATIONS.md`, section « Modes d’apparence ».

## Référence et contrôles

`ui-kit.html` est une galerie interne sans lien dans la navigation du produit. Elle montre les actions, les variantes compactes, les commandes désactivées, un champ et le bouton de détails. Elle est aussi présente dans le paquet FTP.

`tests/design-system.test.mjs` recherche les surcharges d’apparence interdites sur les classes d’action partagées dans tous les fichiers CSS de page, y compris leurs media queries. La recette Chromium vérifie les styles calculés dans la vraie application, les dimensions et l’accès aux boutons. Les captures conservées avec les rapports servent de références visuelles ; aucune comparaison automatique de pixels n’est encore en place.

Pour un nouvel exercice, ajouter les données pédagogiques au générateur et réutiliser le contrôleur et les vues. Une nouvelle question du même format ne nécessite ni nouvelle page HTML ni nouvelle feuille de styles. Un nouveau format doit réutiliser les composants existants et faire l’objet d’une seule implémentation partagée.

## Rendus pédagogiques partagés depuis la v0.15

`neck-view.js` possède le dessin du manche ; `core.js` possède ses mesures et `neck.css` ses styles. Les vues de jeu, de micro-leçon, d’accueil et d’erreurs utilisent ce même générateur. Modifier les inlays, les frettes ou le sillet ne demande plus quatre modifications parallèles. Les couleurs physiques sont aussi utilisées par les cartes de données et les boutons de position.

La roue est définie dans `answer-wheel.css`. Son anneau supplémentaire est piloté par les choix nécessaires à la question, pas par une copie du module. Les corrections visuelles ne bloquent jamais ses commandes.
