# Plateforme SE3M : note pour l'agent dev

Date : 08/12/2026. Auteur : Joe (méthodes maintenance), maquette faite avec Claude.
Maquette cliquable (référence visuelle et fonctionnelle) : https://claude.ai/artifact/W9MsVbvhu7waMGYkskQN1k
Sources de la maquette : `poc/index.html` (coquille + Gestion de site) et `poc/reporting.html` (éditeur de rapport). Charte : `poc/se3m-tokens.css`.

> La maquette est un POC. Rien n'y est branché : SharePoint, imports, exports et enregistrements sont simulés (localStorage). Reprendre le comportement et le look, pas le code tel quel.

## Décisions de Joe

- Fusion en **une seule appli** (« big app ») : Gestion de site (dépôt `JobruSE3M/GSite`) + Reporting (dépôt `JobruSE3M/reporting-se3m`). La GMAO viendra plus tard : ne pas l'ajouter maintenant.
- Une seule connexion Microsoft (MSAL, app Azure Gsite-SE3M), une seule liste de rôles (`GS_Users`), un seul sélecteur de site.
- Charte SE3M appliquée partout (voir « Graphique » de chaque outil).
- Ne pas toucher aux listes SharePoint existantes sans accord de Joe.

---

## 1. Coquille commune (shell)

### Fonctionnalités
- Rail de gauche avec sélecteur d'app : Accueil, Gestion de site, Reporting. Sous-menu de l'app active. Rail réductible (☰), réduit automatiquement dans l'éditeur de rapport.
- Barre du haut : fil d'Ariane (app > écran), recherche globale (Entrée = recherche dans l'Historique), sélecteur de site commun à toutes les apps, pastille d'état SharePoint.
- Accueil : 4 KPI (faits marquants de l'année, présents aujourd'hui, interventions SST du mois, état du rapport du mois), raccourcis vers les 2 apps, widgets « Planning du jour », « Sous-traitants cette semaine », « Derniers événements ».
- Rôles : bouton « 👁 Vue RS » / « ↩ Vue admin » (en prod : rôle lu dans `GS_Users`, pas un bouton).
  - admin : tout.
  - user : Gestion de site (saisie, consultation).
  - RS (responsable de site) : Historique, Planning, Planning SST, Consommations, liste des rapports, consultation du rapport. Masqués : Nouveau, Ronde, Admin, Envoi GMAO, Import historique.
- Mobile (largeur ≤ 760 px) : rail masqué, barre d'onglets en bas (Accueil, Planning, ＋ Nouveau, Ronde, Plus). « Plus » ouvre une feuille avec tous les écrans. Bouton « 📱 Mobile » sur PC = aperçu dans un cadre téléphone (outil de démo, optionnel).
- Plein écran pour l'éditeur (masque rail + barre, bouton « ✕ Quitter »).

### Graphique
- Tokens : `se3m-tokens.css` (rouge `#E31B26`, vert vif `#BACF18`, vert `#779824`, vert foncé `#4F6512`, gris `#7A7A7A`, encre `#1C2430`, fond `#F3F5F7`, rayon 10/14 px). Police Inter.
- Rail graphite (`--se3m-ink`), item actif = fond lime 14 % + barre lime à gauche. App active du sélecteur = carte blanche, pastille lime.
- Barre du haut et cartes en verre léger : fond blanc 62 %, `backdrop-filter: blur(18px)`, bord blanc 85 %, ombre douce. Deux taches floues en fond (lime en haut à gauche, bleu en bas à droite).
- Boutons : principal = fond lime, texte encre ; secondaire = blanc + bord `#E3E7EC` ; sombre = encre.
- Pastilles de type : Fait marquant rouge pâle, Information bleu pâle, Astreinte orange pâle, Sous-traitant vert pâle.
- Logo : `poc/symbole.png` dans le rail, `favicon.png`.

---

## 2. Gestion de site (GSite)

