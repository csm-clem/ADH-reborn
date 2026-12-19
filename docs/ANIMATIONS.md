# Animations pédagogiques : charte, template et procédure

Charte validée par Clément le 13 décembre 2026, tirée de ses corrections sur la visite animée de la basse 4 cordes (PR 11 et 15), complétée le 14 décembre 2026 par la guitare 6 cordes (moteur commun `anatomy-engine.js`). Une nouvelle animation qui l'applique ne doit pas reproduire une correction déjà faite.

Origine des règles : **[C]** consigne ou correction explicite de Clément ; **[V]** choix fait pendant la visite de la basse et validé par Clément ; **[P]** proposition validée le 13 décembre 2026.

## Vectorisation

Le dessin est validé seul, sur une page dédiée, avant d'écrire la moindre animation [C]. Il reste photoréaliste : la photo de l'app sert à mesurer et inspire les matières, mais le rendu « en beauté » prime sur la fidélité (Clément, 14 décembre 2026) [C].

### Source et redressement

- Source : la photo de l'instrument dans `instruments/<id>.webp` [C].
- Retirer marques, modèles et signatures (logo de tête, sérigraphies) [V].
- Redresser le manche à l'horizontale exacte, angle mesuré sur les deux bords du manche (la basse 4 cordes penchait de 0,5°) [V]. C'est le seul écart volontaire avec la photo.
- Orientation du dessin : corps à gauche, tête à droite. La rotation de 180° est faite par l'animation [V].

### Contours

