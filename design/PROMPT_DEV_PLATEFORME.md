# Prompt de passation : Plateforme SE3M (fusion GSite + Studio de reporting)

Tu es le développeur de la nouvelle **Plateforme SE3M**. Lis ce document en entier avant d'écrire une ligne de code. Les fichiers cités en « Annexes » font partie du brief.

---

## 1. Contexte et but

SE3M est une société de maintenance multitechnique (Puteaux). Les responsables de site (RS) et l'ingénieur méthodes (Joe Brunet, admin) utilisent aujourd'hui **deux outils web séparés**, qui travaillent sur **les mêmes données SharePoint** :

| Outil | Dépôt | En ligne | Rôle |
|---|---|---|---|
| **GSite** (Gestion de site) | https://github.com/JobruSE3M/GSite | https://jobruse3m.github.io/GSite/ (attention à la casse) | Saisie terrain : faits marquants, astreintes, sous-traitants, informations ; plannings ; compteurs |
| **Studio de reporting** | https://github.com/JobruSE3M/reporting-se3m | https://jobruse3m.github.io/reporting-se3m/ | Éditeur de rapports mensuels clients (remplace Power BI), envoi des exports GMAO vers SharePoint, import d'historique |

**Le but : fusionner les deux en une seule application** (« big app », pensée pour les RS), avec **les mêmes données, les mêmes listes SharePoint et la même connexion Microsoft**. On ne crée pas de nouvelle base : on réutilise ce qui existe. La GMAO (NouvelAtrium) n'est **pas** dans le périmètre actuel.

À plus long terme, cette app pourra devenir une GMAO propriétaire SE3M ouverte aux clients, sur une autre infrastructure de base de données. **Pas maintenant** : SharePoint reste la seule source de données, pour un usage interne SE3M uniquement.

## 2. Nouveau dépôt

1. Joe crée le dépôt (tu ne peux pas le créer toi-même). Nom proposé : **`JobruSE3M/se3m-plateforme`**, public (pour GitHub Pages), vide.
2. Tu y poses :
   - `design/` : `REGLES_DESIGN.md`, `NOTE_AGENT_DEV.md` et la maquette `poc-atelier/` (index.html + reporting.html + logos). Ce sont les références.
   - le code de l'app.
3. Déploiement : GitHub Pages depuis `main` (dossier `/docs` ou action de build). URL attendue : `https://jobruse3m.github.io/se3m-plateforme/`.
4. **Joe doit ajouter cette URL comme URI de redirection SPA** dans l'app Azure (voir §3). Rappelle-le-lui au moment du premier déploiement.
5. Les deux anciens dépôts restent en ligne et intacts jusqu'à la bascule. Tu les **lis** pour récupérer le code utile, et tu n'y pousses rien sans demande explicite.

## 3. Microsoft / Azure / SharePoint

- **App Azure existante** : « Gsite-SE3M » (plateforme SPA). Client ID et tenant : à lire dans `GSite/src/config/graph.js`. Ne crée pas de nouvelle app Azure.
- **Scopes** : `Sites.ReadWrite.All` et `User.Read`. Joe n'a **pas** `Sites.Manage.All`, donc l'app ne peut ni créer de liste ni supprimer de colonne. Les listes et colonnes se créent à la main par Joe ; propose-lui un modèle (colonnes + types) quand il en faut une.
- **Connexion** : MSAL navigateur (msal-browser), une seule connexion pour toute l'app. Réutilise `GSite/src/modules/auth.js` et `reporting-se3m/web_extra/webapi.js` (MSAL + Graph + SheetJS, mêmes routes que l'ancien serveur).
- **Site SharePoint** : `se3m.sharepoint.com/sites/GestionDeSite`.
- **Interdits** : aucun secret, jeton ou mot de passe dans le code, les commits ou les logs. Rien en `localStorage` qui ressemble à un jeton en dehors du cache MSAL.

### Listes SharePoint (source unique de vérité)
| Liste | Contenu | Clé / format |
|---|---|---|
| GS_Users | Utilisateurs et rôles | Title = email, Role = admin / user (RS à ajouter, voir §5). GSite crée l'utilisateur en « user » s'il est absent |
| GS_Access | Accès par site | Voir code GSite |
| GS_Clients | Sites clients | Un client absent ici rend ses entrées invisibles dans GSite |
| GS_Entries | Événements | Title, DateDebut / DateFin `YYYY-MM-DD`, Client, EntryType (Fait marquant / Information / Astreinte / Sous-traitant), Localisation, Operations, Actions, Commentaire, Impact (Oui/Non), CRI, Intervenant, LotTechnique, HeureAppel / HeureArrivee / HeureDepart `HH:MM`, Societe, Lot, UserId. Format exact : `GSite/src/modules/api.js` (entryToSP) |
| GS_Planning | Planning équipe | Title = site, DataJSON {employees, cells "i_YYYY-M-D"} |
| GS_PlanningSst | Planning sous-traitants | DataJSON {ssts, cells "i_YYYY_Sn"}, codes P / F / R |
| GS_Meters / GS_Readings | Parc compteurs / relevés | Voir code GSite |
| GS_Devis | Devis (export Sellsy) | Clé = Id document ; colonne de choix « Type devis » (nom interne `Typedevis`) |
| GS_Gmao_Corr | DI correctif (export NouvelAtrium) | Clé = id de DI |
| GS_Gmao_Prev | Préventif O.E.P. (export NouvelAtrium) | Clé = id entier |
| GS_StudioConfigs | Configs de rapports | Title + Json (zlib+base64). Au-delà de 50 000 caractères, découpage en lignes `nom§2`, `nom§3`… Colonnes DateMaj / Auteur **absentes** chez Joe : n'envoyer que les colonnes qui existent |
| GS_StudioComments | Commentaires RS | Title = `rapport|période|bloc`, Rapport, Periode, Bloc, Texte, Auteur, Valide, DateMaj |

