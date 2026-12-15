# Daily Fretboard Trainer — Journal des modifications

⭐️ Nouveautés · ⚙️ Améliorations · 🐛 Corrections · 🎉 Événements

Les entrées décrivent uniquement les versions publiées en live. Les essais intermédiaires restent dans le bac à sable et sont regroupés lors de leur promotion. Historique rédigé depuis les rapports du dépôt ; aucune date non corroborée n’est ajoutée.

## v0.40 — Votre instrument animé

- ⚙️ « Votre instrument » se termine avec la visite animée : les trois anciennes pages « à vide » et leurs mini-manches sont retirées. La case 0 reste expliquée dans la visite et dans « Le diagramme du manche ».
- ⚙️ Les résultats Arcade affichent un score progressif, des statistiques enchaînées sans rupture et un record jaune pastel célébré par de discrets éclats autour du chiffre.
- 🐛 Les fondus restent hors des cases jouables ; la fin du manche est plus réaliste. Les mini-leçons de 12 cases occupent leur cadre, celles de 24 cases gardent un frettage proportionnel et des cibles larges.
- 🐛 Protection contre les appuis répétés et les réponses périmées. Les records de série sont propres à chaque instrument et accordage ; les nouvelles zones Arcade se découvrent avant les alternances et le mélange.
- ⭐️ Affichage mixte des dièses et bémols, article explicatif, réglages de réinitialisation simplifiés, import illustré et album de succès plus dense avec une édition musicale distincte.
- ⚙️ Résultats Parcours et Arcade harmonisés en conservant leurs fonctions et animations. Trois planches de transitions permettent de comparer de nouvelles entrées en jeu.
- ⚙️ Les planches Arcade comparent l’arrivée et la sortie de l’écran entier entre menu et jeu, avec texte blanc et comparaison des zooms du titre.
- ⚙️ Les cartes Succès adoptent les cinq fonds de collection et 59 nouvelles illustrations, avec reflets sur toute la carte, critères au verso et commandes interactives conservées.
- 🐛 Les cartes Succès gardent des commandes contrastées et tout leur contenu lisible dans le thème accessible, y compris les cartes Légendaires.
- 🐛 Les cartes musicales gardent leurs commandes et leur numéro entièrement visibles sur les petits écrans et dans le thème accessible.
- ⚙️ La publication des essais réutilise les fichiers inchangés du lab et réduit les commandes FTPS, avec vérification et reprise après interruption.
- ⚙️ Le lancement adopte la transition validée : zoom énergique, texte blanc en zoom continu et sortie descendante, orange en Arcade et bleue en Parcours. Les pauses et le mouvement réduit sont respectés.
- 🐛 Après le lancement Parcours, la première note reste visible sur le manche à 24 cases, même si elle se trouve près des dernières frettes.
- ⚙️ HUD partagé avec relance directe, résultats Arcade et records distincts fiabilisés, espacements et transition communs améliorés.
- ⚙️ Composants et comportements communs pour les HUD, actions et résultats ; espacements centralisés et galerie interne interactive des composants réels.
- ⚙️ Contrôles automatisés des commandes partagées, thèmes, formats et captures de référence pour prévenir les divergences visuelles.
- ⚙️ Commandes de jeu simplifiées, réglages compacts, pause avec relance, résultats expliqués, bonus à 25 notes et confort des manches et du paysage.
- 🐛 La roue chromatique en paysage conserve des cibles distinctes de 44 px, toutes visibles ; recettes des nouveaux libellés et badges mises à jour.
- ⚙️ Découverte et exploration nommées, leçons grave/aigu et unissons, trajectoire Arcade et résultats avec nouveau barème et bilan de maîtrise.
- 🐛 La carte de résultat enrichie reste entièrement accessible en mode paysage sur les écrans de faible hauteur.
- ⚙️ En notation Do · Ré · Mi, les octaves suivent la convention française : la corde grave de la guitare est Mi1 et le La du diapason La3. En C · D · E, rien ne change (E2, A4). Les Réglages expliquent l’équivalence.
- 🐛 Sur les petits téléphones en portrait, la roue des réponses tient dans son cadre et ne recouvre plus le lien « Afficher les noms… ».
- 🐛 Les titres du Niveau 1 nomment la corde réelle (« Le long de la corde 6 ») au lieu de « votre première corde », qui se confondait avec la corde 1. La leçon sur l’aigu parle de numéros de case plus grands, et non de « grandes cases ».
- ⚙️ Téléphone à l’horizontale : le manche et la consigne passent à gauche, la roue des réponses à droite. Tout tient à l’écran sans défiler.
- ⚙️ Vocabulaire simplifié : les écrans et les succès ne parlent plus de bilan, couverture, famille, contrat ou synthèse, mais d’exercice final, de récapitulatif et de positions réussies. « Repère » désigne seulement les points fixes du manche ; vos acquis s’appellent désormais vos notes.
- ⭐️ Basse 4 cordes : le cours « Votre instrument » commence par une visite animée de la basse (rotation, zooms, chaque partie mise en surbrillance avec son nom et une phrase courte, le sillet présenté comme case 0), puis des questions animées. Une bonne réponse s’affiche en vert avec un rappel de l’élément ; une mauvaise reste rouge une seconde avant un nouvel exemple.
- ⚙️ Réponses des cours animées : la réponse s’enfonce sous le doigt, la bonne rebondit en vert avec une onde, la mauvaise tremble brièvement en rouge pendant une seconde avant un nouvel exemple.
- ⚙️ Visite de la basse : format large adapté au téléphone, vitesse ×1 ou ×2, bouton pause rond et « Passer l’animation », surbrillance qui jaillit en onde puis pulse nettement, numéros de corde en éventail lisibles, bout du manche arrondi au sillet.
- ⚙️ Visite de la basse : l’animation ne bouge plus quand vous répondez et glisse d’une page à l’autre ; flash au pic suivi d’une onde lente ; « Passer l’animation » et « Revoir l’animation » dans la barre du bas ; ×2 en bouton rond à côté de la pause ; repères de touche des cases 3, 5, 7 et 9 ; la caméra reste zoomée d’une question à l’autre.
- ⚙️ Tous les boutons réagissent nettement à l’appui : ils s’enfoncent légèrement sous le doigt. Le survol n’apparaît plus qu’à la souris, et un bouton désactivé a le même gris, que son option soit active ou non.
- ⚙️ Consignes plus claires : une seule façon de nommer une position du manche, des questions « Quelle note ? » sans le mot hauteur, des indices au vouvoiement, des découvertes rédigées de la même manière pour chaque note, et l’Arcade expliquée en trois règles.
- ⚙️ Théorie : une case vaut un demi-ton, et l’app le dit. Le chiffre d’octave est expliqué à sa première apparition. Les dièses et bémols sont présentés comme une case au-dessus ou au-dessous d’une note. Le guide des noms de notes précise quelles tonalités contiennent quels dièses et bémols.
- ⚙️ Sur un appareil réglé en français, la configuration propose Do · Ré · Mi par défaut.
- ⚙️ Visite de la basse plus fluide sur les téléphones d’entrée de gamme : pendant les mouvements de caméra et en vue d’ensemble, le dessin est affiché sous forme d’image calculée une fois ; le dessin vectoriel net revient à l’arrêt sur les vues très rapprochées.
- ⚙️ Dans la visite de la basse, les boutons pause et ×2 suivent la même apparence que les autres boutons ronds : ×2 activé s’affiche comme un bouton enclenché, et les réponses s’enfoncent comme tous les boutons.
- ⚙️ Les pages de cours n’affichent plus la mention « Une notion à la fois ».
- ⚙️ Visite de la basse : plus de saccade au démarrage (images de la basse préparées à l’avance) ; surbrillances plus légères, au contour fixe, avec une onde de taille constante qui laisse voir l’instrument en s’effaçant ; dans les questions, une respiration douce sans onde ; les numéros de corde s’effacent avant les numéros de case.
- ⭐️ Guitare électrique 6 cordes : le cours « Votre instrument » commence par la visite animée de la guitare, avec son dessin détaillé, puis une question par élément.
- ⭐️ Basse électrique 5 cordes : le cours « Votre instrument » commence par la visite animée de la basse, avec son dessin détaillé, puis une question par élément.
- ⭐️ Basse électrique 6 cordes : le cours « Votre instrument » commence par la visite animée de la basse, avec son dessin détaillé, puis une question par élément.
- ⭐️ Guitare électrique 8 cordes : le cours « Votre instrument » commence par la visite animée de la guitare, avec son dessin détaillé (instrument sans tête, frettes en éventail), puis une question par élément.
- ⚙️ Visites animées : le contour de surbrillance laisse un léger espace autour de l’élément mis en avant, quel que soit le zoom ; la scène passe au format 2,39:1 et les numéros de corde restent toujours dans la scène, même sur un petit écran.
- 🐛 Visite de la basse : revoir l’animation en enchaînant très vite Précédent et Suivant n’affiche plus plusieurs basses à la fois.
- 🐛 Sur grand écran, la scène ne bouge plus d’un pixel quand le rappel de la case 12 s’affiche après une bonne réponse.
- 🐛 Questions sur l’instrument, téléphone à l’horizontale : le titre n’est plus coupé en haut et la consigne, les réponses et le rappel tiennent à l’écran, y compris sur les petits téléphones.
- ⭐️ Guitare électrique 7 cordes : le cours « Votre instrument » commence par la visite animée de la guitare, avec son dessin détaillé, puis une question par élément.
- ⚙️ La visite animée de l’instrument suit l’apparence choisie : scène sombre et surbrillance bleu marine en Studio nuit, surbrillance noire très contrastée en Inclusif-contrasté, instrument en gris en Papier. Les titres de légende sont plus lisibles.
- ⚙️ La visite animée de l’instrument a une barre de progression comme des stories : un segment par étape, en haut de l’image. Touchez le bord gauche de l’image pour revenir à l’étape précédente, le bord droit pour passer à la suivante. La surbrillance reprend les dégradés de la charte, la corde surlignée est plus épaisse et la bonne réponse ressort mieux en Studio nuit.

