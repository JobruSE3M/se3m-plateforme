# Modèles de page du rapport énergétique (RE) et DJU automatiques

Statut : à valider par Joe. Rien n'est codé.
Source : un RE client de 18 pages (octobre 2026) fourni par Joe en PDF. Aucun chiffre ni nom de client de ce PDF ne va dans le code ou les tests.

## But
Refaire dans la plateforme les RE aujourd'hui produits dans Power BI : mêmes pages, branchées sur les compteurs du site, sans recopier de chiffres.

## Les 8 modèles
Menu Modèles, nouvelle catégorie « Rapport énergétique ». Page 1280 × 720.

| Modèle | Contenu |
|---|---|
| 1. Couverture RE | Barres rouge / grise / verte à gauche, logo SE3M, titre avec {{client}} et {{mois}}, période cumulée |
| 2. Sommaire RE | Barres SE3M, logo, titres par énergie, numéros de page à compléter, zone photo |
| 3. Bilan énergétique | Modèle existant (avec ses quatre zones si Chaud et Froid sont séparés) + logos client et SE3M |
| 4. Synoptique | Zone photo à gauche, bloc Synoptique à droite, texte dessous |
| 5. Consommation totale | Barres N / N-1 par mois, courbe cumulée remplie, tableau mois / N / N-1 / évolution, commentaire |
| 6. Conso d'une zone | Même page que le 5, bandeau à la couleur de l'énergie, compteurs à cocher |
| 7. Zone et sous-compteurs | Barres du total, courbe cumulée, tableau mois × compteurs, camembert par compteur, commentaire |
| 8. Tous les sous-compteurs | Tableau mois × compteurs pleine page |

- Les modèles 4 à 8 existent par énergie : électricité, eau froide, chaud / froid, et chaud seul / froid seul.
- Bandeau en haut : gris pour les pages « totales » (4, 5), couleur de l'énergie pour les zones (6, 7, 8). Logo client à gauche, icône de l'énergie à droite.
- Logo client : repris de celui déjà présent dans le rapport, sinon emplacement vide.
- Photos : emplacements vides (droits inconnus sur celles du PDF).
- N foncé et N-1 clair partout. Évolution : hausse en rouge, baisse en vert (déjà la règle pour les consommations).
- Le cumul part de zéro en janvier et s'arrête au dernier mois relevé.
- Pages 6 et 7 : les compteurs cochés dans un bloc s'appliquent aux autres blocs de la page (fonction existante). Tant que rien n'est coché, le total du site s'affiche.

## Bloc Tableau : deux présentations de plus (source Consommations)
1. **Mois / N / N-1 / évolution** : une ligne par mois, ligne Total. N-1 et évolution peuvent être masqués.
2. **Mois × compteurs** : une ligne par mois, une colonne par compteur coché (tous ceux de l'énergie si rien n'est coché), ligne Total. Pas de total entre compteurs : un général compterait deux fois ses sous-compteurs. Colonnes renommables ; texte réduit au-delà de 10 colonnes.

Un mois sans relevé affiche « — », jamais 0. Un total auquel il manque un mois est marqué partiel. L'évolution du total ne compare que les mois présents les deux années. Les consos incohérentes restent exclues, comme ailleurs.

## DJU automatiques
- **Source** : Météo-France, « Données climatologiques de base - quotidiennes », lue par l'API tabulaire de data.gouv.fr (`tabular-api.data.gouv.fr`). Gratuite, sans compte ni clé, appel direct autorisé depuis une page web. Seuls le département et le n° de station sont envoyés.
- **Calcul** : par jour, max(0 ; base − (Tmin + Tmax) / 2) ; somme par mois. Base 18 °C par défaut, modifiable.
- **Affichage** : courbes DJU N et N-1 en pointillés sur l'axe droit du graphique, colonnes DJU N et N-1 du tableau. Seulement sur les pages chaud et chaud / froid (modèles 5, 6 et 7).
- **Mention** sous le tableau : « DJU base 18 · Météo-France, station X ».
- **Mois incomplet** : valeur suivie de « * » avec le nombre de jours manquants.
- **Correction à la main** possible par mois, signalée comme telle, jamais écrasée par une relecture.
- **Panne du service** : le rapport s'ouvre et s'exporte avec les dernières valeurs enregistrées ; sans valeur, « — ».

### Mémoire de la station
- Choix dans l'éditeur, menu Rapport : département, puis station. Seules les stations avec des températures assez complètes sont proposées.
- **Par site** : colonne texte `StationMeteo` dans GS_Clients (n° de station et base). Un seul choix pour tous les rapports du site et tous les utilisateurs. Écriture réservée à l'administrateur.
- **Colonne à créer par Joe** : l'appli ne la crée pas. Tant qu'elle manque, le choix est gardé dans le rapport, et l'éditeur le dit.
- Les valeurs mensuelles sont enregistrées avec chaque rapport : un ancien RE ne change pas si la station du site change ensuite. Un bouton « Recalculer les DJU » le met à jour sur demande, N et N-1 ensemble.

## Approches
| Sujet | Retenu | Écarté |
|---|---|---|
| Tableaux | Compléter le bloc Tableau | Bloc Conso : toujours sur 12 mois, compteurs en lignes |
| Pages | 8 modèles génériques | 18 pages copiées du PDF : valables pour un seul site |
| DJU | Météo-France par data.gouv.fr | Saisie à la main ; Open-Meteo (gratuit seulement hors usage commercial) ; Infoclimat (clé, usage commercial limité) |
| Station | Colonne dans GS_Clients | Navigateur de l'utilisateur : perdu en changeant de PC ; rapport seul : à refaire pour chaque nouveau rapport |

## Contraintes
- Rapports existants et modèle RE de base inchangés.
- Aucune écriture dans les listes compteurs ; aucune donnée réelle en démo ni dans les tests.
- Mêmes chiffres que l'écran Consommations : réutiliser `src/core/conso-block.js` et `src/core/meters.js`.
- L'éditeur ne s'ouvre pas en démo : essai final sur un vrai site, en lecture, avec contrôle du PDF exporté.
- Mise en ligne seulement après carte de décision et accord de Joe.

## Ordre de réalisation
1. Les deux présentations du bloc Tableau, avec tests.
2. Les 8 modèles, montrés en images à Joe.
3. Les DJU et la mémoire de la station.

## Limites connues
- Les DJU ne seront pas ceux des anciens RE (« DJU Chauffagiste ») : station et base du chauffagiste inconnues. À signaler au client au premier RE.
- Les compteurs du site doivent être rattachés et relevés pour que les pages de zone soient justes.

## Laissé au développeur
- Retrouver le fichier Météo-France de l'année par la recherche data.gouv.fr (« QUOT_departement_XX »), sans numéro de fichier en dur : le fichier récent couvre 2025-2026 et changera avec les années. Lire le fichier « 1950-2024 » pour un N-1 plus ancien.
- Seuil exact d'une station « assez complète », dessin des icônes, tailles de texte.
