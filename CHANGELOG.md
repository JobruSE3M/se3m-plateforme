# Patch notes SE3M plateforme

Rangées par fonctionnalité. Chaque push sur main ajoute ici ce qui a été poussé (date, puis le commit court).

## Sommaire
1. [Suivi (RA → RS)](#suivi-ra--rs)
2. [Accueil](#accueil)
3. [Historique](#historique)
4. [Contrôles réglementaires (CR)](#contrôles-réglementaires-cr)
5. [Planning et Planning SST](#planning-et-planning-sst)
6. [Éditeur de rapports et export présentation](#éditeur-de-rapports-et-export-présentation)
7. [Gestion de site : Stock](#gestion-de-site--stock)
8. [Administration](#administration)
9. [Envoi GMAO](#envoi-gmao)
10. [Application, téléphone et performances](#application-téléphone-et-performances)

---

## Suivi (RA → RS)
- 2026-12-11 : rubrique « Tâches » renommée « Suivi ». Le RA crée et assigne une tâche au RS, avec échéance, priorité Basse / Normale / Haute et détail (91e7cc5, f633bda, c17e347).
- 2026-12-11 : deux statuts, RS (À faire / En cours / Fait) et RA (À voir, Vu, Validée, À reprendre). Le RS ne voit que son statut.
- 2026-12-11 : journal de suivi relu avant chaque écriture (665bddb).
- 2026-12-11 : onglet « Terminés » (RA : validés ; RS : faits ou validés) (c91ea98).

## Accueil
- 2026-12-11 : accueil RA multi-sites : DI ouvertes, devis en attente, SST en retard, stock sous le seuil, ouverture d'un site et retour « Tous mes sites » (0a59035).
- 2026-12-11 : DI Archivé et Terminé comptées comme closes ; priorité « Haute » au lieu de « urgentes » (cc1b540).
- 2026-12-17 : bloc « Événements récents » (14 jours, tâches clôturées du site), même vue pour admin, technicien et RS (0db9757, a7ff9db, 81936be).
- 2026-12-17 : Événements récents seul sous « À traiter », le reste à droite (1f6e2d0).

## Historique
- 2026-12-11 : filtre sur chaque colonne (événements, devis, DI, préventif), avec =, >, <, vide ; export et compteurs suivent les filtres (4c83dc9).
- 2026-12-11 : puces DI correctif et Préventif (GS_Gmao_Corr / GS_Gmao_Prev), recherche, année, export (8eab9ae).
- 2026-12-11 : DI et O.E.P. lus par nom affiché, pour les listes créées depuis Excel (54b9026).
- 2026-12-11 : chargement plus rapide, listes préchargées en arrière-plan (7952109).
- 2026-12-11 : devis : objet affiché en entier (515c51f).
- 2026-12-18 : historique DI / Préventif : l'admin saisit ou corrige le temps ; l'envoi GMAO ne remplace jamais une saisie manuelle (4dccc99).

## Contrôles réglementaires (CR)
- 2026-12-15 : lecteurs de rapports Bureau Veritas, Socotec et Qualiconsult (RVRE CH, AALT, Q18), dont les variantes (c07ec9f, 07400bc, 36abfa4, 5d7636a, 87b0a55, b611eb7, ce98a52).
- 2026-12-15 : import avec saisie manuelle pour les rapports non reconnus ; relecture obligatoire avant enregistrement ; refus d'un doublon (a5ee918, c3af70f, 7ddd3ca, 6617218).
- 2026-12-15 : import : N° de rapport, type de contrôle, date de visite et avis modifiables sur la carte (a4ca840).
- 2026-12-15 : attestation de levée de réserves, téléchargement PDF A4, logo SE3M, signature photo redimensionnée (9ac1efc, aef3da8, 5aabcc7, 4bfcc06, 516b870).
- 2026-12-15 : RA et RS mettent à jour l'état et le devis des réserves (b556e0e).
- 2026-12-14 : passages des contrôles par semaine ; alerte maintenance SST sans passage du contrôleur (987e7b7, 427df3e, 1011c75).

## Planning et Planning SST
- 2026-12-14 : saisie manuelle d'une visite de contrôle (ajout, retrait, fusion), réservée à l'admin et au RA (62107df, fca9d8d).
- 2026-12-14 : planning CR sous le planning SST, en lecture seule (459ad3e).
- 2026-12-14 : drapeau « présence du contrôleur » par ligne (0887407, 906a069).
- 2026-12-12 : planning et Planning SST sur téléphone : légende masquée, cases plus grandes, choix du code en feuille du bas (fa88422).
- 2026-12-14 : la barre d'onglets du Suivi sur téléphone garde sa position (21a6651).

## Éditeur de rapports et export présentation
- 2026-12-28 : page Consommations (Gestion de site), choix d’un seul compteur par la liste ou par un clic dans le tableau ; onglets Chaud et Froid à la place de « Chaud / froid » dès que tous les compteurs sont précisés (3c61634, acb113b).
- 2026-12-28 : plan du rapport, le nom des pages s’affiche en entier (484a54f).
- 2026-12-28 : camemberts, « Libellés des parts » dans les réglages : un nom au choix pour chaque part et pour « Autres », repris dans la légende et l’infobulle (eac2984).
- 2026-12-28 : tableau « Mois × compteurs », case « Ajouter le total, le N-1 et l’évolution de l’ensemble ». Un sous-compteur dont le général est affiché n’est pas compté deux fois (84503f4).
- 2026-12-23 : compteurs Chaud / froid : choix Chaud ou Froid par compteur (proposé d'après le nom, colonne « Fluide » à ajouter dans GS_Meters), graphes séparés dans Consommations, énergies Chaud et Froid et page Bilan énergétique à quatre zones dans les rapports. Les totaux « Chaud / froid » ne changent pas.
- 2026-12-23 : menu Modèles rangé par catégories et sous-catégories repliables, avec le nombre de modèles ; « Mes modèles » en premier.
- 2026-12-23 : menu Modèles, page « Bilan énergétique » avec élec, eau et chaud / froid sur une seule feuille ; bâtiment appliqué à toute la page sans changer les énergies ; taille du chiffre des KPI réglable.
- 2026-12-23 : enregistrement automatique des rapports (3 s après la dernière modification), message avant de quitter si le rapport n’est pas enregistré, refus d’écraser en automatique une version modifiée ailleurs, enregistrement plus léger.
- 2026-12-23 : blocs Consommations, filtre par bâtiment, recherche de compteur, « Tout décocher » et « Appliquer aux autres blocs de la page ».
- 2026-12-23 : KPI, valeur N-1 ou évolution N / N-1 en % (hausse de conso en rouge), fond de couleur et alignement ; graphiques, barres larges et milliers à la française ; menu Modèles, une page Bilan N / N-1 par énergie.
- 2026-12-23 : menu Modèles, nom complet de chaque modèle au-dessus de son aperçu.
- 2026-12-23 : menu Modèles, une page Consommations toute faite par énergie (mois, cumul, courbe comparée à N-1, détail par compteur, commentaire).
- 2026-12-23 : listes à cocher dans le menu Rapport (Devis, Événements, DI, Préventif, Consommations) : cocher ajoute les pages du rapport mensuel, décocher les masque sans les perdre ; « Consommations » devient une source des KPI, graphiques et tableaux (sans compter deux fois les sous-compteurs, total partiel signalé) ; noms clairs des sources.
- 2026-12-23 : un rapport qui n'a pas pu être lu n'est plus remplacé par le modèle de base (message, bouton Réessayer, enregistrement bloqué) ; un nouveau rapport n'écrase jamais un rapport du même nom (9c87b61).
- 2026-12-17 : export présentation entièrement modifiable (menus, graphiques, couleurs) ; ré-export sans doublons (ba43792).
- 2026-12-17 : export HTML = éditeur complet avec données figées, une page à la fois (9efb371).
- 2026-12-17 : barre de navigation de l'export au-dessus des messages (ee4a7fd).
- 2026-12-17 : couleur rattachée à chaque client, position et couleur des étiquettes, taille, unité, position de la légende (62610c6).
- 2026-12-16 : filtrage au clic, seuils de couleur, séries libres, tableaux regroupés, jauge et options d'axes, import Excel / CSV (a14c740).
- 2026-12-16 : données gardées en mémoire, affichage immédiat à la réouverture (aac9455) ; lignes du seul site demandées à SharePoint (d788665).
- 2026-12-16 : SharePoint, Exporter et Enregistrer à droite ; menus au-dessus de la page (3f5a9b1).
- 2026-12-11 : devis lus depuis GS_Devis créée dans Excel (6128488, 7a8353d).
- 2026-12-28 : catégorie de modèles « Rapport énergétique » : couverture, sommaire, puis par énergie synoptique, consommation totale, conso d’une zone, zone et sous-compteurs, tous les sous-compteurs (8a79f4a, de27bb1).
- 2026-12-28 : tableaux de consommation « Mois / N / N-1 / évolution » et « Mois × compteurs », avec total ; un mois sans relevé affiche « — » (3f8a040).
- 2026-12-28 : DJU Météo-France automatiques (menu Rapport) : station, base, corrections à la main ; station gardée par site dans GS_Clients.StationMeteo (97d93d1).
- 2026-12-28 : export « HTML autonome » réparé : le fichier s’ouvrait sans son moteur depuis le 17/12 (a3edfbd).
- 2026-12-28 : export « HTML autonome » : commentaires, plannings et nom du site présents à la réouverture, mois figé à la date d’export ; plannings des autres sites et réglages internes retirés du fichier ; cases « Commentaire » vides et bouton « Valider » masqués (PDF aussi). Exemples de la maquette retirés de l’éditeur.
- 2026-12-28 : un général sans aucun relevé vaut la somme de ses sous-compteurs partout (il vidait le total) ; alerte quand les blocs d’une page n’ont pas le même bâtiment ou les mêmes compteurs ; évolution « — » quand les compteurs relevés ne sont pas les mêmes (276983d).
- 2026-12-28 : N-1 et évolution toujours affichés dans les rapports : somme des compteurs qui existaient à cette date, avec une note si d’autres ont été ajoutés depuis (5d4917e). Remplace l’évolution masquée (276983d).

## Gestion de site : Stock
- 2026-12-11 : stock par site (GS_Stock), entrée et sortie rapides, 28 catégories + « Autre : précision », alerte sur l'accueil sous le seuil (62b22f4).
- 2026-12-11 : si GS_Stock est absente, marche à suivre au lieu d'un bouton de création (11de783).

## Administration
- 2026-12-11 : droits par écran propres à chaque compte (GS_Access.ModulesJSON) (d42d73c).
- 2026-12-11 : rôle RA (mêmes droits que RS, plusieurs sites via GS_Access) (715e2b7).
- 2026-12-11 : recherche sur Sites et Comptes, suppression d'un compte (confirmée) (49642ee).
- 2026-12-11 : case « Tous les sites » dans les accès (0d27827).
- 2026-12-11 : sélecteur « Voir comme » (RS, RA, Technicien) (49642ee).
- 2026-12-11 : sélecteur de site rafraîchi dès qu'un accès change, sans recharger (578630b).
- 2026-12-11 : toutes les listes SharePoint lues à l'ouverture, avec état et nombre de lignes (711817a, e67a0fb).

## Envoi GMAO
- 2026-12-11 : durées NouvelAtrium converties en heures (776912b).
- 2026-12-18 : l'envoi GMAO ne remplace jamais une saisie manuelle (colonne TempsSaisi) (4dccc99).

## Application, téléphone et performances
- 2026-12-23 : synoptique, « Proposer l'arbre » refait : petits sous-compteurs, plus de 8 sous-compteurs, compteurs sans lien de taille voisine, sauts d'index, historiques de longueurs différentes et généraux à conso saisie sont pris en compte. Nouvelles propositions « À vérifier » quand une part du général n'est pas sous-comptée. Un général à conso saisie n'est plus affiché « Calculé » quand on lui rattache des compteurs.
- 2026-12-23 : synoptique de haut en bas (écran et bloc des rapports) : le général en haut, ses sous-compteurs dessous ; quand ils sont nombreux, ils se rangent en colonnes selon la place.
- 2026-12-23 : bloc Synoptique des rapports : le dessin s'adapte à la taille du bloc pour garder le texte le plus grand possible ; nouveau bloc en pleine page ; message dans les réglages si le texte est trop petit.
- 2026-12-23 : synoptique : traits d'équerre fins à coins arrondis ; disposition compacte pour les grands arbres (chaque sous-général a ses compteurs juste dessous), sans défilement de côté à l'écran.
- 2026-12-23 : synoptique : nom complet des compteurs, sur plusieurs lignes, à l'écran et dans le bloc Synoptique des rapports ; la hauteur des cartes suit le nom.
- 2026-12-23 : fiche compteur : recherche dans la liste des sous-compteurs (dès 6 compteurs) et nombre de cochés affiché ; une case cochée masquée par la recherche reste cochée (7018964).
- 2026-12-11 : application installable sur iPhone et Android : manifeste, icônes SE3M, theme-color (f7e3cf0).
- 2026-12-11 : données à jour sans F5 : relecture en fond toutes les 5 min et au retour sur l'onglet (3681565).
- 2026-12-11 : consommations et synoptique : couleur par fluide (b23b300, 5da335d).
- 2026-12-23 : roue « Chargement… » et barre verte en haut, bien visibles sur tous les écrans, à l'ouverture de l'app ; roue dans l'éditeur.
- 2026-12-23 : écrans de chargement à l'ouverture de l'app, dans l'éditeur de rapport (avec message si la lecture échoue) et dans l'import de l'historique ; barres grises animées partout (4f69b45).
- 2026-12-22 : consommations rangées au mois consommé : le relevé du 1/11 donne la conso d'octobre (écrans, synoptique, ronde, fiche compteur, blocs de rapport). Index et données enregistrées inchangés ; GSite garde l'ancien rangement.
- 2026-12-22 : un général calculé peut additionner d'autres généraux calculés (sa conso restait vide) ; la ronde enregistre les généraux de tous les niveaux.
- 2026-12-23 : consommations : bouton « Confirmer » sur une conso signalée incohérente, qui revient alors dans les totaux ; « Annuler » pour revenir en arrière. Si un index change et que la conso n'est plus la même, l'alerte revient. Demande la colonne ConsoValidee (nombre) dans GS_Readings.
- 2026-12-12 : identifiants SharePoint mémorisés, listes de l'accueil lues en parallèle (2c13daf).
- 2026-12-11 : bouton Vue RS / admin fixe au-dessus du nom (e539d79).
- 2026-12-11 : enregistrement ouvert à tous les sites (6a40e65).