## v0.39 — Arcade, confort du manche et réglages

- 🐛 Les sections Aide et Sauvegardes séparent chaque réglage par un trait discret, sans trait ajouté sous leur titre.
- 🐛 Le manche est centré lorsqu’il tient à l’écran ; sa scrollbar apparaît seulement en cas de débordement. En tournant l’écran, la pastille à nommer reste visible.
- ⚙️ Les introductions aux manches de 12 et 24 cases utilisent la largeur disponible et conservent une hauteur lisible de 240 pixels.
- ⚙️ Les boutons retrouvent le dégradé orange–rouge demandé, puis orange–bleu au survol.
- 🐛 Le manche s’arrête après la 24e frette, sans fausse case ni fondu, avec une terminaison légèrement arrondie.
- ⚙️ Les manches longs utilisent des cases de 40 pixels ; le défilement disparaît lorsque toutes les positions tiennent dans la fenêtre.
- ⚙️ Le manche équilibre les marges des cordes extrêmes, espace les numéros des cibles à vide et ajoute un fondu à gauche aux zones recadrées.
- ⚙️ Cordes graves plus marquées, repères de touche brun foncé, surlignage de corde à épaisseur constante et découverte élargie sur ordinateur.
- ⚙️ Les roues restent rondes et concentriques dans les deux orientations ; en paysage, leurs boutons mesurent 40 pixels et les consignes sont plus compactes.
- ⚙️ Les chapitres ne contenant qu’une seule activité ouvrent directement le cours ou l’exercice.
- ⚙️ La collection des succès s’ouvre par défaut en vue détaillée ; la vue Album reste disponible.
- ⚙️ Le survol des boutons utilise le dégradé bleu demandé et les titres des fenêtres de dialogue sont plus discrets.
- ⚙️ Les boutons Tout, Repères, Fluidité et Musiques affichent uniquement leur titre, sans compteur de cartes.
- ⚙️ Les cinq cartes communes adoptent leurs illustrations validées : gravures musicales, cuivre mat, papier chaud et encre pétrole, en SVG légers et disponibles hors ligne.
- ⚙️ Les cartes Succès retirent les mentions de matière et de contexte pour mettre en avant leur titre, leur progression et leurs actions.
- 🐛 Sur ordinateur, le partage du résultat télécharge une image PNG ; sur mobile, un échec du partage natif propose le téléchargement.
- ⚙️ La célébration des succès adopte des accents orange et corail sunrise, avec des surfaces de lecture adaptées au thème.
- ⭐️ Quatre modes Arcade par zones ou cordes, naturels ou chromatiques : trois vies, timer progressif, bonus de combo et vies supplémentaires, résultats et statistiques détaillées.
- ⚙️ Arcade rejoint la navigation ; préparation avant le départ, manche complet à défilement rapide, HUD conservé en pause et bonus sonores superposés aux réponses.
- ⚙️ Les statistiques Arcade utilisent la carte du manche et une couleur rouge à vert selon le temps moyen par emplacement.
- ⭐️ Réinitialisation de la progression par instrument avec confirmation explicite ; rubriques de sauvegarde organisées et panneaux dépliables animés.
- 🐛 Immigrant Song reprend les six mesures demandées et les appels vocaux corrigés ; retrait de la phrase superflue avant le téléchargement d’une mise à jour.
- 🐛 Le manche Arcade respecte les proportions du frettage, sans étirement sur laptop, et conserve son cadrage au sein d’une même zone ; la case à vide est réduite et les cordes commencent au sillet dans les deux modes.
- ⚙️ Préparation identique au Parcours, bonus de 50 points à cinq notes, résultats avec valeurs en premier et carte du manche plus vive, avec détails utiles par emplacement.
- ⚙️ Immigrant Song est limité à quatre mesures et un appel vocal, avec moins de sauts d’octave dans le riff. La remise à zéro peut cibler un accordage précis.
- 🐛 Les découvertes par zone retrouvent les proportions habituelles du manche. Les mini-leçons par corde sont dézoomées, avec défilement seulement si nécessaire ; un fondu à gauche signale un manche qui commence après le sillet.
- ⚙️ Icônes de navigation arrondies au trait : chemin à jalons, envahisseur pixelisé et cartes à collectionner. Transitions de lancement orange en Arcade et bleues dans Parcours.
- ⚙️ Le périmètre de réinitialisation par accordage est explicite. Les résultats proposent le retour aux Arcades ; trois planches animées permettent de comparer les futures animations.

