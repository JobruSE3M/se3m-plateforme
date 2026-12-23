# Règles de design – plateforme SE3M (« Atelier sobre », clair + sombre)

- Maquette de référence : https://claude.ai/artifact/Jjq6AD1stbpUk3XV7zhYQk
- Sources : `SE3M-plateforme/poc-atelier/index.html` (coque + Gestion de site) et `reporting.html` (studio). En cas de doute, le CSS de la maquette fait foi.
- Hors version actuelle (prévus plus tard) : photo du compteur, badge NFC.
- Bases : règles « taste-skill » et « impeccable » (mode Operate = outil de travail, la lisibilité passe avant l'effet).

---

## 1. Règles communes aux deux outils

### 1.1 Couleurs (tokens CSS, à reprendre tels quels)
| Token | Clair | Sombre | Usage |
|---|---|---|---|
| `--bg` | #F3F5F7 | #11161B | Fond de l'appli |
| `--surf` | #FFFFFF | #192027 | Cartes, champs, boutons |
| `--surf2` | #EBEEF1 | #141A20 | Second neutre : rail, segments, zones de dépôt, week-ends |
| `--hover` | #F1F3F5 | #202830 | Survol de ligne / bouton |
| `--ink` | #1C2430 | #E7EBEF | Texte principal |
| `--muted` | #59626E | #A3ADB8 | Texte secondaire, libellés |
| `--faint` | #8A939E | #76818D | Placeholders, titres de groupe du rail |
| `--line` / `--line2` | #E1E5EA / #CDD3DA | #28313A / #36404B | Bordures normales / au survol |
| `--pri` / `--pri-h` | #4F6512 / #435611 | #BACF18 / #C9DC3A | Bouton primaire / survol |
| `--on-pri` | #FFFFFF | #1C2430 | Texte sur primaire |
| `--acc` | #BACF18 | #BACF18 | Accent : focus, jour courant, indicateurs |
| `--sel` | rgba(186,207,24,.22) | rgba(186,207,24,.16) | Fond d'élément sélectionné |
| `--sel-ink` | #3E5010 | #D5E36B | Icône / lien sur fond sélectionné |
| `--ok` / `--ok-bg` | #2F7D32 / #E8F2E4 | #6CC070 / 14 % | Succès, « Fait », « Envoyé » |
| `--warn` / `--warn-bg` | #A86400 / #FBF0DD | #E7A64A / 14 % | « À faire », « Brouillon » |
| `--info` / `--info-bg` | #2E62C9 / #E7EEFA | #7EA6F5 / 14 % | Information |
| `--danger` / `--danger-bg` | #C8141E / #FCE7E8 | #FF5A63 / 14 % | Urgent, retard, erreur, suppression |
| `--neutral-bg` | #EEF0F3 | #222A33 | Fond des pastilles neutres et des icônes |

Couleurs de marque (charte) : rouge #E31B26, lime #BACF18, vert #779824, vert foncé #4F6512.
- Le rouge ne sert qu'à l'urgent, au retard, aux erreurs et à la suppression. Jamais pour décorer ni pour un type d'événement.
- Le lime n'est jamais une couleur de texte en clair (contraste trop faible) : seulement fond, contour ou indicateur.
- Interdits : violet / lavande, dégradés sur du texte, couleurs saturées sur des éléments inactifs.

### 1.2 Thème clair / sombre
- Deux jeux de tokens : `:root` (clair) et `:root[data-theme=dark]` (sombre). Aucune couleur en dur dans les composants.
- Bouton lune / soleil dans la barre du haut. Choix mémorisé (`localStorage se3m-big-theme`). Par défaut, celui du système.
- Le studio (iframe) reçoit le thème par `postMessage({se3mTheme})` et suit aussi l'événement `storage`.
- Les graphiques ECharts sont recréés au changement de thème (axes et textes en `--muted`, fond transparent).

### 1.3 Typographie
- Une seule police : Inter (400, 500, 600, 700), repli Segoe UI / system-ui. Pas de police d'affichage.
- Échelle fixe (pas de tailles fluides) : 11 · 12 · 12,5 · 13,5 (corps) · 14 · 16 (titre de barre) · 20 · 22 (titre de page) · 24 (KPI). Mobile : corps 14,5.
- Graisses : 400 texte, 500 libellés et boutons, 600 titres et valeurs, 700 réservé aux codes de planning.
- Interlignage 1,5. Titres en `letter-spacing:-.01em` à `-.02em`.
- Chiffres tabulaires (`font-variant-numeric: tabular-nums`) dans tous les tableaux, KPI, index et plannings.
- Pas de sur-titre (petit libellé en capitales au-dessus d'un titre), pas de capitales espacées pour les titres de section.

### 1.4 Icônes
- Un seul jeu SVG au trait : grille 24 px, trait 1,75, bouts arrondis, `stroke: currentColor`, 18 px par défaut.
- Aucun emoji ni caractère Unicode à la place d'une icône.
- Icônes utilisées : accueil, bâtiment, graphique, crayon, liste, calendrier, calendrier semaine, éclair (ronde), tendance (conso), réglages, dossier, envoi, import, alerte, info, lune, soleil, clé (sous-traitant), menu, plus, croix, œil, retour, plein écran, téléphone, loupe, coche, corbeille, utilisateurs, cadenas, chevrons.

### 1.5 Espacements, rayons, ombres
- Grille de 4 px. Espaces courants : 8 entre contrôles, 12 dans une rangée de formulaire, 14 entre cartes, 16 dans une carte, 22-24 de marge de page sur PC, 14 sur mobile.
- Plus d'espace au-dessus d'un titre qu'en dessous.
- Rayons : 6 (petits segments), 8 (`--r` : boutons, champs), 12 (`--rl` : cartes), 999 (pastilles), 18 (feuille mobile).
- Ombres : `--sh` (cartes, au repos) et `--sh2` (survol de carte cliquable, tiroir, éléments flottants). Ombres toujours décalées et floues, jamais de halo coloré.
- Deux niveaux de boîte maximum (une carte dans une page, jamais carte dans carte).
- Pas de verre / flou sauf la barre d'onglets mobile.
- Pas de barre colorée sur un seul côté d'une carte ou d'un élément actif : utiliser un fond teinté, une pastille ou une icône.

### 1.6 Composants et états
Chaque composant interactif a les états : repos, survol, focus clavier, actif (enfoncé), désactivé, chargement, erreur, vide.
- **Boutons** : hauteur 36 px (48 px sur mobile), padding 0 12 px, icône à gauche, gap 7 px.
  - Primaire : `--pri`, un seul par écran.
  - Secondaire : `--surf` + bordure `--line`, survol `--line2` + `--hover`.
  - Fantôme : sans bordure, pour les actions discrètes et la fermeture.
  - Icône seule : 36 × 36 avec `title`/`aria-label`.
  - Enfoncé : descend de 1 px. Désactivé : opacité 45 %, non cliquable.
- **Champs** : hauteur 40 px, bordure `--line`, survol `--line2`, focus = bordure `--pri` + anneau 3 px `--sel`, erreur = bordure + anneau `--danger`. Libellé au-dessus (12,5 px, 500), astérisque rouge pour l'obligatoire. Message d'erreur sur le champ concerné, avec le problème et la solution.
- **Segments** (filtres, modes) : fond `--surf2`, bouton actif `--surf` + ombre `--sh` + 600.
- **Pastilles** : fond neutre + point coloré de 6 px. Variantes d'état : `urg` (rouge), `wip` (orange), `okk` (vert).
- **Cartes** : `--surf`, bordure `--line`, rayon 12, `--sh`. Carte cliquable : survol = monte de 2 px + `--sh2`.
- **Tableaux** : en-tête collant, 12 px `--muted` 500 ; lignes séparées par `--line`, survol `--hover`, ligne cliquable = curseur main.
- **Tiroir latéral** (détail) plutôt qu'une modale : 440 px à droite, plein écran sur mobile, fermeture par croix et Échap. Modale seulement si une confirmation bloquante est indispensable.
- **Toast** : en bas au centre, fond `--ink`, texte `--bg`, 2,2 s.
- **États vides** : un titre court + une phrase qui dit quoi faire (jamais « Aucune donnée » seul).
- **Chargement** : squelettes à la place du contenu, avec une roue « Chargement… » et une barre en haut, bien visibles (demande Joe 23/12/2026).

### 1.7 Mouvement
- 150-250 ms (`160ms cubic-bezier(.2,.7,.2,1)`), uniquement pour montrer un changement d'état (survol, ouverture de tiroir, sélection).
- Pas d'animation d'entrée de page, pas d'apparition au défilement, pas de carrousel, pas d'effet de parallaxe.
- `prefers-reduced-motion` : toutes les transitions coupées.

### 1.8 Accessibilité et éléments du navigateur
- Contraste texte ≥ 4,5:1 (≥ 3:1 pour les grands textes), y compris les placeholders.
- Anneau de focus visible partout : 2 px `--acc`, décalé de 2 px.
- Cibles tactiles ≥ 44 px (48 px sur mobile).
- Sélection de texte en `--sel`, barres de défilement fines aux couleurs du thème.
- Chaque contrôle a un libellé (visible ou `aria-label`).

### 1.9 Structure et rédaction
- Coque commune : rail à gauche (Accueil / Gestion de site / Reporting + liens de l'app active), barre du haut (fil d'Ariane, recherche, site actif, Vue RS, thème, pastille SharePoint).
- Rail : fond `--surf2`, élément actif = fond `--sel` + texte 600, sans barre latérale. Repliable à 64 px.
- Points de rupture : 1100 px (en-tête d'accueil sur 2 lignes), 900 px (rail en icônes, grilles en 2 colonnes, accueil sur 1 colonne), 760 px (mobile : rail masqué, barre d'onglets).
- Vocabulaire identique partout : « Nouvel événement », « Fait marquant », « Information », « Astreinte », « Sous-traitant », « Ronde compteurs », « Rapport », « Enregistrer ». Les boutons disent l'action (« Valider la ronde », pas « OK »).
- Dates au format JJ/MM/AAAA, mois en toutes lettres dans les titres (« novembre 2026 »), nombres avec espace des milliers (fr-FR).
- Rôle RS : les écrans non autorisés disparaissent du menu ; « Vue RS » / « Vue admin » dans la barre.

---

## 2. Gestion de site (terrain, mobile d'abord)

### 2.1 Principes
- Conçu d'abord pour un téléphone utilisé sur site, en plein jour : grands contrôles, saisie rapide.
- Aucune carte ni aucun élément ne dépasse la largeur de l'écran (testé à 360 et 390 px). Seuls les plannings et les segments de filtre défilent horizontalement, dans leur propre zone.

### 2.2 Navigation mobile (≤ 760 px)
- Barre d'onglets en bas : Accueil · Planning · **Nouveau** (bouton rond primaire de 48 px au centre) · Ronde · Plus.
- « Plus » ouvre une feuille depuis le bas avec tous les écrans de Gestion de site et de Reporting.
- Barre du haut réduite : titre sur une ligne (coupé avec « … »), site actif (128 px max), Vue RS (icône seule), thème.
- Les raccourcis de l'Accueil et le bouton « Nouveau » de l'historique sont masqués (la barre d'onglets les remplace).

### 2.3 Accueil
- Ordre : salutation + date + site (raccourcis à droite sur PC) → bandeau de 4 chiffres compact (cliquable vers l'écran concerné) → liste « À traiter » (2/3) + « Aujourd'hui sur site » et « Sous-traitants cette semaine » (1/3).
- Pas de grille de cartes identiques, pas de gros chiffre isolé façon tableau de bord marketing.
- « À traiter », trié par urgence : rapport en retard (icône rouge) → ronde à faire (orange) → passages SST à confirmer → actions à prévoir des faits marquants. Chaque ligne : icône, titre, détail, pastille d'état, bouton d'action.
- Mobile : chaque ligne sur 2 niveaux (texte en haut, pastille + bouton en dessous) ; chiffres en 2 × 2.

### 2.4 Nouvel événement
- Une carte, largeur max 780 px, une colonne sur mobile.
- Type d'événement en 4 gros boutons (2 × 2 sur mobile) ; le choix change les champs affichés.
- Valeurs par défaut : site actif, date du jour (début et fin).
- Grands textes (Opérations, Actions, Commentaire) en pleine largeur ; petits champs (CRI, heures, société, lot) en 3 colonnes sur PC.
- Boutons en bas à droite : Annuler (secondaire) + Enregistrer (primaire). Champ manquant = erreur sur le champ + focus dessus.

### 2.5 Historique
- PC : tableau Date · Type · Localisation · Opérations · Actions · Société/Lot, en-tête collant, clic sur une ligne = tiroir de détail.
- Mobile : chaque entrée devient une fiche (date en gras + pastille de type, puis lieu, opérations, actions) ; colonnes vides masquées.
- Filtres : segments de type (défilants sur mobile) + recherche + compteur « N entrée(s) » + Export Excel.
- Pastilles de type : Fait marquant = point orange, Information = bleu, Astreinte = graphite, Sous-traitant = vert.

### 2.6 Planning et Planning SST
- Grille avec première colonne (noms) collante, cases de 34 px, week-ends en `--surf2`, colonne du jour en `--sel` avec en-tête en gras.
- Les couleurs des codes viennent des données (légende GS_Planning / GS_PlanningSst) et sont affichées dans la légende au-dessus.
- Un clic sur une case = code suivant (cycle), survol = contour lime.
- Mobile : colonne des noms réduite à 140 px avec « … ».

### 2.7 Ronde compteurs
- PC : vue liste (Compteur + unité · Index précédent · Nouvel index · Consommation), coche verte quand l'index est valide.
- Mobile : vue pas à pas par défaut (bouton pour passer de l'une à l'autre) : barre de progression segmentée, « Compteur n sur N », nom en 20 px, index précédent, champ d'index centré en 26 px, boutons Précédent / Suivant de 48 px, dernier bouton = « Valider la ronde ».
- Index inférieur au précédent : message rouge sous le champ. Index vide : on ne passe pas au suivant (erreur sur le champ).

### 2.8 Consommations et Admin
- Consommations : segments Électricité / Eau / Gaz, 3 chiffres (cumul, écart N-1 en vert si baisse / rouge si hausse, mois), graphique barres N + ligne pointillée N-1.
- Admin : tableaux Utilisateurs et Droits par app ; rôles admin / user / RS.

---

## 3. Reporting (bureau, édition de rapports)

### 3.1 Principes
- Conçu pour le PC (édition). Sur mobile : consultation et commentaires seulement (vue RS).
- À l'ouverture de l'éditeur, le rail de la coque se replie en icônes ; bouton « Plein écran » pour masquer la coque.
- Le studio doit reprendre les tokens de la section 1. Aujourd'hui il garde encore ses propres variables, son verre et un focus bleu : **à aligner**.

### 3.2 La page du rapport
- Toujours blanche et opaque, texte #1C2430, même en thème sombre : c'est le livrable PDF.
- Format 16:9, ombre douce, rayon 6 px. Pied de page : « SE3M · client », période, « n / N ».
- Les couleurs des graphiques suivent la charte du rapport, pas le thème de l'appli. Palette actuelle : #2E6FE8, #BACD00, #F59E0B, #838383, #4AA3D8, #E31222, #9B59B6, #1A5276, #C9D36A, #16A085 → **remplacer le violet #9B59B6** (interdit) par une teinte de la charte, par exemple le vert #779824.
- Le rouge dans un graphique = valeur hors seuil uniquement.

### 3.3 Disposition de l'éditeur
- Barre de l'éditeur : site + nom du rapport + état (« Enregistré »), segment Données / Construire / Aperçu au centre, période, annuler / rétablir, SharePoint, Exporter, **Enregistrer** (seul bouton primaire).
- Rail d'icônes à gauche : Insérer, Modèles, Données, Rapport, Client, Aide en bas.
- Volet Menu (gauche) et volet Réglages (droite) : repliables **à la main uniquement** (boutons « ⟨ Menu » et « Réglages ⟩ »), jamais d'ouverture ou de fermeture automatique au clic ou au survol d'un visuel.
- Bandeau « Plan · N pages » sous la page : pagination ‹ n/N ›, + Page, + Modèle, dupliquer, supprimer, + au début, + à la fin, vignettes des pages (page active entourée de lime avec son numéro sur fond lime). « Masquer les aperçus » réduit le bandeau.

### 3.4 Sélection et manipulation des visuels
- Survol : contour 1 px vert à 35 %.
- Sélection : contour 1,5 px #779824, décalé de 3 px, halo 6 px lime à 22 %, rayon 6 px ; poignée de redimensionnement ronde blanche bordée de vert. **Jamais de bleu.**
- Repères d'aimantation (centre, marges, autres blocs) pendant le déplacement ; Alt les désactive.
- Raccourcis : Suppr / Retour arrière, Ctrl+C / Ctrl+V, Ctrl+Z / Ctrl+Y.

### 3.5 Panneaux
- Insérer : tuiles en grille de 3 (Graphique, KPI, Tableau / Texte, Image, Commentaire / Dates, Planning, Planning SST), puis Suggestions.
- Modèles : cartes compactes (vignette 84 px + nom + bouton), une par page du rapport ESSEC + modèles perso.
- Réglages (inspecteur) : titre de la page, résumé (période, site, nombre de blocs), puis onglets Données / Affichage / Style quand un bloc est sélectionné. Sans sélection : « Clique un bloc pour le régler. »

### 3.6 Vue RS (responsable de site)
- Aperçu forcé (segment Construire désactivé), bandeau d'information en haut.
- Seules les zones « Commentaire » sont modifiables, avec Valider / Modifier.
- Dans la coque, « Éditeur » devient « Consulter le rapport ».

### 3.7 Liste des rapports, Envoi GMAO, Import
- Rapports : cartes avec vignette, nom, site · période · nb de pages, pastille Brouillon (orange) / Envoyé (vert), date de modification ; filtres Tous / Brouillons / Envoyés ; « + Nouveau rapport » primaire.
- Envoi GMAO et Import historique : une carte de 780 px max, zone de dépôt en pointillés, choix du type et du mode (essai puis réel), barre de progression lime, bilan en texte.
