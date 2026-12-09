Ajoute au studio de reporting (dépôt JobruSE3M/reporting-se3m, dossier web/ puis `python outils/build_web.py` pour docs/) un panneau « Modèles de page ». Ne touche à rien d'autre.

Référence visuelle et comportement : maquette https://claude.ai/artifact/Jjq6AD1stbpUk3XV7zhYQk (Reporting › Éditeur, icône « Modèles » du rail), source `SE3M-plateforme/poc-atelier/reporting.html` (fonctions tplBase, tplPerso, tplAll, MENUS.tpl, actions tplins / tpladd / tpldel). Règles de design : `SE3M-plateforme/REGLES_DESIGN.md` §3.

Fonction
1. Un modèle = une page complète (titre + blocs avec leur position, taille, type, source, colonnes, réglages), sans les données chargées.
2. Rail d'icônes de l'éditeur : entrée « Modèles » entre « Insérer » et « Données ». Elle ouvre le volet Menu sur la liste des modèles.
3. Deux groupes dans la liste :
   - « Mes modèles » : modèles enregistrés par l'utilisateur, en premier.
   - « Rapport de référence » : un modèle par page du rapport « ESSEC – Rapport mensuel » (lu dans GS_StudioConfigs, pas codé en dur). Nom = titre de la page sans numéro ni mois (« 4.1. Faits marquants – novembre 2026 » → « Faits marquants »).
4. Carte compacte par modèle : vignette 16:9 de 84 px (rectangles des blocs à l'échelle), nom, nombre de blocs + sources utilisées, bouton « Insérer ». Bouton corbeille sur « Mes modèles » seulement.
5. « Insérer » ajoute une copie du modèle juste après la page courante, avec de nouveaux identifiants de blocs, puis l'affiche. Les jetons ({{client}}, {{mois}}, {{periode}}…) et la période sont ceux du rapport ouvert. Annulable par Ctrl+Z.
6. « ＋ Enregistrer la page n comme modèle » en haut du panneau, et bouton « ＋ Modèle » dans le bandeau « Plan · N pages » : demande le nom (pré-rempli avec le titre de la page), enregistre, toast « Modèle enregistré ».
7. Stockage : dans GS_StudioConfigs, une ligne par modèle, Title = `tpl§<nom>`, Json = la page (même compression zlib+base64 et même découpage `§2` au-delà de 50 000 caractères que les configs). Hors connexion : localStorage `studio-tpl-perso-v1`, puis synchronisation à la connexion. Ces lignes `tpl§` ne doivent pas apparaître dans la liste des rapports.
8. Droits : admin = insérer, enregistrer, supprimer. RS = panneau masqué.
9. État vide de « Mes modèles » : « Aucun modèle perso. Enregistre une page pour la réutiliser dans d'autres rapports. »

Design (Atelier sobre)
- Tokens clair/sombre existants, icônes SVG au trait (pas d'emoji), bouton primaire unique = « Enregistrer la page comme modèle ».
- Carte : fond `--surf`, bordure `--line`, rayon 10, grille vignette 84 px + texte. Survol : bordure `--line2`. Vignette : fond blanc, blocs en gris, titre de page en graphite, même en thème sombre.
- Suppression : confirmation dans la carte (« Supprimer ? Oui / Non »), pas de fenêtre modale.

Tests attendus (faux Graph)
- Insérer un modèle de référence crée une page identique, aux nouveaux identifiants près, et le rapport d'origine n'est pas modifié.
- Enregistrer → recharger → le modèle est toujours là. Supprimer → la ligne `tpl§` disparaît de GS_StudioConfigs.
- La liste des rapports n'affiche jamais de `tpl§`.
- Ctrl+Z après une insertion retire la page.