## v0.38 — Un jeu plus fluide et un parcours plus direct

- ⭐️ Tous les parcours implémentés sont accessibles dès l’ouverture : zones jusqu’à la case 24, chaque corde, duos voisins et cordes mélangées.
- ⚙️ Le catalogue ne dépend plus d’un lien de prévisualisation ; les résultats existants restent conservés.
- ⭐️ Le journal permet de filtrer les nouveautés, améliorations, corrections et événements.
- ⚙️ Dépliez ou repliez toutes les versions du journal en un geste.
- ⚙️ Les releases sont nommées v0.x et leurs essais v0.x.y, avec un compteur indépendant pour chaque prochaine release.
- 🐛 La mise à jour du bac à sable retélécharge les fichiers cohérents sans effacer les progrès ; une page de réparation récupère les anciennes installations bloquées.
- ⚙️ La version v0.x.y reste visible dans le lab et le mode débug apparaît en premier dans les paramètres.
- ⭐️ Un balayage vers la gauche remonte d’un niveau dans Parcours, sans détourner les gestes sur le manche.
- 🐛 Corrections rythmiques de Seven Nation Army et Feel Good Inc., montée d’Around the World et retour d’Immigrant Song avec son appel vocal sur le riff saturé.
- 🐛 Les mises à jour ne se bloquent plus pendant le téléchargement des fichiers volumineux ; la migration depuis les anciennes versions conserve les progrès.
- ⚙️ Les fonds, cartes et surfaces de navigation se distinguent dans les quatre thèmes.
- ⚙️ Les textes secondaires et les libellés blancs sur les dégradés gagnent en contraste.
- ⚙️ Les titres de page, de section et de chapitre suivent une hiérarchie commune.
- ⭐️ Un fil d’Ariane réel sur ordinateur et un retour parent explicite sur mobile indiquent votre position.
- ⭐️ Le retour et l’avance du navigateur suivent les pages visitées dans l’application.
- ⭐️ L’accueil propose un accès direct à la séance à reprendre ou à la prochaine activité.
- ⚙️ Parcours, Progrès, Succès et Réglages portent les mêmes noms sur chaque appareil ; l’onglet actif se repère aussi par sa forme.
- ⭐️ La pratique ciblée se parcourt par Zones, Cordes, Duos et Mélanges.
- ⚙️ Les retours restaurent le défilement et les sections ouvertes du parcours.
- ⚙️ Les choix et réglages utilisent des grilles adaptées aux ordinateurs, avec une lecture confortable.
- ⭐️ La page Progrès présente la prochaine étape et la dernière activité réussie avant la carte du manche.
- ⚙️ Les réglages sont regroupés par instrument, jeu et son, apparence, sauvegardes et aide.
- ⭐️ Les chapitres affichent À commencer, En cours ou Terminé, avec texte et symbole, et signalent la prochaine séance.
- 🐛 Le raccourci de révision affiche le nom de l’activité qu’il lance réellement.
- 🐛 Après réouverture sur un chapitre, le Retour du navigateur remonte vers ses parents ; un rechargement ne duplique pas l’historique.
- ⚙️ La consigne reste au-dessus du manche et des réponses, visible pendant l’appui ; les écrans étroits et peu hauts conservent les commandes utiles.
- ⚙️ Les activités Nommer et Retrouver expliquent le geste attendu avant le lancement, sans étape obligatoire supplémentaire.
- ⚙️ La découverte explique le nombre d’emplacements restant à trouver avant de poursuivre ; l’écoute coupée indique comment la réactiver.
- ⚙️ Les introductions montrent graphiquement où regarder et où répondre, sans indiquer la réponse évaluée.
- ⚙️ Le clavier permet de naviguer sur le manche et dans Progrès, de mettre en pause avec Échap et de retrouver le focus après une fenêtre ; les touches sont documentées.
- ⚙️ Un balayage vers la droite revient à la page précédente ; vers la gauche, il retrouve une page déjà visitée. Le manche et les cartes gardent leurs gestes propres.
- 🐛 Les manches longs partagent les proportions graphiques du manche court : cordes, frettes, inlays, marges et fondus de défilement.
- ⚙️ Les fibres de l’Érable miel et de Studio nuit sont légèrement renforcées ; Studio nuit retrouve un bois brun et un relief plus naturel.
- ⚙️ Le catalogue affiche à nouveau simultanément Zones, Cordes, Duos et Mélanges, sans onglets filtrants.
- ⚙️ Les chapitres se distinguent par ＋ À commencer, ▶ En cours et ✓ Terminé, avec leur libellé.
- ⚙️ La destination active adopte la même surface contrastée sur ordinateur et mobile ; les boutons mobiles occupent toute la hauteur de la barre.
- ⚙️ Les mises à jour réutilisent les fichiers inchangés à partir de leurs empreintes vérifiées ; elles évitent une seconde installation de réparation et affichent la préparation.
- 🐛 Le téléchargement du nouveau service worker attend l’accord du joueur ; refuser garde la version courante et la proposition revient au prochain démarrage.
- ⚙️ Aide et Sauvegardes et mises à jour utilisent les mêmes séparations fines que les autres réglages.
- ⚙️ Le manche se place au-dessus des réponses sur tous les écrans, avec une hauteur proportionnelle d’environ 250 px sur un écran FHD.
- ⚙️ Le contenu suit le balayage de la page et la transition de retour ou d’avance se termine par un mouvement court, désactivé si les animations sont réduites.
- ⚙️ Le mouvement tactile des cartes utilise un amortissement régulier et une translation plus mesurée pour des reflets fluides.
- 🐛 Les manches longs des introductions et leçons conservent une hauteur lisible et défilent horizontalement sans déplacer les consignes.
- ⭐️ Les pourcentages du manche reflètent les vingt dernières réponses à chaque emplacement ; les validations et succès restent conservés.
- ⚙️ Chaque famille de notes enchaîne Découvrir, Nommer les notes et Retrouver les notes, avec les notes précédemment apprises.
- ⚙️ Les présentations d’activités retirent les mentions du nombre de questions et le mot mélangées.
- ⚙️ Le logo reprend le dégradé sunrise ; le lab utilise sa variante bleue, y compris pour ses icônes PWA.
- ⚙️ Les repères de focus ne s’affichent qu’après utilisation de Tab, tout en conservant les commandes accessibles au clavier.
- 🐛 La découverte conserve son bouton de poursuite visible sur les petits écrans, avec des espacements adaptés.
- 🐛 Toutes les cordes des manches réduits conservent une zone tactile valide ; les schémas longs utilisent une seule zone de défilement.