### Pièges connus, à corriger en priorité
1. **GSite `apiSaveAll('entries')` supprime dans SharePoint toute ligne absente de la mémoire du navigateur.** Un import fait pendant que GSite est ouvert peut être effacé. Dans la nouvelle app : **écritures ligne par ligne (create / update / delete explicites), jamais de « tout réécrire »**.
2. **Bug Impact** : le formulaire met « Non » en texte, et `entryToSP` fait `e.impact ? 'Oui' : 'Non'`, donc une nouvelle saisie sort toujours « Oui ». À corriger.
3. **Saisie incomplète** : chaque type d'événement doit enregistrer **tous** ses champs (Commentaire, CRI, Intervenant, LotTechnique, HeureDepart compris).
4. **Throttling 429** : réessai avec attente sur les requêtes batch Graph (déjà géré dans reporting-se3m).
5. **Dates** : GS_Entries attend `YYYY-MM-DD`, l'affichage est en `JJ/MM/AAAA`.

## 4. Structure de l'app (validée par Joe sur maquette)

Coque commune : rail à gauche + barre du haut (fil d'Ariane, recherche, **site actif commun à toute l'app**, Vue RS, thème clair/sombre, pastille SharePoint).

| App du rail | Écrans |
|---|---|
| **Accueil** | Salutation + raccourcis, bandeau de 4 chiffres, liste « À traiter » triée par urgence, Aujourd'hui sur site, Sous-traitants de la semaine |
| **Gestion de site** | Nouvel événement, Planning, Planning SST, Ronde compteurs (liste sur PC, pas à pas sur mobile), Consommations, Administration |
| **Reporting** | Rapports (liste), Éditeur (le studio actuel) |
| **Données** | **Historique des données** (une seule page, puces par type : Tous les événements, Faits marquants, Informations, Astreintes, Sous-traitants, Devis, DI correctif, Préventif, Compteurs), Envoi GMAO, Import historique |

Le détail écran par écran, avec colonnes, indicateurs et actions, est dans **NOTE_AGENT_DEV.md**. Le rendu attendu est dans **la maquette**. En cas de doute, la maquette fait foi pour le visuel et la note pour la logique.

## 5. Logique métier

### Rôles
- **admin** (méthodes, Joe, Sandhosh) : tout.
- **user** (technicien / RS saisie) : saisir et consulter en Gestion de site.
- **RS** (responsable de site, vue client interne) : consultation. Dans le rapport : aperçu forcé, seules les zones « Commentaire » sont modifiables (Valider / Modifier). Dans Données : lecture seule. Les écrans non autorisés disparaissent du menu.
- Rôle lu dans GS_Users. Le vrai verrou reste les droits SharePoint (lecture seule sur GS_StudioConfigs pour les non-admins).

### Événements (GS_Entries) : colonnes par type = champs du formulaire
- **Fait marquant** : Date, Localisation, Opérations réalisées*, Actions à prévoir, Commentaire, N° CRI, Impact énergétique.
- **Information** : Date, Localisation, Opérations réalisées*, Actions à prévoir, Commentaire.
- **Astreinte** : Date, Heure d'appel, Heure d'arrivée, Heure de départ, Délai (arrivée − appel), Durée (départ − arrivée), Localisation, Intervenant, Lot technique, Symptôme*, Compte-rendu, Commentaire.
- **Sous-traitant** : Date, Société, Lot, Heure d'arrivée, Heure de départ, Durée, Localisation, Nature des travaux*, Descriptif des actions, Commentaire.
- (*) obligatoire. Valeurs par défaut : site actif, date du jour.
- Le bouton « Colonnes » permet d'en ajouter ou d'en retirer. Le choix est mémorisé par type.

