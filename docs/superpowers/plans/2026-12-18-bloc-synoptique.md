# Bloc « Synoptique » Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un bloc « Synoptique » natif dans l'éditeur de rapport, dessiné à partir des compteurs du site.

**Architecture:** La plateforme calcule et dessine le SVG (`src/core/syno-block.js`, qui réutilise `synoptic.js` et `meters.js`) et l'expose à l'iframe par `SE3M_HOST.synoptic`. L'éditeur affiche la chaîne SVG ; l'export fige les SVG déjà calculés.

**Tech Stack:** JavaScript (ES modules, scripts classiques dans `public/editor`), SVG, Vitest.

**Spec:** docs/superpowers/specs/2026-12-18-bloc-synoptique-design.md

## Global Constraints
- Lecture seule : aucune écriture SharePoint dans les listes compteurs.
- Aucun second calcul : bilan par `balance`, arbre par `buildTree`, valeurs par `chartConso`, couleurs par `ENERGY_COLOR`.
- Bilan : vert ± 5 %, orange non sous-compté, rouge dépassement. Compteurs non rattachés absents.
- Valeurs du dernier mois de la période du rapport (`periodOf(endOf(per))`).
- **index.html :** `scripts/build-editor.py` a pris du retard sur `public/editor/index.html` (les 4 derniers commits l'ont modifié à la main ; une reconstruction les effacerait). On modifie donc `index.html` directement, sans reconstruire. Contraire à la règle du handoff : accord de Joe requis.
- Aucune poussée sur main sans carte de décision.

## Review Focus
- Noms de compteurs contenant `<`, `&`, `"` : affichés tels quels, jamais interprétés (tâche 1).
- Mois sans relevé : « — », pas de 0 ni de `NaN` (tâche 1).
- Site sans aucun lien parent/enfant : message « Aucun lien entre compteurs : réglez-les dans Gestion de site › Synoptique » (tâche 1).
- Compteur choisi puis supprimé ou détaché : même message, pas d'erreur (tâche 1).
- Lecture des compteurs en échec ou plateforme absente : le bloc affiche « Compteurs indisponibles », le reste du rapport s'affiche (tâche 2).

---

### Task 1 : calcul et dessin

**Files:** Create `src/core/syno-block.js`, `tests/syno-block.test.js` ; Modify `src/core/synoptic.js`, `src/views/synoptic.js:64`.

**Interfaces:**
- Produces: `withLinks(meters, links, hasOwn: (id)=>boolean): Meter[]` (dans `synoptic.js`, reprend la ligne 64 de la vue).
- Produces: `synoOptions(data, site): { energies: string[], bats: string[], roots: {id, name, energy}[] }`
- Produces: `synoSvg(data, { site, energy, bat, root, period }): string` ; `data = { meters, readings, generalConsumptions }` ; `energy` vide = première énergie ayant des liens ; `root` vide = arbre complet, sinon ce compteur et ses sous-compteurs directs.

- [ ] **Step 1: tests** avec un jeu de données : G (1000) → A (320), B (660) ; B → C (400), D (180) ; Z isolé ; relevés d'index sur 2026-10 et 2026-11, site `S`.

```js
const o = { site: 'S', energy: 'EAU FROIDE', bat: 'all', root: '', period: '2026-11-01' };
const svg = synoSvg(data, o);
expect(svg.startsWith('<svg')).toBe(true);
expect(svg).toContain('98 %');              // (320+660)/1000
expect(svg).toContain('Non sous-compté');    // B : 80
expect(svg).not.toContain('>Z<');
expect(synoSvg(data, { ...o, root: 'g' })).not.toContain('>C<');
expect(synoSvg(data, { ...o, period: '2027-05-01' })).toContain('—');
expect(synoSvg(data, { ...o, period: '2027-05-01' })).not.toContain('NaN');
expect(synoSvg(data, { ...o, root: 'absent' })).toContain('Aucun lien entre compteurs');
expect(synoSvg({ ...data, meters: data.meters.map((m) => ({ ...m, linkedMeters: [] })) }, o)).toContain('Aucun lien entre compteurs');
// un compteur nommé 'A<&"' : le SVG contient 'A&lt;&amp;&quot;'
expect(synoOptions(data, 'S').energies).toEqual(['EAU FROIDE']);
```

- [ ] **Step 2:** `npx vitest run tests/syno-block.test.js` → FAIL (module absent).
- [ ] **Step 3:** implémenter. Même disposition que `views/synoptic.js:83-93` (colonnes par profondeur, lignes par feuille), `viewBox` + `preserveAspectRatio="xMidYMid meet"` pour réduire un grand arbre, couleurs en dur (le fichier exporté n'a pas les variables CSS de la plateforme). Remplacer la ligne 64 de la vue par `withLinks`.
- [ ] **Step 4:** même commande → PASS.
- [ ] **Step 5:** commit « Synoptique : dessin SVG réutilisable ».

### Task 2 : le bloc dans l'éditeur

**Files:** Modify `src/views/editor.js:16`, `public/editor/live.js`, `public/editor/index.html` ; Test `tests/syno-block.test.js`.

**Interfaces:**
- Consumes: `synoSvg`, `synoOptions`, `store.load('meters'|'readings'|'generalConsumptions')`.
- Produces: `synoHost(store): { load(): Promise<void>, options(site), svg(opts) }` dans `syno-block.js`, posé en `window.SE3M_HOST.synoptic` par `editor.js`.
- Produces: `LIVE.syno(b, per): string`, `LIVE.synoOptions()`, `LIVE.snapshot(R)` (ajoute `SYNO: { [JSON.stringify(opts)]: svg }` pour chaque bloc synoptique et chaque période de `PER`).
- Bloc enregistré : `{ type: 'syno', title: 'Synoptique', energy: '', bat: 'all', root: '', w: 900, h: 420 }`.

- [ ] **Step 1: tests** (charger `live.js` comme `tests/editor-calc.test.js`) : `syno` sans `HOST.synoptic` contient « Compteurs indisponibles » ; avec un hôte factice, `opts.period` vaut le dernier mois de la période ; `snapshot(R).SYNO` contient une entrée par période distincte.
- [ ] **Step 2:** lancer → FAIL.
- [ ] **Step 3:** `synoHost`, `editor.js`, `live.js` (chargement dans `load()` sans bloquer le rapport en cas d'échec).
- [ ] **Step 4:** `index.html` : tuile `tile('syno','Synoptique',TI.syno)` dans « Blocs rapport » ; entrée dans `newBlock` ; branche `b.type==='syno'` dans `blockHTML` (titre + SVG, classe `card`) ; trois listes Énergie / Bâtiment / Affichage dans le panneau du bloc (près de la ligne 426) ; `LIVE.snapshot(R)` dans `exportHTML`.
- [ ] **Step 5:** `npm test` puis `npm run build` → tout passe.
- [ ] **Step 6:** essai à l'écran avec une page de test (hôte factice, données inventées, hors dépôt) : insérer, changer les trois réglages, changer la période, exporter.
- [ ] **Step 7:** commit « Éditeur : bloc Synoptique ».

Reste à Joe : essai sur un vrai site (lecture), puis carte de décision avant push.