## v0.37 — Des cours plus courts et mieux cadrés

- 🐛 Les exemples et les nouveaux essais restent sur les cordes du duo ou de l’activité choisie.
- ⚙️ Les cours jusqu’à la case 24 proposent un manche continu défilable, avec les boutons de réponse en option.
- ⚙️ Les cours de correspondances présentent chaque relation utile une fois, sans enchaîner des dizaines d’exemples identiques.

## v0.35 — Un manche continu pour les 24 cases

- ⚙️ Le guide du manche dispose de sa propre section, distincte des réglages de confort et du plein écran.
- ⭐️ Les activités 0–24 de la prévisualisation utilisent un manche défilable au doigt et par glisser à la souris.
- ⚙️ Chaque case garde au moins 44 pixels de largeur. Barre de défilement et fondu indiquent la suite du manche.
- 🐛 Faire glisser le manche ne valide aucune réponse. Les boutons restent en option et les activités 0–12 conservent leur affichage.

## v0.34 — Des sauvegardes mieux protégées

- 🐛 Les préférences illisibles ou issues d’un format futur sont conservées, sans remplacement silencieux. Une restauration valide rétablit la sauvegarde.
- ⚙️ Vérification automatique des nouveaux modules JavaScript et de toutes les ressources nécessaires au mode hors ligne.
- ⚙️ Préparation technique du parcours étendu ; le parcours courant reste inchangé en attendant la recette de l’affichage 0–24.

