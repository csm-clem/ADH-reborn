# Animations pédagogiques : charte, template et procédure

Charte validée par Clément le 13 décembre 2026, tirée de ses corrections sur la visite animée de la basse 4 cordes (PR 11 et 15, `bass-anatomy.js`). Une nouvelle animation qui l'applique ne doit pas reproduire une correction déjà faite.

Origine des règles : **[C]** consigne ou correction explicite de Clément ; **[V]** choix fait pendant la visite de la basse et validé par Clément ; **[P]** proposition validée le 13 décembre 2026.

## Vectorisation

Le dessin est validé seul, sur une page dédiée, avant d'écrire la moindre animation [C]. Il reste photoréaliste : c'est la photo de l'app retracée, pas une illustration.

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

### Positions mesurées, pas calculées

- Frettes, repères de touche, cordes et sillet sont relevés sur la photo au sous-pixel et stockés en coordonnées « monde » [V].
- Les frettes s'arrêtent pile au bord de la touche, en haut comme en bas [C].
- Le sillet est la fine barre claire de la photo [V].

### Matières

- Vernis brillant, pas « caoutchouc » : reflets francs presque blancs, liseré lumineux qui suit les bords, dégradé de volume [C].
- Bois : veinage vectoriel irrégulier (fines lentilles ondulées de plusieurs teintes et opacités). Jamais de lignes horizontales régulières [C], jamais de texture calculée par le navigateur (`feTurbulence` : pixelisée au zoom et coûteuse) [C].
- Ombres : seulement celles qui ont une cause visible (pied des clés). Aucune ombre résiduelle de la photo [C].

### Fichier livré

- `instruments/<id>-anatomy.svg`, viewBox en unités « monde », coordonnées arrondies à 0,1 (0,01 pour les contours principaux) [V].
- Identifiants obligatoires (contrat avec le moteur) : contours des parties surlignées (`bo-body`, `bo-head`, `bo-fb` pour la basse), groupes des cordes, frettes, repères de touche et sillet [V]. Préfixe neutre pour les nouveaux instruments : `ia-*` [P].
- Poids visé : environ 50 Ko compressé. Au plus 3 filtres de flou, statiques, jamais animés [V].
- Les scripts de vectorisation vivent dans `tools/anatomy/`, autonomes (aucun fichier intermédiaire hors du dépôt), avec un fichier de réglages par instrument. Le script et le SVG qu'il produit changent dans le même commit (décision de Clément, 13 décembre 2026).

### Page de validation du dessin

Curseur photo/dessin, mode superposition, gros plans des zones à risque (tête, corps, cases 1 à 5), dessin tourné à 180° tel que l'élève le verra [V].

## Mise en page

La scène est un bandeau large qui ne bouge jamais pendant une page ; tout le reste se range autour sans la déplacer.

### Scène