- Effacer d'abord les cordes de la photo (inpainting), sinon elles creusent les bords qu'elles traversent [V].
- Relever chaque contour automatiquement (masque, puis potrace) sur la photo agrandie 4 fois, jamais à l'œil [C].
- Lisser chaque contour (lissage gaussien), puis le reconstruire en courbes de Bézier continues, nœuds espacés régulièrement ; garder les vrais angles (seuil d'angle par pièce) [C] : aucun zigzag.
- Contrôle obligatoire au zoom ×7 sur les longues courbes : bord de plaque, bas du corps, cornes [V].
- Pièce coupée par le cadre de la photo : prolonger la courbe mesurée (ajustement de cercle), jamais d'aplat [C].
- Bout de touche arrondi aux deux extrémités, côté chevalet et côté sillet [C].

### Accastillage : formes nettes, jamais relevées sur la photo

Retour de Clément sur la première guitare 6 cordes [C] : des pièces « posterisées » depuis la photo compressée (WebP) sont floues, bavent, gardent des ombres résiduelles et n'ont pas la même taille.

- La photo ne sert qu'à mesurer position, taille et angle ; chaque pièce (micros, plots, chevalet, pontets, boutons, sélecteur, levier, jack, mécaniques, clés) est dessinée en formes paramétrées (`tools/anatomy/parts.py`) [C].
- Pièces de même nature = même taille (plots d'un micro, boutons, clés) [C].
- Ordre de superposition fidèle à l'objet (levier de vibrato par-dessus les boutons) [C].
- Volume là où l'objet en a : clés avec une tranche, prise jack vue de biais (cuvette, écrou à pans, fût, ouverture elliptique), levier à sa largeur mesurée [C].
- Capots de micros simple bobinage : dessus plat, presque uni, reflets discrets [C].

### Positions mesurées, pas calculées

- Frettes, repères de touche, cordes et sillet sont relevés sur la photo au sous-pixel et stockés en coordonnées « monde » [V].
- Les frettes s'arrêtent pile au bord de la touche, en haut comme en bas [C].
- Le sillet est la fine barre claire de la photo [V].
- Cordes centrées sur l'axe du manche, écartement constant au sillet et aux pontets (marges égales des deux côtés de la touche) [C].
- Frette zéro oblique (frettes en éventail) : `nutLine` dans les données ; pontets décalés : `bridge` en tableau (section Template).

### Matières

- Vernis brillant, pas « caoutchouc » : reflets francs presque blancs, liseré lumineux qui suit les bords, dégradé de volume [C].
- Bois : veinage vectoriel irrégulier (fines lentilles ondulées de plusieurs teintes et opacités). Jamais de lignes horizontales régulières [C], jamais de texture calculée par le navigateur (`feTurbulence` : pixelisée au zoom et coûteuse) [C].
- Ombres : seulement celles qui ont une cause visible (pied des clés). Aucune ombre résiduelle de la photo [C].
- Vernis du corps : dégradé lisse, fonction de la distance au bord adoucie (`lib.tone_curve`, `field_fit`), reflets du bord « déroulés » le long du contour, reflets de vernis en ellipses [V].
- Bois clair (touche, tête) : dégradé lisse mesuré (`lib.color_ramp`), jamais de paliers tirés de la photo où frettes et cordes ont été effacées : ils salissent la couleur, surtout dans les cases [C]. Veinage discret.
- Veinage vectoriel du corps et de la tête : lignes de niveau d'un champ déformé (`lib.iso_grain`), hors de tout flou [V].
- Repères de touche : foncés sur une touche claire, clairs sur une touche foncée (convention de lutherie, Clément, 18 décembre 2026) [C]. Jamais une teinte ni un éclat qui les fasse prendre pour une pastille ardoise. Guitare 6 cordes (érable) : disques noirs à nacre d'abalone sombre (volutes bleu-gris, vert d'eau et violet, veines claires discrètes, peu lumineuses) ; un reflet blanc net, puis un nacre clair, ont été refusés [C]. La nacre est décrite par un filtre de bruit dans le script de dessin, puis cuite en petites images par `nacre.py` : le navigateur ne la calcule jamais [V].
- Frettes : une seule teinte par instrument, assez sombre (guitare 6 : #4f483f) avec un reflet fin [C].
- Cordes lisibles en vue entière, à densité 1 : ombre portée sur le bois, âme sombre (#7d848b) et reflet fin ; une corde gris clair sur bois clair disparaît [C]. Contrôle par capture en vue entière.

### Fichier livré

- `instruments/<id>-anatomy.svg`, viewBox en unités « monde », coordonnées arrondies à 0,1 (0,01 pour les contours principaux) [V].
- Identifiants obligatoires (contrat avec le moteur) : contours des parties surlignées (`bo-body`, `bo-head`, `bo-fb` pour la basse ; `ia-body`, `ia-head`, `ia-fb` pour les autres), groupes des cordes, frettes, repères de touche et sillet (`ia-strings`, `ia-frets`, `ia-inlays`, `ia-nut`) [V]. Préfixe neutre pour les nouveaux instruments : `ia-*` [P].
- Poids visé : environ 150 Ko compressé (guitare 6 : 130 Ko). Au plus 3 filtres de flou, statiques, jamais animés [V].
- Les scripts de vectorisation vivent dans `tools/anatomy/`, autonomes (aucun fichier intermédiaire hors du dépôt), avec un fichier de réglages par instrument. Le script et le SVG qu'il produit changent dans le même commit (décision de Clément, 13 décembre 2026).

### Page de validation du dessin

Curseur photo/dessin, mode superposition, gros plans des zones à risque (tête, corps, cases 1 à 5), dessin tourné à 180° tel que l'élève le verra [V]. Générée par `tools/anatomy/validation_page.py`.

### Outils (`tools/anatomy/`)

| Fichier | Rôle |
| --- | --- |
| `lib.py` | Mesures sur la photo, contours lissés (`fit_closed`), dégradés (`tone_curve`, `color_ramp`), veinage (`iso_grain`) |
| `parts.py` | Accastillage en formes paramétrées et dégradés partagés |
| `<id>.py` + `<id>.json` | Script autonome d'un instrument et ses réglages ; écrit `instruments/<id>-anatomy.svg` et `<id>.geometry.json` (valeurs à reporter dans `anatomy-<id>.js`) |
| `nacre.py <id>` | Cuit la nacre des repères de touche (filtre `#ig-nacre` du script de dessin) en images WebP de 128 px intégrées au SVG ; à lancer entre le script de dessin et `raster.py` |
| `raster.py <id>` | Images pré-calculées WebP 1024, 2048 et 4096 px (Chromium : variable `CHROMIUM_BIN`) ; à relancer après toute retouche du dessin |
| `validation_page.py` | Page de validation du dessin |

## Mise en page

La scène est un bandeau large qui ne bouge jamais pendant une page ; tout le reste se range autour sans la déplacer.

### Scène

- Format large 2,39:1 (vue 1000 × 418) [C], réglé pour que les numéros de corde d'une guitare 8 cordes tiennent.
- Hauteur maximale : min(40 dvh, 400 px) en portrait, 52 dvh en paysage court [V].
- Fond : dégradé radial clair (#fff → #eef2f7) plus un tramage fixe de 64 px, qui casse les marches d'escalier du dégradé sans coût GPU [C].

### Disposition

| Format | Disposition |
| --- | --- |
| Téléphone portrait, grand écran | Une colonne centrée verticalement : titre, scène, légende, contrôles, réponses, verdict, rappel [C] |
| Téléphone paysage (hauteur ≤ 600 px) | Scène et contrôles à gauche ; consigne, légende (titre + description) et réponses à droite [C]. Pendant la visite, la légende est centrée en hauteur face à la scène [C] Questions : partage scène/texte 1,25:1 (1:1 jusqu'à 700 px de large, 0,8:1,2 jusqu'à 600 px), verdict et rappel à la même place ; un contenu trop haut défile, jamais coupé en haut (Clément, 14 décembre 2026) [C] |

### Stabilité

- Sur une même page, la scène ne bouge pas d'un pixel : légende, verdict et rappel ont leur hauteur réservée même vides [C].
- D'une page à l'autre, le contenu glisse de l'ancienne position à la nouvelle en 520 ms, `cubic-bezier(.65,0,.35,1)`, au lieu d'une coupure [C].
- Les contrôles de lecture s'effacent en fin de visite sans libérer leur place [V].

### Légende

- Cours animé (scénario d'un cours du manche, `FINGERS_TOUR`) : une phrase sans titre, le mot nouveau écrit `**ainsi**` dans le scénario et affiché en couleur (`.anatomy-word`) ; jamais « Terme : définition » (Clément, 17 décembre 2026) [C]. `\n` force un retour à la ligne ; les insécables viennent de `typography.js` [V].
- Un élément nommé = titre (le terme officiel) + description en mots simples [C]. Titre : police de titre, 1,3 em, couleur `--anatomy-term` du mode (orange #c2410c en Atelier) ; description : 16 px, graisse 600 (14 px en paysage).
- Place réservée : titre + trois lignes (6 em), 46 caractères de large au plus [V]. Entrée : fondu et montée de 6 px en 320 ms [V].

### Contrôles

- Sous la scène, centrés, bien détachés d'elle en paysage : deux boutons ronds identiques côte à côte, Lecture/Pause puis bascule « ×2 » [C].
- « ×2 » : même design que la pause, texte sans gras, plein quand il est actif (`aria-pressed`) [C].
- Dans la barre de navigation : « Passer l'animation » remplace Suivant, « Revoir l'animation » remplace Précédent, symbole à droite du texte [C]. Suivant n'apparaît qu'à la fin de la visite [C].
- États des boutons : nomenclature de `docs/DESIGN-SYSTEM.md` [V].
- Barre de progression comme des « stories » (Clément, 14 décembre 2026) : en haut de l'image (8 px du bord), 3 px de haut, un segment arrondi par étape du scénario ; le segment en cours se remplit au rythme de l'étape (durées mesurées par une exécution à vide du scénario, `tourDurations`) ; le dégradé `--anatomy-bar` court d'un bord à l'autre de la barre, à travers les segments [C].
- Gestes sur l'image, pendant la visite seulement (Clément, 18 décembre 2026, remplace l'appui tenu = pause du 17 décembre) [C] :
  - centre (40 % de la largeur), appui bref ou tenu : pause ou reprise ; pendant la pause, un disque Lecture reste au centre de l'image (tuile `--anatomy-veil`, icône `--anatomy-halo`) ;
  - bord gauche ou droit (30 % chacun, `EDGE`), appui bref : étape précédente ou suivante ; les étapes sautées s'exécutent instantanément, pour retrouver cadrage et numéros ;
  - bord tenu au-delà de 250 ms (`HOLD_MS`) : vitesse ×2 jusqu'au relâcher, sans pause ni changement d'étape ; une pastille « ×2 » s'affiche sous la barre pendant l'appui ;
  - bouton ×2 déjà allumé, ou visite en pause : tenir un bord ne fait rien ;
  - un doigt qui glisse (plus de 12 px) ne déclenche rien ; les boutons Pause et ×2 restent sous la scène pour le clavier et les lecteurs d'écran.
- Barre et gestes n'existent que pendant la visite : en question, on répond par les boutons sous la scène [C].

### Pastilles

- Numéros (corde, case) : rayon 10 à 14 px à l'écran quel que soit le zoom (8 px au moins quand la place manque), toujours à l'endroit, fond couleur de surbrillance, liseré et chiffre couleur `--anatomy-halo`, chiffre gras [V].
- Pastille de note (une note sur le manche) : la même que dans les jeux, couleur `--note-neutral`. Rayon = 0,3 × écart entre deux cordes à l'écran, borné entre 9 et 12 px (10 px au moins si elle porte un chiffre), pour garder la même présence sur tous les formats ; en jeu, le rayon mesuré va de 8 à 11 px (Clément, 18 décembre 2026) [C]. Elle apparaît et disparaît exactement comme en jeu (`interaction.css` : `dot-enter` 240 ms, `dot-leave` 560 ms à ×1,65 en s'effaçant), sonne à chaque pose et peut glisser d'une position à l'autre (`placeDot`, `dropDot`, `glideDot`, `dotR`) [C].
- Diagramme du manche : les cordes s'arrêtent exactement là où commence le sillet, jamais dessus ni au-delà. Sur le dessin réaliste, elles continuent jusqu'aux mécaniques (Clément, 18 décembre 2026) [C].
- Cordes trop serrées pour y poser les numéros : pastilles en colonne à côté du sillet, chacune reliée à sa corde par un trait [V]. La colonne est recalée pour rester dans la scène ; trop haute, elle passe en quinconce. Réglé sur la guitare 8 cordes, en portrait 320 et 390 px et en paysage [C].
- Avant un changement de cadrage, les pastilles s'effacent (300 ms) ; seuls les numéros dont il est question s'affichent [C].

### Textes à ne pas mettre [C]

« Regardez : chaque partie s'allume à son tour », « Une notion à la fois », « Découvrez votre basse », « À vous de repérer », « Touchez son nom », « Un autre exemple. À vous de repérer ! », « Bien repéré ! ». Règle : rien qui décrit ce que l'élève voit déjà ou ce qu'il doit évidemment faire. Une aide utile reste (« Comptez à partir du sillet. »).

## Animation

Une seule scène SVG, filmée par une caméra (centre, zoom, rotation) ; tout mouvement est easé, rien ne coupe, rien ne traîne.

### Caméra

- Un cadrage = un rectangle du monde, cadré avec 8 % de marge [V]. Zoom interpolé en échelle logarithmique [V].
- Intro : zoom avant continu, sans temps mort, jusqu'au début de la rotation [C].
- Rotation de 180° sur place, sans dézoom ; l'instrument peut sortir du cadre en tournant [C]. Ease-in-out quint, 1,7 s.
- Zooms et déplacements : ease-in-out cubique, 1,1 à 1,9 s selon la distance [C].
- Fin de visite : dézoom sur l'instrument entier [C].

### Rythme

- Temps de lecture : une fois le mouvement d’une étape terminé, son texte reste affiché 200 ms par mot, titre compris (`readTime()` d’`anatomy-engine.js` ; règle de Clément du 18 déc. 2026, qui remplace la seconde fixe par texte). Un mot contient au moins une lettre ou un chiffre. L’intro et la reprise étirent leur zoom sur ce temps, sans temps mort [C].
- Une action décrite en général se dit à l’infinitif, pas à l’impératif : « Placer un doigt dans la case », et non « Placez votre doigt ». L’impératif reste pour ce que le joueur fait maintenant (« Écoutez », « À vous de repérer ») [C].
- Vitesse ×2 : seulement pendant la visite, jamais sur les questions [C].
- Pause : l'horloge de la scène s'arrête ; caméra, surbrillances et attentes suivent cette horloge [V].

### Surbrillance dynamique

D'après les vidéos « Surbrillance dynamique » et « easing flash rouge » fournies par Clément.

Règles mises à jour par Clément le 13 décembre 2026 (soir), après réglage sur la basse.

| Temps | Ce qui se passe | Courbe |
| --- | --- | --- |
| 0 → 300 ms | Flash : l'élément apparaît | quad-in `cubic-bezier(.11,0,.5,0)`, pic pointu |
| 0 → 1200 ms | Le fond grandit de 0,72 à 1 (0,96 pour une grande partie) ; la bordure apparaît sans jamais subir ce « plouf » de zoom | ease-out expo `cubic-bezier(.16,1,.3,1)` |
| 300 → 2600 ms | Visite : l'onde part au pic du flash et dure 2,3 s. Elle n'est que le fond, sans bordure orange ni halo blanc, et grandit d'une taille fixe à l'écran (+18 px) quel que soit le zoom. Son fond s'efface jusqu'à 0 % en même temps qu'elle grandit | zoom expo-out, fondu quad-out `cubic-bezier(.5,1,.89,1)` |
| En question | Pas d'onde : respiration continue en sinusoïde, opacité 100 % → 35 % → 100 % sur 2,8 s | sinusoïde |

- Opacité du fond, allégée : corps 14 %, case 18 %, frette 30 %, sillet 25 %, repères de touche 14 % [C].
- Zoom de l'onde lent et très amorti ; flash « punchy » qui pousse ce zoom [C].
- Couleur de surbrillance du mode (`--anatomy-hl`), liseré blanc de part et d'autre du trait, épaisseur fixe à l'écran [C]. Corde : trait épais (7 px) pour que sa couleur se voie sur toutes les touches ; 4 px quand toutes les cordes s'allument ensemble (numéros de corde), sinon elles se touchent. Pas de bord sombre autour de la corde : hors charte (refusé le 14 décembre 2026) [C].
- Écart de 2 px à l'écran, quel que soit le zoom, entre l'élément et son contour (`HL_PAD_PX`), sauf pour les cordes (Clément, 14 décembre 2026) [C].
- Contour sombre et assombrissement du reste de l'instrument : essayés sur la guitare 6 cordes, abandonnés (« lourd », 14 décembre 2026) [C].
- Les numéros de corde s'effacent avant que les numéros de case apparaissent : jamais deux séries de pastilles à la fois [C].
- Un élément à la fois ; la surbrillance précédente disparaît avant la suivante [C].

### Questions

- La caméra reste au cadrage de la page précédente et ne bouge que si le cadrage change [C].
- Ni bonne ni mauvaise réponse ne relance le zoom ; au besoin, la caméra se déplace vers l'élément [C].
- Appui : enfoncement sous le doigt [C].
- Bonne réponse : vert franc d'un coup, rebond (0,94 → 1,07 → 1 en 550 ms), onde verte ; le rappel (titre + description) s'affiche sous les réponses [C].
- Mauvaise réponse : rouge pendant 1 s avec une secousse courte et sèche (420 ms), puis un nouvel exemple au même cadrage [C].
- Le verdict est aussi écrit : la couleur n'est jamais le seul indice [V].

### Mouvement réduit

Si l'appareil le demande, tout est instantané (caméra, surbrillance, glissement entre pages) et la visite reste complète [V].

## Modes d'apparence

Règle impérative de Clément (14 décembre 2026) : toute animation, et tout texte à côté d'elle, reste lisible dans chacun des quatre modes de l'application : Atelier (`light`), Studio nuit (`dark`), Inclusif-contrasté (`accessible`) et Papier (`paper`, niveaux de gris). Cela vaut pour les productions actuelles et futures [C].

- **Aucune couleur en dur** dans le moteur, les données d'instrument ou le CSS d'une animation. Les couleurs sont des réglages `--anatomy-*` de `tokens.css`, définis dans chacun des quatre modes ; le moteur les lit au moment de dessiner (`colors()`). Seul le masque technique du contour (`#000`/`#fff`) fait exception [C].
- **Seuils** : titre ≥ 4,5:1 sur le fond de la page ; chiffre des pastilles ≥ 3:1 sur leur fond (chiffre gras) ; la description garde l'encre du mode (`--ink`). La couleur seule de la surbrillance peut rester sous 3:1 face au fond de scène si un liseré de contraste opposé la porte [C].
- **Surbrillance visible par la clarté**, pas seulement par la teinte : un trait entouré d'un liseré clair. C'est ce qui la garde lisible en gris, pour une perception des couleurs réduite et sur un instrument de la même teinte (la basse 4 est bleue) [C].
- **Papier = aucune couleur** : instrument en gris (`--anatomy-art-filter`), surbrillance et titre en encre [C]. Une impression lancée depuis un autre mode ne bascule pas d'elle-même en Papier (Clément, 14 décembre 2026) [C].
- **Charte de marque** : surbrillance en dégradé de la charte, à 300° : principal #e94647 → #f8a744 en Atelier, secondaire bleu marine #202980 → #57abcf en Studio nuit. Un trait ne peut pas porter de dégradé : la corde et le fil des pastilles prennent un aplat (`--anatomy-hl-line` : #ff5b14 en Atelier, bleu clair #57abcf en Studio nuit, le marine y étant trop sombre) ; les pastilles aussi (`--anatomy-chip`, marine #202980 en Studio nuit pour que le chiffre blanc reste lisible) [C].
- Bonne réponse d'une question en Studio nuit : vert franc #2ecc71 (`--answer-correct`), qui se détache des choix gris [C].
- Une nouvelle animation réutilise ces réglages ; s'il en faut un nouveau, il est défini dans les quatre modes et vérifié par le test [C].

| Mode | Fond de scène | Instrument | Surbrillance | Titre |
| --- | --- | --- | --- | --- |
| Atelier | blanc | couleur | dégradé #e94647 → #f8a744, corde et pastilles #ff5b14 | #c2410c (4,7:1) |
| Studio nuit | bleu nuit | couleur | dégradé #202980 → #57abcf, corde #57abcf, pastilles #202980 | #7cc0e0 (8,7:1) |
| Inclusif-contrasté | blanc | couleur | #111827 | #005a9c (6,3:1) |
| Papier | blanc neutre | gris | #111 | #222 (13:1) |

Vérification : `tests/anatomy-themes.test.mjs` (réglages présents dans les quatre modes, contrastes, Papier sans couleur, aucune couleur en dur dans `anatomy-*.js` ni dans le CSS de la scène). À la validation visuelle : une capture par mode, plus la même capture passée en gris [C].

## Performance mobile

Cible : Moto g35 5G. Une animation qui y rame n'est pas finie.

- Pendant tout mouvement de caméra, la scène affiche une image du dessin, jamais le vectoriel [V].
- Images pré-calculées hors ligne (WebP 1024, 2048 et 4096 px, `tools/anatomy/raster.py`), peintes dans un canvas ; jamais de rastérisation du SVG dans le navigateur (elle bloquait 0,4 s puis 1,8 s) [C].
- À l'arrêt depuis 150 ms : image si elle est aussi fine que l'écran, sinon vectoriel net [V]. Les surbrillances vivent sur leur propre calque SVG [V].
- Une scène quittée s'arrête et rend le dessin vectoriel partagé (`dispose`) : sinon sa minuterie le ré-affiche dans la page suivante (bug « plusieurs basses ») [C].
- On n'anime que `transform` et `opacity` ; aucun filtre ni texture calculée animé [P].

Mesure avant chaque aperçu montré [P] :

| Mesure | Comment | Seuil |
| --- | --- | --- |
| Coût de dessin moyen, toute la visite | Chromium, écran simulé 390 px de large, densité 2,75 | ≤ 15 ms par seconde (basse : 12) |
| Coût d'un dessin vectoriel entier | Chromium, zoom ×4, densité 2, CPU ÷4 | au niveau de la basse (90 ms ; guitare 6 : 71) |
| Pire seconde | même trace | ≤ 50 ms (basse : 44) |
| Essai réel | lab, Moto g35 et iPhone 15 | aucune saccade visible |

Ces seuils viennent de la basse sur Chromium ; ils restent à confirmer sur un vrai g35.

## Vocabulaire et textes

- Règles de AGENTS.md et `docs/GLOSSAIRE.md` : terme expliqué en mots simples, puis toujours le terme officiel ; animation d'explication avant le premier exercice d'un terme avancé ; label `terme:a-expliquer` dans la roadmap [C].
- Ordre pédagogique : une notion s'appuie sur la précédente. Le sillet est présenté comme la case 0 « à vide » avant les numéros de case et les repères de touche [C].
- Vouvoiement, `docs/ECRITURE.md` [V]. Aucun mot orphelin, insécables avant « : ; ? ! » : posées par `typography.js`, jamais à la main [V].
- Texte d'un élément : titre = le terme ; description = une phrase, au plus 3 lignes sur téléphone ; démonstratif quand l'élément est montré (« Ce repère de touche a deux points… ») [C].
- Les légendes qui dépendent de l'instrument (nombre de cordes, cases marquées) sont générées depuis ses données [P].
- Voix off : non implémentée [C].

## Template

Trois couches [P] :

- `anatomy-engine.js`, le moteur commun : horloge, caméra, image pendant les mouvements, surbrillance, pastilles, légende, glissement. Il ne change pas pour ajouter un instrument ;
- `anatomy-<id>.js`, les données d'un instrument : géométrie mesurée, identifiants du dessin, cadrages ;
- le scénario, décrit en données (`DEFAULT_TOUR` du moteur, ou `tour` dans les données) : quoi montrer, pas comment l'animer.

Ajouter un instrument : `anatomy-<id>.js`, une ligne dans `anatomy-instruments.js`, le dessin et ses trois images dans `instruments/`, ces fichiers dans `sw.js` et `tools/package.mjs`, l'instrument dans `tests/anatomy.test.mjs` et `tools/qa/anatomy.py` (`INSTRUMENTS` ; la visite complète reste sur l'instrument de référence, `ANATOMY_REFERENCE`). Le cours « Votre instrument » prend la visite dès que l'instrument est enregistré.

Un instrument porte plusieurs scénarios (`TOURS` du moteur) : `instrument`, la visite de « Votre instrument », et `fingers`, le cours « Situer une note » (Niveau 0, ex-gd-02, `fingersPages` de `beta-courses.js`). Une page choisit le sien par `anatomy.tour` ; ses questions se posent sur le diagramme du manche, avec des exemples de rechange (`anatomy.examples`) et une aide après une erreur (`anatomy.help`). Le cours fournit `playNote` pour le son des pastilles.

Contrat d'un instrument (valeurs de la basse) :

```js
export default {
  id: 'bass4',
  art: './instruments/bass4-anatomy.svg',
  strings: 4, // corde 1 = aiguë
  bounds: [-4, -8, 1204, 356],
  nut: [961.25, 963.75],
  // Une frette = [x en haut, x en bas] : droite si égaux, en éventail sinon (guitare 8 cordes).
  frets: [[909.99, 909.99] /* … */],
  neck: { top: [0.014619, 140.79], bottom: [-0.018394, 215.417] },
  stringLines: [[0.011819, 149.288] /* … de la plus grave à la plus aiguë */],
  bridge: 73.5,
  inlays: [[839.95, 177.8, 3.05, 3] /* x, y, rayon, case */],
  parts: { body: 'bo-body', head: 'bo-head', neck: 'bo-fb' }, // sans head si sans tête
};
```

Champs obligatoires aussi : `name` et `short` (« basse électrique », « basse »), qui alimentent les légendes générées.

Champs facultatifs :

| Champ | Rôle | Par défaut |
| --- | --- | --- |
| `nutLine: [x haut, x bas]` | Frette zéro oblique (frettes en éventail) | sillet droit, `nut[0]` |
| `bridge: [x, …]` | Un pontet par corde, index 0 = corde du haut sur la photo | un seul nombre |
| `inlayCells`, `twelve` | Cases des repères à un point, case du repère à deux points | `[3, 5, 7, 9]`, 12 |
| `frames`, `captions`, `tour` | Cadrages, légendes ou scénario remplacés | générés |
| `rasters` | Largeurs des images pré-calculées | `[1024, 2048, 4096]` |
| `closeZoom` | Zoom des gros plans | 4 |

Instrument sans tête (guitare 8 cordes) : l'étape « tête » est sautée et la question sur les parties ne propose pas « Tête » (décision de Clément, 13 décembre 2026) ; les deux suivent `parts`.

## Procédure

Trois validations de Clément : le dessin, la préproduction, le rendu. Rien n'est codé dans l'appli ni commité avant la troisième. Source : le protocole d'animation pédagogique validé par Clément (17 et 18 décembre 2026), qui reprend le fil de la basse 4 cordes.

### Phase 1 : le brief

1. **Écrire le brief** en étapes numérotées : chaque étape est un mouvement de caméra, une surbrillance avec sa phrase courte, ou un bouton qui apparaît ; puis les questions.
2. **Préciser le cadre** : animation pédagogique interactive dans l'appli, pas une vidéo.
3. **Tracer le parcours de l'élève** : ce qu'il a vu avant (premier lancement, visite de l'interface, « Votre instrument », découvertes, tutoriels, autres animations) et ce qui l'attend après. Ce qui est déjà expliqué se rappelle en une demi-phrase ; tout le reste s'explique, une notion par étape. Au Niveau 0, aucune étape ne suppose un savoir qu'on n'a pas donné.
4. **Recenser les termes techniques** de chaque étape, vérifier qu'ils sont dans `docs/GLOSSAIRE.md`, et ranger les notions pour que chacune s'appuie sur la précédente.

### Phase 2 : le dessin (validation 1)

5. **Partir de l'existant** : réutiliser tout élément déjà vectorisé (dessin de l'instrument, pièces de `anatomy-<id>.js`) au lieu de revectoriser la même image. Pour un nouvel instrument : analyser la photo (fond, angle du manche, logos, pièces coupées, type de touche, frettes droites ou en éventail, repères), vectoriser avec `tools/anatomy/` (section Vectorisation), puis écrire ses données et vérifier sur une capture que surbrillances et pastilles tombent pile.
6. **Publier la page de validation des seuls éléments nouveaux**, se relire au zoom ×7. **Validation 1 : dessin.** Sautée si l'animation n'ajoute aucun élément dessiné.

### Phase 3 : la préproduction (validation 2)

7. **Écrire le dossier de préproduction**, selon la procédure de préproduction de la bibliothèque de vocabulaire vidéo de Clément :
   - **Intention** : objectif pédagogique, élève visé, message, ton, format, références, critère de réussite.
   - **Séquencier** : un moment par ligne, avec son texte affiché (une phrase, deux au plus, 3 lignes au plus sur téléphone).
   - **Découpage technique** : un plan par ligne, en colonnes Plan, Début–fin, Ce qu'on voit, Cadrage, Mouvement et effet, Transition, Son, Intention.
   - **Mouvement** : uniquement le vocabulaire maison de la charte Le Compositeur (§6 Mouvement), nommé avec les termes de la bibliothèque ; durées et courbes par défaut de la charte, tempo fixé dans le dossier. Aucun effet hors univers sans l'accord de Clément.
   - **Statut** de chaque élément : validé, proposé ou à trancher.
   - **Questions** : ce qui surbrille, la consigne, les choix, la phrase après une bonne réponse, l'aide après une erreur.
8. **Écrire pour l'élève** : ton engageant et adulte, au vouvoiement. Un mot nouveau s'introduit dans une phrase naturelle, le mot en couleur, jamais sous la forme « Terme : définition ». Une fois expliqué, on emploie toujours le terme officiel.
9. **Retirer les textes inutiles** : rien qui décrit ce que l'élève voit déjà ou ce qu'il doit évidemment faire.
10. **Validation 2** : Clément valide l'intention, le séquencier, le découpage et les textes sur document, avant tout aperçu.

### Phase 4 : le rendu (validation 3)

11. **Montrer d'abord les images fixes** : une image clé par plan du découpage, capturée dans le vrai moteur, puis le storyboard ; l'animatique (images calées sur le son) seulement si le rythme est en doute. **Puis monter l'aperçu dans le vrai moteur** (`anatomy-engine.js`), en trois cadres (téléphone portrait, téléphone paysage, grand écran) qui suivent le redimensionnement. Les ajouts au moteur se font dans le moteur commun.
12. **Passer la liste de contrôle** ci-dessous.
13. **Faire une capture par mode d'apparence** (Atelier, Studio nuit, Inclusif-contrasté, Papier).
14. **Mesurer la performance** avant chaque aperçu montré.
15. **Itérer sur l'aperçu seul**, sans commit, sans tests, sans CI ; Clément regroupe ses retours en un message par tour. **Validation 3 : rendu.**

### Phase 5 : l'intégration

16. **Une seule passe** : code, tests (`tests/anatomy.test.mjs`), recette navigateur `ANATOMY_INSTRUMENTS=<id> python3 tools/qa/anatomy.py` (portrait, paysage, bureau, mouvement réduit, scène immobile, rien ne dépasse), cohérence UI, formatage, un fichier `changes/<identifiant>.json`, commit, PR vers `sandbox/dft`, CI. Une PR par animation, fusionnées une par une.
17. **Essai réel** sur le lab : Moto g35 et iPhone 15. Une animation qui saccade sur le g35 n'est pas finie.
18. **Reporter chaque nouvelle correction de Clément** dans ce fichier, pour qu'aucune animation suivante ne la refasse.

Ordre des instruments : guitare 6 cordes, basses 5 et 6 cordes, guitares 7 et 8 cordes. Intégrés : guitare 6 cordes, basse 5 cordes, basse 6 cordes, guitare 7 cordes, guitare 8 cordes.

### Liste de contrôle avant de montrer un aperçu

- [ ] Aucun zigzag au zoom ×7, aucun aplat sur une courbe, bouts de touche arrondis
- [ ] Frettes coupées au bord de la touche, aucune ombre résiduelle, aucun logo
- [ ] Bois sans lignes droites ni pixels, vernis brillant, bois clair sans paliers sales
- [ ] Accastillage en formes nettes, pièces de même nature à la même taille
- [ ] Cordes centrées et visibles en vue entière, frettes d'une seule teinte
- [ ] Fond sans marches d'escalier
- [ ] Scène immobile pendant toute la page, glissement entre pages
- [ ] Intro sans temps mort, rotation sans dézoom, 200 ms de lecture par mot après chaque mouvement
- [ ] Actions générales à l’infinitif, impératif seulement pour ce que le joueur fait maintenant
- [ ] Titre coloré + description, aucune mention inutile
- [ ] Contrôles ronds côte à côte, Passer/Revoir à la place de Suivant/Précédent
- [ ] Surbrillance : onde = fond seul (+18 px fixes, 2,3 s, jusqu'à 0 %), bordure sans « plouf », écart de 2 px, fonds allégés
- [ ] Questions : pas de re-zoom, ×2 désactivé, respiration sinusoïdale sans onde, vert franc, rouge 1 s
- [ ] Numéros de corde effacés avant les numéros de case, toutes les pastilles dans la scène (portrait 320 px compris)
- [ ] Paysage : légende centrée, rien de masqué ni collé
- [ ] Coût de dessin sous les seuils
- [ ] Barre stories en haut, segments au rythme des étapes ; centre touché = pause, bord touché = étape, bord tenu = ×2
- [ ] Une capture par mode d'apparence (Atelier, Studio nuit, Inclusif-contrasté, Papier) + une en gris : surbrillance, pastilles et textes lisibles

## Particularités des autres photos

| Instrument | Photo | Touche et repères | Difficultés propres |
| --- | --- | --- | --- |
| Guitare 6 cordes | 2262 × 736, fond transparent | Érable clair, points noirs, 12 à deux points | Logo de tête, corps orange-rouge, vibrato et plaque chargés |
| Basse 5 cordes | 2600 × 862, fond transparent | Très sombre, points décalés | Logo de tête, tête noire brillante, mécaniques en deux rangées |
| Basse 6 cordes | 2398 × 698, fond blanc | Palissandre, petits points décalés | Logo de tête, corps flammé, touche qui entre dans le corps |
| Guitare 7 cordes | 2048 × 1158, fond transparent | Érable clair, points noirs décalés | Tête inversée avec logo, tête et corps orange |
| Guitare 8 cordes | 2709 × 1126, fond transparent | Érable moucheté, petits points sur les bords, frettes en éventail | Sans tête, 8 cordes très serrées au sillet, corps rouge |

Constats visuels du 13 décembre 2026, à mesurer à l'étape 2.