## v0.33 — Votre collection, en poche

- ⭐️ Vue Album à trois cartes par ligne, avec ouverture interactive en grand.
- ⚙️ Les cinq finitions de la v0.32 habillent aussi les couvertures de l’Album.
- 🐛 Glissement horizontal des cartes distinct du défilement vertical ; filtres À faire et En cours séparés.
- ⚙️ Parcours reprend votre dernière page ; un second appui ramène aux branches. Doubles coches plus compactes.
- ⚙️ Rythme de Seven Nation Army corrigé, descente d’Around the World détachée et nouveau défi Feel Good Inc.

## v0.32 — Cinq matières à collectionner

- ⚙️ Papier d’atelier, aluminium brossé, opale bleue, argent nacré et or gravé : finitions distinctes selon la rareté.
- ⚙️ Matières adaptées aux thèmes Studio Nuit, Inclusif-contrasté et Papier, avec textures dans les marges.

## v0.31 — Des boutons plus nets et un journal intégré

- ⭐️ Consultez le journal des modifications depuis les Paramètres, même hors ligne.
- ⚙️ Boutons principaux : dégradé horizontal orange vers rouge, puis bleu clair vers indigo au survol. Boutons secondaires : gris vers bleu ardoise.
- 🐛 Suppression de l’ombre du texte et du contour visible des boutons.