### Devis (GS_Devis) : « Type devis », règles de Joe (dans l'ordre)
1. **Sécurité** dès qu'un organe de sécurité est concerné (incendie, BAES, coupe-feu, levée de réserve, légionelle…), même pour un remplacement.
2. Sinon tout **remplacement** = **Fonctionnement**.
3. **Amélioration** uniquement si le devis induit une économie d'énergie (LED, détecteurs de présence…).
4. Amélioration sans économie d'énergie = **Confort**.
5. Devis P2 (contrat de maintenance) : pas de type, non affichés dans les rapports.
6. Le reste (réparation, maintenance, renfort, événementiel) = **Fonctionnement**.
- Dans Données › Devis : type modifiable dans la cellule. Une cellule vide affiche « À classer » en rouge, avec une **suggestion** issue de ces règles, applicable en un clic, et un filtre « Seulement à classer ». Les modifications sont groupées dans une barre « Enregistrer dans SharePoint ».
- Indicateurs : montant accepté + facturé, montant en attente client, taux de transformation, nombre « à classer ».

### Compteurs (GS_Meters + GS_Readings)
- Un compteur : code `<SITE>-<ÉNERGIE>-<n°>`, nom, bâtiment, énergie (Électricité, Eau, Gaz, Calories, Froid), rôle Général / Divisionnaire (+ parent), unité, n° de série, coefficient (TC), mise en service, mode de relevé.
- **Une seule liste de compteurs** pour la Ronde et pour Données. Un index saisi en ronde apparaît partout (dans la maquette, ce sont encore deux jeux de données : à unifier).
- Contrôles : index inférieur au précédent → « Index incohérent » ; consommation au-dessus d'un seuil réglable par rapport à la moyenne → « Dérive » ; part non sous-comptée = Général − Σ divisionnaires.
- Actions : saisir ou corriger un index (recalcul de la conso), ajouter un relevé hors ronde (date, index, source, commentaire), **remplacement de compteur** (index de dépose, index de pose, date, nouveau n° de série : la conso ne doit pas devenir négative).
- Photo du compteur et badge NFC : **prévus plus tard, pas dans cette version**.

### GMAO (NouvelAtrium, pas d'API)
- Les exports sont téléchargés à la main (.xlsx) puis envoyés par « Envoi GMAO » : bilan d'essai, puis envoi réel, sans doublon (clé = id). Préventif → GS_Gmao_Prev, DI → GS_Gmao_Corr, devis Sellsy → GS_Devis.
- Reprends `reporting-se3m/outils/gmao_vers_sharepoint.py` et `web/envoi.js` pour la logique.

### Reporting
- Rapport mensuel = mois précédent + cumul depuis le 1er janvier + comparaison N-1. Le rapport « ESSEC – Rapport mensuel » dans GS_StudioConfigs sert de référence.
- Le studio actuel (reporting-se3m/web) est intégré tel quel dans la coque, puis aligné sur les tokens. La page du rapport reste blanche, même en sombre. Palette des graphiques sans violet.
- Données › Historique des données indique pour chaque liste quelles pages du rapport l'utilisent, et chaque correction y est reprise au prochain rafraîchissement.

## 6. Design

**Lis `design/REGLES_DESIGN.md` en entier** : tokens clair/sombre exacts, typographie Inter, icônes SVG au trait (aucun emoji), composants et tous leurs états, mobile d'abord pour Gestion de site, PC d'abord pour Reporting, rien ne dépasse l'écran à 360 px. Les points non négociables :
- Un seul bouton primaire par écran.
- Le rouge est réservé à l'urgent et aux erreurs.
- Sélection en vert, jamais en bleu.
- Les volets ne s'ouvrent jamais automatiquement.
- Un tiroir latéral plutôt qu'une modale.

## 7. Méthode de travail

- **Par lots courts**, chacun testable par Joe sur ses vraies données. Ordre conseillé :
  1. Socle : nouveau dépôt, coque, connexion MSAL, lecture des listes, thème clair/sombre, rôles.
  2. Gestion de site mobile : Accueil « À traiter », Nouvel événement (tous les champs + correctif Impact), plannings. Écritures ligne par ligne.
  3. Données › Historique des données (événements + devis avec Type devis) + Envoi GMAO + Import historique.
  4. Compteurs unifiés (ronde + Données).
  5. Reporting : intégration du studio dans la coque, alignement design, panneau Modèles de page (`PROMPT_MODELES_PAGE.md`).
- Pour chaque lot : courte fiche de ce qui change, tests sur un faux Graph (mock), puis **demande à Joe avant toute écriture sur les vraies listes**.
- **Jamais** de suppression de ligne ou de colonne SharePoint sans accord explicite de Joe. Les corrections passent par une mise à jour, pas par une suppression.
- Commits clairs, une PR par lot si Joe le demande, sinon push sur `main` après son go.
- Réponses à Joe en français, courtes, avec tableaux. Il dicte à la voix : corrige les fautes de transcription sans lui demander.

## 8. Annexes (à copier dans `design/` du nouveau dépôt)
- `REGLES_DESIGN.md` : règles de design exhaustives.
- `NOTE_AGENT_DEV.md` : fonctionnalités et graphisme écran par écran, décisions de Joe.
- `PROMPT_MODELES_PAGE.md` : spécification du panneau Modèles de page.
- `poc-atelier/` : maquette cliquable (index.html = coque + Gestion de site + Données, reporting.html = studio). En ligne : https://claude.ai/artifact/Jjq6AD1stbpUk3XV7zhYQk