- Format large 2,5:1 (vue 1000 × 400) [C].
- Hauteur maximale : min(40 dvh, 400 px) en portrait, 52 dvh en paysage court [V].
- Fond : dégradé radial clair (#fff → #eef2f7) plus un tramage fixe de 64 px, qui casse les marches d'escalier du dégradé sans coût GPU [C].

### Disposition

| Format | Disposition |
| --- | --- |
| Téléphone portrait, grand écran | Une colonne centrée verticalement : titre, scène, légende, contrôles, réponses, verdict, rappel [C] |
| Téléphone paysage (hauteur ≤ 600 px) | Scène et contrôles à gauche ; consigne, légende (titre + description) et réponses à droite [C]. Pendant la visite, la légende est centrée en hauteur face à la scène [C] |

### Stabilité

- Sur une même page, la scène ne bouge pas d'un pixel : légende, verdict et rappel ont leur hauteur réservée même vides [C].
- D'une page à l'autre, le contenu glisse de l'ancienne position à la nouvelle en 520 ms, `cubic-bezier(.65,0,.35,1)`, au lieu d'une coupure [C].
- Les contrôles de lecture s'effacent en fin de visite sans libérer leur place [V].

### Légende

- Un élément nommé = titre (le terme officiel) + description en mots simples [C]. Titre : police de titre, 1,3 em, orange #e8540f ; description : 16 px, graisse 600 (14 px en paysage).
- Place réservée : titre + trois lignes (6 em), 46 caractères de large au plus [V]. Entrée : fondu et montée de 6 px en 320 ms [V].

### Contrôles

- Sous la scène, centrés, bien détachés d'elle en paysage : deux boutons ronds identiques côte à côte, Lecture/Pause puis bascule « ×2 » [C].
- « ×2 » : même design que la pause, texte sans gras, plein quand il est actif (`aria-pressed`) [C].
- Dans la barre de navigation : « Passer l'animation » remplace Suivant, « Revoir l'animation » remplace Précédent, symbole à droite du texte [C]. Suivant n'apparaît qu'à la fin de la visite [C].
- États des boutons : nomenclature de `docs/DESIGN-SYSTEM.md` [V].

### Pastilles

- Rayon 10 à 14 px à l'écran quel que soit le zoom, toujours à l'endroit, fond orange, liseré blanc, chiffre blanc gras [V].
- Cordes trop serrées pour y poser les numéros : pastilles en éventail à côté, chacune reliée à sa corde par un trait [V].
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

- Chaque texte reste affiché 2 s de plus que le mouvement qui l'accompagne [C].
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
- Couleur #ff5b14, liseré blanc et contour sombre autour du trait, épaisseur fixe à l'écran ; pendant la surbrillance d'une partie, le reste de l'instrument est légèrement assombri (décision de Clément, 13 décembre 2026, pour les instruments orange ou rouges ; rendu à valider en aperçu sur la guitare 6 cordes).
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

## Performance mobile

Cible : Moto g35 5G. Une animation qui y rame n'est pas finie.

- Pendant tout mouvement de caméra, la scène affiche une image du dessin, jamais le vectoriel [V].
- Image calculée deux fois au chargement : basse définition (zoom 1,4), puis haute définition (zoom 3,5, au plus 4096 px de large) [V].
- À l'arrêt depuis 150 ms : image si elle est aussi fine que l'écran, sinon vectoriel net [V].
- On n'anime que `transform` et `opacity` ; aucun filtre ni texture calculée animé [P].

Mesure avant chaque aperçu montré [P] :

| Mesure | Comment | Seuil |
| --- | --- | --- |
| Coût de dessin moyen, toute la visite | Chromium, écran simulé 390 px de large, densité 2,75 | ≤ 15 ms par seconde (basse : 12) |
| Pire seconde | même trace | ≤ 50 ms (basse : 44) |
| Essai réel | lab, Moto g35 et iPhone 15 | aucune saccade visible |

Ces seuils viennent de la basse sur Chromium ; ils restent à confirmer sur un vrai g35.

## Vocabulaire et textes

- Règles de AGENTS.md et `docs/GLOSSAIRE.md` : terme expliqué en mots simples, puis toujours le terme officiel ; animation d'explication avant le premier exercice d'un terme avancé ; label `terme:a-expliquer` dans la roadmap [C].
- Ordre pédagogique : une notion s'appuie sur la précédente. Le sillet est présenté comme la case 0 « à vide » avant les numéros de case et les repères de touche [C].
- Vouvoiement, `docs/ECRITURE.md` [V]. Espaces insécables avant « : ? ! » [V].
- Texte d'un élément : titre = le terme ; description = une phrase, au plus 3 lignes sur téléphone ; démonstratif quand l'élément est montré (« Ce repère de touche a deux points… ») [C].
- Les légendes qui dépendent de l'instrument (nombre de cordes, cases marquées) sont générées depuis ses données [P].
- Voix off : non implémentée [C].

## Template

Trois couches [P] : un moteur commun (horloge, caméra, image pendant les mouvements, surbrillance, pastilles, légende, glissement), les données d'un instrument (géométrie mesurée, identifiants du dessin, cadrages) et un scénario décrit en données (quoi montrer, pas comment l'animer). Le moteur se sépare de `bass-anatomy.js` avec le premier nouvel instrument.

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
  parts: { body: 'bo-body', head: 'bo-head', neck: 'bo-fb' }, // head: null si sans tête
};
```

Instrument sans tête (guitare 8 cordes) : l'étape « tête » est sautée et la question sur les parties ne propose pas « Tête » (décision de Clément, 13 décembre 2026).

## Procédure

Trois validations de Clément : le dessin, le scénario, le rendu. Rien n'est commité avant la troisième.

1. **Cadrer.** Écrire le scénario en étapes numérotées. Recenser les termes techniques et vérifier qu'ils sont dans le glossaire.
2. **Analyser la photo.** Fond (blanc ou transparent), angle du manche, logos, pièces coupées par le cadre, type de touche, frettes droites ou en éventail, repères centrés ou décalés.
3. **Vectoriser** avec `tools/anatomy/` (section Vectorisation).
4. **Publier la page de validation du dessin**, se relire au zoom ×7. **Validation 1 : dessin.**
5. **Écrire les données de l'instrument** ; vérifier sur une capture que surbrillances et pastilles tombent pile.
6. **Faire tourner le scénario** dans un aperçu à trois cadres (téléphone portrait, téléphone paysage, grand écran), qui s'ajustent au redimensionnement. **Validation 2 : scénario et textes.**
7. **Itérer sur l'aperçu seul**, sans commit, sans tests, sans CI ; une capture suffit. Demander à Clément de regrouper ses retours.
8. **Mesurer la performance** avant chaque aperçu montré.
9. **Validation 3 : rendu.** Puis une seule passe d'intégration : code, tests, recette navigateur (portrait, paysage, bureau, mouvement réduit, scène immobile, rien ne dépasse), cohérence UI, formatage, commit, PR vers `sandbox/dft`, CI.
10. **Essai réel** sur le lab : Moto g35 et iPhone 15.

Ordre des instruments : guitare 6 cordes, basses 5 et 6 cordes, guitares 7 et 8 cordes. Tous sont à faire.

### Liste de contrôle avant de montrer un aperçu

- [ ] Aucun zigzag au zoom ×7, aucun aplat sur une courbe, bouts de touche arrondis
- [ ] Frettes coupées au bord de la touche, aucune ombre résiduelle, aucun logo
- [ ] Bois sans lignes droites ni pixels, vernis brillant
- [ ] Fond sans marches d'escalier
- [ ] Scène immobile pendant toute la page, glissement entre pages
- [ ] Intro sans temps mort, rotation sans dézoom, +2 s de lecture par texte
- [ ] Titre coloré + description, aucune mention inutile
- [ ] Contrôles ronds côte à côte, Passer/Revoir à la place de Suivant/Précédent
- [ ] Surbrillance : onde = fond seul (+18 px fixes, 2,3 s, jusqu'à 0 %), bordure sans « plouf », fonds allégés
- [ ] Questions : pas de re-zoom, ×2 désactivé, respiration sinusoïdale sans onde, vert franc, rouge 1 s
- [ ] Numéros de corde effacés avant les numéros de case
- [ ] Paysage : légende centrée, rien de masqué ni collé
- [ ] Coût de dessin sous les seuils

## Particularités des autres photos

| Instrument | Photo | Touche et repères | Difficultés propres |
| --- | --- | --- | --- |
| Guitare 6 cordes | 2262 × 736, fond transparent | Érable clair, points noirs, 12 à deux points | Logo de tête, corps orange-rouge, vibrato et plaque chargés |
| Basse 5 cordes | 2600 × 862, fond transparent | Très sombre, points décalés | Logo de tête, tête noire brillante, mécaniques en deux rangées |
| Basse 6 cordes | 2398 × 698, fond blanc | Palissandre, petits points décalés | Logo de tête, corps flammé, touche qui entre dans le corps |
| Guitare 7 cordes | 2048 × 1158, fond transparent | Érable clair, points noirs décalés | Tête inversée avec logo, tête et corps orange |
| Guitare 8 cordes | 2709 × 1126, fond transparent | Érable moucheté, petits points sur les bords, frettes en éventail | Sans tête, 8 cordes très serrées au sillet, corps rouge |

Constats visuels du 13 décembre 2026, à mesurer à l'étape 2.