## v0.30 — Sunrise, sauvegardes et clavier

- ⭐️ Déplacez-vous sur le manche au clavier avec les flèches et les touches Début et Fin.
- ⚙️ Sauvegardes exportées avec un format identifié ; les anciens exports restent compatibles.
- ⚙️ Préparation et vérification des mises à jour automatisées.

## v0.29 — Tout l’instrument en vue

- ⚙️ Les exercices sur une corde montrent toutes les cordes de l’instrument. Les boutons de réponse restent facultatifs en portrait.
- ⭐️ Sur ordinateur, saisissez et faites glisser la carte des progrès.
- ⚙️ Reflets des cartes de succès plus discrets et contrastes renforcés.

## v0.28 — Vos succès prennent vie

- ⭐️ Une animation annonce les succès débloqués et permet de retrouver leur carte dans la collection.
- 🐛 Reflets des cartes activés dès le contact tactile.
- ⚙️ Proportions du manche rétablies et texture de bois vectorielle légère.

## v0.27 — Des repères plus lisibles

- 🐛 Les roues de réponse proposent toutes les notes naturelles ou chromatiques nécessaires.
- ⭐️ Un niveau « Parfait » complète la carte des progrès, avec une double coche.
- ⚙️ Cartes non acquises désaturées, filtre Tout et barre de défilement proportionnelle.

