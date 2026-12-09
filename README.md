# Plateforme SE3M

Fusion de **GSite** (gestion de site) et du **studio de reporting** en une seule application web, sur les mêmes listes SharePoint (`se3m.sharepoint.com/sites/GestionDeSite`) et la même connexion Microsoft (app Azure « Gsite-SE3M »).

En ligne : https://jobruse3m.github.io/se3m-plateforme/ · Démo sans connexion (données fictives) : `?demo=1`

## Références
- `design/PROMPT_DEV_PLATEFORME.md` : brief de développement.
- `design/REGLES_DESIGN.md` : règles de design (font foi pour le visuel avec la maquette `design/poc-atelier/`).
- `design/NOTE_AGENT_DEV.md`, `design/PROMPT_MODELES_PAGE.md` : détail écran par écran.

## Développement
```bash
npm ci
npm run dev     # http://localhost:5173/se3m-plateforme/?demo=1
npm test        # tests sur un faux Microsoft Graph (aucun appel réseau)
npm run build
```

## Structure
| Dossier | Rôle |
|---|---|
| `src/config.js` | Identifiants publics de l'app Azure, site et listes SharePoint, interrupteur d'écriture |
| `src/core/graph.js` | Client Graph : pagination, réessai 429/503/504, écritures ligne par ligne, suppression seulement confirmée |
| `src/core/auth.js` | MSAL navigateur (redirection), une seule connexion |
| `src/core/lists.js` | Conversions SharePoint ↔ app (formats GSite, correctif Impact) |
| `src/core/roles.js` | Rôles admin / user / RS, écrans autorisés, sites visibles |
| `src/core/fake-graph.js` | Faux Graph pour les tests et le mode démo |
| `src/ui/` | Coque (rail, barre, onglets mobiles), thème, icônes SVG |
| `src/views/` | Écrans |

## Règles
- Aucun secret, jeton ou mot de passe dans le code, les commits ou les logs.
- Écritures SharePoint ligne par ligne (create / update / delete explicites), jamais de « tout réécrire ».
- Jamais de suppression de ligne ou de colonne sans accord explicite de Joe.

## Avancement
| Lot | Contenu | État |
|---|---|---|
| 1 | Socle : coque, connexion, lecture des listes, thèmes, rôles | Livré (lecture seule) |
| CR | Contrôles réglementaires : import PDF (BV, Socotec, Qualiconsult), suivi des rapports et observations (`src/cr/`, `scripts/cr-lists.md`) | Branche `cr-controles-reglementaires`, démo seulement |
| 2 | Gestion de site : Nouvel événement (4 types, tous les champs), Planning, Planning SST | Livré (écritures ouvertes site par site, config WRITES) |
| 3 | Données : historique, devis, Envoi GMAO, import | À faire |
| 4 | Compteurs unifiés | À faire |
| 5 | Reporting : studio intégré, Modèles de page | À faire |