### Fonctionnalités (écrans existants dans GSite, réorganisés)
| Écran | Ce que montre la maquette | Source réelle |
|---|---|---|
| Nouvel événement | 4 cartes de type (Fait marquant, Information, Astreinte, Sous-traitant), champs qui changent selon le type (mêmes champs que GSite), champs obligatoires signalés, enregistrement puis retour à l'Historique | `GS_Entries` |
| Historique | Filtre par type (segments) + texte, compteur, tableau, clic sur une ligne = fiche détail en volet latéral (Modifier, Voir dans le rapport), export Excel | `GS_Entries` |
| Planning | Grille mois × équipe, codes couleur de GSite (Présent, 8H-16H, 15H-22H, Formation, Congés, Repos), jour courant encadré en rouge, week-ends grisés, clic = code suivant | `GS_Planning` |
| Planning SST | Grille semaines × sous-traitants, P / F / R (Prévu, Fait, Replanifié), clic = état suivant | `GS_PlanningSst` |
| Ronde compteurs | Index précédent, saisie du nouvel index, conso calculée, alerte si index inférieur, compteur « x / n relevés · y photos ». **Nouveau : bouton 📷 par compteur** (`<input type="file" accept="image/*" capture="environment">`), photo réduite à 640 px JPEG, miniature cliquable (agrandir, retirer), avertissement si relevé validé sans photo | `GS_Meters`, `GS_Readings` (+ stockage photo à définir : pièce jointe de l'élément de liste ou bibliothèque SharePoint) |
| Consommations | Segments Électricité / Eau / Gaz, 3 KPI (cumul, écart N-1, mois), barres N + courbe N-1 pointillée, étiquettes de données | relevés |
| Administration | Utilisateurs + rôle, tableau des droits par app | `GS_Users` (+ `GS_Access`) |

Valeurs d'exemple dans la maquette pour Ronde et Consommations : ne pas les reprendre.

### Graphique
- Remplacer les couleurs codées en dur de GSite (`#2c3e6b`, `#1a2a4a`, `#4a7c59`, `#3a6348`, `#2c3e50`, `#e74c3c`) par les tokens. Une PR de thème existait (branche `design/charte-se3m`, PR 2 fermée sans merge) : base réutilisable.
- En-têtes de tableaux graphite, cellules planning arrondies 5 px avec la couleur du code, nom de la personne collé à gauche (sticky).
- Formulaire : champs 14-16 px, focus vert, cartes de type avec état sélectionné vert + halo lime.
- Mobile : cartes compteur empilées (nom, précédent, bouton photo 64 px à droite, champ index en 18 px pleine largeur).

---

## 3. Reporting (studio)

### Fonctionnalités
- Liste des rapports : cartes avec vignette, site, période, nombre de pages, statut (Brouillon / Envoyé), date. Bouton « ＋ Nouveau rapport » (assistant « rapport de départ par site », déjà existant côté studio).
- Éditeur (repris de l'éditeur actuel, réorganisé) :
  - Barre : client · rapport, état d'enregistrement, modes Données / Construire / Aperçu, période, annuler / rétablir, SharePoint, Exporter ▾, Enregistrer.
  - Rail : Insérer, **Modèles**, Données, Rapport, Client, Aide. Le panneau gauche se replie (« ⟨ Menu »).
  - **Bandeau « Plan » sous la page** : vignettes de toutes les pages, page courante en surbrillance, glisser pour réordonner, pagination « ‹ n / N › » dans l'en-tête du bandeau, ＋ Page, ＋ Modèle, dupliquer, supprimer, ＋ au début, ＋ à la fin. Les flèches ← → de déplacement ont été retirées (le glisser suffit).
  - **Page agrandie** : plus de largeur max fixe, la page prend toute la place en 16/9.
  - **Volet de réglages (droite) repliable À LA MAIN seulement** (bouton « Réglages ⟩ / ⟨ Réglages », choix mémorisé). Ne PAS l'ouvrir automatiquement au clic sur un visuel : Joe l'a testé et refusé.
  - Inspecteur du bloc sélectionné : onglets Données / Affichage / Style.
  - Barre flottante sur le bloc : Dupliquer, Copier, Supprimer. Raccourcis Ctrl+C/V/Z/Y, Suppr, ⌫, Échap, flèches.
- **Modèles de page (nouveau)** :
  - Panneau « Modèles » : un modèle par page du rapport ESSEC existant (18), plus les modèles perso.
  - Carte = vignette, nom, origine, nombre de blocs, bouton Insérer (insère une copie après la page courante, nouveaux id de blocs, annulable).
  - « ＋ Enregistrer la page n comme modèle » : ajoute la page courante aux modèles perso ; ✕ pour supprimer un modèle perso.
  - En prod : stocker les modèles dans SharePoint (proposition : nouvelle liste `GS_StudioTemplates` : Title, Json, Auteur, Origine) plutôt qu'en localStorage. **À valider par Joe avant de créer la liste.**
- **Vue RS** : aperçu forcé (pas de modes, pas d'annuler, pas de SharePoint ni d'Enregistrer), bandeau « Vue Responsable de site », seules les zones « Commentaire » sont modifiables (cadre vert pointillé), bouton Valider puis « ✓ Validé · Modifier ». Ouverture directe sur la première page qui contient un commentaire. Commentaires → `GS_StudioComments` (déjà prévu).
- Envoi GMAO et Import historique : écrans existants, intégrés dans le menu Reporting.

### Graphique
- Fond de l'éditeur sombre (existant) ; page blanche avec ombre.
- Sélection d'un visuel : **plus de bleu**. Trait vert `#779824` 1,5 px décalé de 3 px + halo lime `rgba(186,207,24,.22)` 6 px. Survol : liseré vert 35 %. Poignée de redimensionnement : rond blanc 12 px cerclé de vert.
- Vignettes de pages et de modèles : rendu schématique des blocs (titre graphite, graphiques bleu, KPI lime, tableaux gris, commentaire jaune pâle).
- Vue RS : bandeau jaune pâle `#FFF8E5`, zones commentaire en pointillé lime.

---

## 4. Ordre de travail proposé

1. Coquille commune + auth unique + rôles (`GS_Users`).
2. Thème (tokens) sur GSite puis sur le studio.
3. Intégration des écrans GSite dans la coquille (routes existantes de `src/modules/routes.js`).
4. Éditeur : page agrandie, bandeau Plan avec pagination, volet repliable manuel, contour vert.
5. Modèles de page (liste SharePoint après accord de Joe).
6. Vue RS + commentaires.
7. Photo de compteur dans la ronde.
8. Mobile.

Vérifier chaque point contre les fonctions réelles des deux outils avant de livrer.

## Direction graphique retenue (Joe, 09/12/2026) : « Atelier sobre » clair + sombre
- Maquette de référence : https://claude.ai/artifact/Jjq6AD1stbpUk3XV7zhYQk — sources : SE3M-plateforme/poc-atelier/ (remplace poc/ pour le visuel).
- Tokens clair/sombre en tête du <style> de poc-atelier/index.html (`:root` et `:root[data-theme=dark]`) ; thème mémorisé dans localStorage `se3m-big-theme` et transmis au studio (iframe) par postMessage.
- Règles : un seul jeu d'icônes SVG au trait (pas d'emoji) ; surfaces pleines, pas de verre sauf barre d'onglets mobile ; primaire vert foncé #4F6512 (lime #BACF18 en sombre) ; rouge = urgent/erreur seulement ; pastilles neutres à point coloré pour les types ; chiffres tabulaires ; tous les états (survol, focus, désactivé, vide) ; animations 150-250 ms, reduced-motion respecté.
- Accueil = liste « À traiter » + bandeau de chiffres compact + raccourcis en haut.
- Ronde compteurs : liste (bureau) + pas à pas (mobile par défaut). Photo du compteur et badge NFC retirés de la maquette : PAS dans la version actuelle, prévus plus tard.

## Règles de design par outil (09/12/2026)
### Communes
- Tokens Atelier sobre clair/sombre, Inter, icônes SVG au trait 1,75 (aucun emoji), rayons 8 px (contrôles) / 12 px (cartes).
- Un seul bouton primaire par écran (vert foncé, lime en sombre). Rouge = urgent ou erreur seulement.
- Hauteur des contrôles 36 px sur PC, 48 px sur mobile. Focus visible lime. Animations 150-250 ms, pas d'animation d'entrée.
- Chiffres tabulaires partout où il y a des nombres. États vides qui expliquent quoi faire.
### Gestion de site (terrain, mobile d'abord)
- Barre d'onglets mobile (Accueil, Planning, Nouveau au centre, Ronde, Plus). Rien ne dépasse la largeur de l'écran (testé 360 px).
- Formulaires sur une colonne, valeurs par défaut (date du jour, site actif), type d'événement en boutons, erreur affichée sur le champ.
- Historique : tableau sur PC, fiches sur mobile ; filtres en segments qui défilent.
- Types d'événement en pastilles neutres à point coloré (FM orange, Info bleu, Astreinte graphite, SST vert).
- Plannings : couleurs = légende des données GS, colonne du jour surlignée lime, clic = code suivant.
- Ronde : pas à pas sur mobile, liste sur PC, alerte si index inférieur au précédent.
- Accueil : liste « À traiter » d'abord, chiffres en bandeau compact.
### Reporting (bureau, édition)
- PC d'abord ; sur mobile seulement consultation et commentaires (vue RS).
- La page du rapport reste blanche et opaque, même en sombre : c'est le livrable PDF. Les couleurs des graphiques suivent la charte du rapport, pas le thème de l'appli.
- Sélection d'un visuel : contour vert #779824 + halo lime, jamais bleu.
- Volets Menu / Réglages repliables à la main uniquement, jamais d'ouverture automatique.
- Plan du rapport en bas : vignettes + pagination ‹ n/N ›, actions de page dans le même bandeau.
- Modes Données / Construire / Aperçu en segment ; vue RS = aperçu forcé + zones Commentaire seules modifiables.
- « Enregistrer » = seul bouton primaire de la barre de l'éditeur.

## Espace « Données » (maquette 09/12/2026, validé dans le principe par Joe)
- 4e app du rail (après Accueil, Gestion de site, Reporting), commune aux deux outils = la data centralisée. Sous-menu : Historique des données · Envoi GMAO · Import historique (déplacés depuis Reporting).
- « Historique des données » = UNE seule page type Historique (remplace l'Historique de Gestion de site et l'ancien découpage par liste) : rangée de puces par type de donnée avec compteur — Tous les événements, Faits marquants, Informations, Astreintes, Sous-traitants | Devis, DI correctif, Préventif (GS_Gmao_Prev : gamme, O.E.P., temps réel, temps moyen ; indicateurs O.E.P. du mois, % terminées vs objectif 95 %, heures, gamme la plus chargée), Compteurs. Les colonnes, indicateurs et actions changent selon la puce choisie.
- « Toutes les listes » : quatre sources en onglets avec nombre de lignes et date de mise à jour : Événements (GS_Entries), Devis (GS_Devis), DI correctif (GS_Gmao_Corr), Compteurs (GS_Meters / GS_Readings : relevés du mois, compteurs sans relevé, kWh relevés, index incohérents). Bandeau : nom de la liste + pages du rapport qui l'utilisent, bouton « Importer un export ».
- Indicateurs utiles par source :
  - Événements : faits marquants du mois (et de l'année), délai moyen d'arrivée en astreinte (HeureArrivee − HeureAppel), actions à prévoir ouvertes, lignes sans localisation (rouge si > 0).
  - Devis : montant accepté + facturé, montant en attente client, taux de transformation, devis « Type à classer » (rouge si > 0).
  - DI : DI non clôturées, ancienneté moyenne (+ plus ancienne, rouge si > 60 j), catégorie n° 1, DI sans localisation précise.
- Colonnes par type d'événement = TOUS les champs du formulaire / de GS_Entries (corrigé 09/12, Joe : il manquait des colonnes en astreinte) :
  - Fait marquant : Date, Localisation, Opérations réalisées, Actions à prévoir, Commentaire, N° CRI, Impact énergétique.
  - Information : Date, Localisation, Opérations réalisées, Actions à prévoir, Commentaire.
  - Astreinte : Date, Appel (HeureAppel), Arrivée (HeureArrivee), Départ (HeureDepart), Délai (arrivée − appel), Durée (départ − arrivée), Localisation, Intervenant, Lot technique (LotTechnique), Symptôme, Compte-rendu, Commentaire.
  - Sous-traitant : Date, Société, Lot, Arrivée, Départ, Durée, Localisation, Nature des travaux, Descriptif des actions, Commentaire.
  - Tous : Date, Type, Localisation, Opérations / symptôme, Actions / compte-rendu, Commentaire.
  - Colonnes ajoutables : Date de fin, N° CRI, Intervenant, Société, Lot, Impact, heures, Délai, Durée. Le volet de modification reprend les champs du type. La saisie « Nouvel événement » doit enregistrer tous ces champs (la maquette perdait Commentaire, CRI, Intervenant, Heure de départ). Bouton « Colonnes » : cases à cocher, choix mémorisé par liste et par type, « Par défaut » pour revenir.
- Modification : Devis → « Type devis » modifiable directement dans la cellule (liste Fonctionnement / Confort / Amélioration / Sécurité), cellule vide = « À classer » en rouge + suggestion selon les règles de Joe (regles-type-devis) en un clic ; filtre « Seulement à classer ». Événements → crayon = tiroir de modification (champs selon le type). Lignes modifiées surlignées, barre « N modification(s) · Annuler · Enregistrer dans SharePoint » (écriture groupée).
- Droits : admin modifie ; RS en lecture seule.
- L'Historique (dans Données) reprend le même tableau et les mêmes colonnes par type (sans les indicateurs).
- Mobile : chaque ligne devient une fiche.

## Données › Compteurs (maquette 09/12/2026)
- Parc complet (GS_Meters) + relevés (GS_Readings). Par compteur : code `<SITE>-<ÉNERGIE>-<n°>`, nom, bâtiment, énergie (Électricité, Eau, Gaz, Calories, Froid), rôle Général / Divisionnaire (+ compteur parent), unité, n° de série, coefficient (TC), date de mise en service, mode de relevé.
- Indicateurs : relevés du mois (x / N), anomalies (dérive > seuil ou index incohérent), électricité du mois vs même mois N-1, part non sous-comptée (Général − Σ divisionnaires).
- Filtres : énergie, bâtiment, état (Tous / À relever / Anomalies), recherche code / nom / n° de série.
- Tableau : compteur, bâtiment, rôle, dernier index + date, conso du mois, même mois N-1, écart %, mini-barres 12 mois, état (Relevé, À relever, Dérive, Index incohérent, Remplacé).
- Fiche (volet large) : alerte en tête, conso du mois + cumul année vs N-1, graphique 12 mois (barres N, trait pointillé N-1, barre négative en rouge), fiche technique avec liens parent / divisionnaires, historique des relevés (date, index, conso, source Ronde / Import / Correction + auteur), correction d'un index en ligne (Entrée = enregistre, recalcul de la conso), boutons Ajouter un relevé, Remplacement de compteur (index de dépose, index de pose, date, nouveau n° de série), Modifier la fiche. RS : lecture seule.
- Données de la maquette : SIMULÉES (noms de bâtiments ESSEC réels, valeurs fictives).