## v0.26 — Une collection interactive

- ⭐️ Cartes de succès interactives, cinq niveaux de rareté et reflets suivant la souris ou le doigt.
- ⚙️ Critères au verso, progression visible et commandes de défi et d’écoute accessibles sur les cartes.

## v0.25 — Un parcours mieux guidé

- ⚙️ Le parcours s’organise en trois branches : Grand Débutant, Progression guidée et Pratique ciblée.
- ⭐️ Carte unique des progrès, de la corde à vide à la case 24.
- 🐛 Reprise de séance et conservation des acquis renforcées.

## v0.24 — Les Premiers Parcours

- 🎉 Arrivée de la bêta des Premiers Parcours.
- ⭐️ Quatre chapitres Grand Débutant, trois zones du manche, les trois premières cordes ciblées jusqu’à 12 et un premier niveau guidé.
- ⚙️ Cours visuels et bilans adaptés à l’instrument.

## v0.23 — Bien débuter, garder ses progrès

- ⭐️ Configuration guidée en trois écrans et tutoriel facultatif du manche.
- ⭐️ Mises à jour proposées à l’utilisateur et conservation des progrès entre versions bêta.
- ⚙️ Aide à l’installation sur iPhone et préparation de l’audio améliorées.

## v0.22 — Un problème à signaler ?

- ⭐️ Formulaire de signalement de bug dans l’application.
- ⚙️ Récompenses musicales et lisibilité des succès améliorées.

## v0.21 — Des défis qui avancent

- ⚙️ Noms des succès plus joueurs et progression d’accomplissement visible.
- 🐛 Retour au parcours et commandes des paramètres clarifiés.

