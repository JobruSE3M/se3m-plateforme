# Bloc « Synoptique » dans l'éditeur de rapport

Validé par Joe le 18/12/2026 (fonctionnement et maquette).

## But
Montrer dans le rapport la répartition des consommations (compteur général et sous-compteurs), sans capture d'écran, à jour avec les données du site.

## Fonctionnement
- « Insérer un bloc » › « Blocs rapport » : tuile **Synoptique**, à côté de Planning.
- Réglages du bloc : énergie, bâtiment, affichage (arbre complet, ou un compteur général avec ses sous-compteurs).
- Dessin (pas du texte) : cartes reliées par des courbes, nom, valeur, barre de bilan ; mêmes couleurs par fluide et mêmes seuils que Gestion de site › Synoptique (vert ± 5 %, orange non sous-compté, rouge dépassement).
- Valeurs du mois du rapport ; pour un trimestre ou une année, le dernier mois de la période.
- Lecture seule : les liens se règlent dans Gestion de site › Synoptique. Les compteurs non rattachés ne figurent pas.
- Un grand arbre est réduit pour tenir dans le bloc.
- L'export présentation garde le synoptique figé.

## Contraintes
- Aucune écriture SharePoint dans les listes compteurs.
- Mêmes chiffres que l'écran Synoptique : réutiliser `src/core/synoptic.js` et `src/core/meters.js`, sans second calcul.
- Modifier `scripts/build-editor.py` ou `public/editor/live.js`, jamais `public/editor/index.html` à la main.
- L'éditeur ne s'ouvre pas en démo : essai final sur un vrai site, en lecture.

## Approches
- **Bloc natif alimenté par la plateforme (retenu)** : toujours à jour, chiffres identiques à l'écran.
- Image copiée depuis l'écran Synoptique : simple, mais figée ; refusée par Joe.

## Hors périmètre
Modifier l'arbre depuis le rapport ; graphes par nœud dans le temps.
