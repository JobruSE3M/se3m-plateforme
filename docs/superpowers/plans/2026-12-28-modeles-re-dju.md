# Modèles de page du RE et DJU automatiques : plan de réalisation

> **Pour l'exécutant :** superpowers:executing-plans, tâche par tâche, dans cette session (« go » de Joe le 28/12/2026).

**Goal :** 8 modèles de page RE branchés sur les compteurs, deux présentations de tableau, DJU Météo-France automatiques avec station mémorisée par site.

**Architecture :** les calculs restent dans `public/editor/live.js` (`table`, `fill`). Les modèles sont décrits dans un fichier à part, `public/editor/re.js` (données pures). Les DJU sont lus et calculés par la plateforme (`src/core/dju.js`) et passés à l'éditeur par `SE3M_HOST.dju`, comme le synoptique.

**Tech Stack :** JS sans framework, ECharts, Vitest, API tabulaire data.gouv.fr.

**Spec :** docs/superpowers/specs/2026-12-28-modeles-re-dju-design.md

## Global Constraints
- Rapports existants et modèle RE de base inchangés ; aucun nouveau réglage actif par défaut sur un bloc existant.
- Mois sans relevé : « — », jamais 0. Aucun total entre compteurs.
- Aucune donnée ni nom de client réel dans le code, les tests, la démo.
- Aucun push sans carte de décision et accord de Joe.

## Review Focus
- Site avec un seul an de relevés : N-1 et évolution à « — », pas de division par zéro (tâche 1).
- Deux compteurs de même nom : deux colonnes distinctes (tâche 1).
- data.gouv.fr en panne ou lent : rapport ouvert et exporté avec les valeurs gardées (tâche 3).
- Valeur DJU corrigée à la main : jamais écrasée (tâche 3).
- Colonne StationMeteo absente : choix gardé dans le rapport, message clair, aucune écriture (tâche 3).

## Tâche 1 : deux présentations du bloc Tableau
**Files :** `public/editor/live.js`, `public/editor/index.html` ; test `tests/editor-tableau-conso.test.js`
**Produces :** `b.vue = 'evo' | 'compteurs'` ; `b.dju = true` ; calculés : `b.outCols`, `b.rows`, `b.total`, `b.heads`, `b.note` (retirés par `strip`). `s.dju = 'n' | 'n1'` sur une série.
- [ ] Tests : lignes par mois, évolution, total partiel, compteurs de même nom, tous les compteurs si rien n'est coché, cumul arrêté au dernier mois relevé, `strip`.
- [ ] Code, tests au vert, commit.

## Tâche 2 : les 8 modèles
**Files :** `public/editor/re.js` (créé), `public/editor/index.html` ; test `tests/editor-modeles-re.test.js`
**Produces :** `window.SE3M_RE.modeles(energies) -> [{ n, page }]`, catégorie « Rapport énergétique ».
- [ ] Tests : 3 modèles généraux + 5 par énergie, blocs dans la page 1280 × 720, bonne énergie, DJU seulement sur le chaud, aucun nom de client.
- [ ] Code, script embarqué dans l'export HTML, commit.

## Tâche 3 : DJU
**Files :** `src/core/dju.js` (créé), `src/core/store.js`, `src/core/lists.js`, `src/views/editor.js`, `public/editor/live.js`, `public/editor/index.html` ; test `tests/dju.test.js`
**Produces :** `djuMonths(days, base) -> { 'AAAA-MM': { v, manque } }`, `djuHost(store, st, fetch) -> { stations(dep), mois(station, base, de, a), site(nom), garder(nom, choix) }`, `store.saveStation(site, choix)` ; `R.dju = { dep, id, nom, base, mois }`.
- [ ] Tests : calcul, mois incomplet, fichiers récent + ancien, station incomplète écartée, colonne absente, droits admin, valeur manuelle gardée.
- [ ] Code, commit.

## Tâche 4 : contrôle
- [ ] Suite complète, compilation, rendu des 8 modèles sur données fictives, export, téléphone.