## v0.20 — Manche et collection plus clairs

- ⚙️ Contrastes, carte des progrès et présentation de la collection améliorés.
- 🐛 Correction du retour visuel des mauvaises réponses sur le manche.

## v0.19 — Votre collection de succès

- ⭐️ Première collection de succès, critères et progression sauvegardée.
- ⭐️ Quatre palettes coordonnées : Atelier, Studio Nuit, Inclusif-contrasté et Papier.

## v0.18 — Apprendre par familles de notes

- ⭐️ Nouveau parcours par familles : découverte des emplacements, puis mélanges avec les notes déjà apprises.
- ⭐️ Choix entre dièses et bémols dans les paramètres et les exercices.
- ⚙️ Micro-leçons et enchaînement des récompenses musicales revus.

## v0.17 — Des fondations plus robustes

- ⚙️ Services partagés pour le son, les données et le fonctionnement de l’application.
- 🐛 Sauvegardes et restauration renforcées.

## v0.16 — Un manche stable

- 🐛 Le manche reste stable pendant les interactions.
- ⚙️ Démonstrations revues et passage au temps moyen pour mesurer la fluidité.

## v0.15 — Un jeu qui s’enchaîne

- ⭐️ Entraînement cumulatif et indice affichant les noms au départ du manche.
- ⚙️ Réponses enchaînées immédiatement et schémas de manche partagés.

## v0.14 — Plus de réactivité

- ⚙️ Styles des commandes centralisés et visualisation des progrès revue.
- 🐛 Notes jouables à la suite sans attendre la fin du son précédent.

## v0.13 — Des résultats plus clairs

- ⚙️ Fiche de résultat reconstruite, écoute et timbres améliorés.
- ⭐️ Extraits musicaux dans les suites finales.

## v0.12 — Vos records personnels

- ⭐️ Résultats enrichis et records personnels comparés au même exercice.
- ⭐️ Bouton pour écouter le son choisi dans les paramètres.
- ⚙️ Transitions et démarrage du chronométrage revus.

## v0.11 — Des exercices mieux nommés

- ⚙️ Titres par sujet d’étude, sous-titres par activité et choix des timbres dans les paramètres.

## v0.10 — Des parties plus courtes

- ⚙️ Nommer et retrouver sont séparés en activités distinctes, avec des séries plus courtes.
- ⚙️ Retours visuels et fiche de résultat simplifiés.

## v0.9 — Des premiers pas plus visuels

- ⭐️ Illustrations d’instruments fournies pour la configuration.
- 🐛 Corrections vertes associées à la hauteur demandée.
- ⚙️ Explications à la première rencontre d’un type d’exercice.

## v0.8 — Daily Fretboard Trainer

- 🎉 L’application prend le nom Daily Fretboard Trainer.
- ⚙️ Manche visible, résultats et configuration des instruments améliorés.

## v0.7 — Votre accordage à vous

- ⭐️ Accordages courants et éditeur personnalisé avec écoute des cordes.

## v0.6 — Un jeu plus fluide

- ⚙️ Manche agrandi, confort tactile et ordre des cordes harmonisés.

## v0.5 — Premier pilote pédagogique

- ⭐️ Parcours adapté au profil instrumental et premières activités pédagogiques du pilote.

## v0.4 — Prêt à jouer

- ⭐️ Préparation visuelle avant les questions et disposition adaptée au portrait et au paysage.
- ⚙️ Manche clair et repères plus lisibles.

## v0.3 — Comprendre et répondre

- ⚙️ Micro-leçons, consignes, réponses tactiles et présentation des résultats améliorées.

## v0.2 — Premiers retours intégrés

- 🐛 Pause et chronométrage corrigés lors des changements d’orientation.
- ⚙️ Proportions du manche, timbre de guitare et confort de lecture améliorés.
