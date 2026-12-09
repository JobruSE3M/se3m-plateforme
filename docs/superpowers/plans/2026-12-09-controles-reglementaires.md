# Contrôles réglementaires (CR) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Importer les rapports PDF de contrôles réglementaires (Bureau Veritas, Socotec, Qualiconsult) dans deux listes SharePoint communes, et suivre l'état de chaque rapport et de chaque observation.

**Architecture:** Tout se passe dans le navigateur (app statique GitHub Pages). `pdfjs-dist` extrait le texte en lignes « mise en page » ; un lecteur par organisme transforme ces lignes en `{ rapport, observations[] }` normalisés ; un module de rapprochement relie les observations récurrentes ; le store écrit ligne par ligne dans `GS_CR_Rapports` / `GS_CR_Observations` (création + mise à jour seulement). L'état du rapport et de l'échéance est **calculé** à l'affichage, jamais stocké.

**Tech Stack:** Vite 7, JS modules vanilla, vitest 3 + faux Graph (`src/core/fake-graph.js`), `pdfjs-dist` (nouvelle dépendance, build `legacy` pour Node dans les tests).

**Spec:** décisions de Joe dans le fil « Intégrer les contrôles réglementaires CR » (09/12/2026), résumées ci-dessous. Brief général : `design/PROMPT_DEV_PLATEFORME.md`, design : `design/REGLES_DESIGN.md`.

**Branche :** `cr-controles-reglementaires`, partie de `lot-2` (df0cc63).

## Décisions de Joe (spec)
- 100 % PDF, pas d'export BV link.
- Listes communes à tous les organismes (pas une liste par organisme) ; colonne `Organisme`.
- Deux listes : Rapports (un rapport = une ligne, même sans observation) et Observations (liées au rapport).
- Focus : observations à lever, puis échéances.
- Site = nom GMAO (= `GS_Clients.Title`), via une table de correspondance « nom dans le rapport → site ».
- Observations sans code (Socotec, Qualiconsult) : référence générée + rapprochement année N-1 (sûr = auto, doute = Joe valide).

## Global Constraints
- Aucune écriture SharePoint réelle sans le go de Joe ; liste blanche `WRITES.sites` (aujourd'hui `['Votre site']`) respectée par toutes les écritures CR.
- Jamais de suppression (aucun appel `deleteItem` dans ce lot).
- Réimporter le même PDF ne crée aucun doublon (clé `Title` = clé unique).
- Dates stockées en `YYYY-MM-DD`.
- Organismes : `BV`, `Socotec`, `Qualiconsult` (libellés affichés : Bureau Veritas, Socotec, Qualiconsult).
- Statut d'observation : `Ouvert` | `En cours` | `Levé`.
- Aucun nom de client réel dans les fixtures commitées (anonymiser).
- Design : `design/REGLES_DESIGN.md` (pas d'emoji, icônes SVG de `src/ui/icons.js`).

## Listes SharePoint (créées par Joe ou par l'app après son go, Task 9)

**GS_CR_Rapports** — `Title` = `<ORG>|<NumRapport>` ; `Client` ; `NomRapport` (nom du site tel qu'écrit) ; `Organisme` ; `TypeControle` ; `NumRapport` ; `DateVisite` ; `DateRapport` ; `AvisGeneral` (`Satisfaisant` | `Non satisfaisant`) ; `NbObs` (nombre) ; `PeriodiciteMois` (nombre) ; `ProchaineVisite` ; `PdfUrl` ; `ImportePar` ; `ImporteLe`.

**GS_CR_Observations** — `Title` = `RefObs` ; `RapportKey` ; `Client` ; `Organisme` ; `TypeControle` ; `Localisation` ; `PointVerifie` ; `Constat` ; `Preconisation` ; `DatePremierSignalement` ; `Recurrente` (`Oui`/`Non`) ; `RefOrigine` ; `Statut` ; `DateLevee` ; `DevisRef` ; `Commentaire`.

**GS_CR_Sites** — `Title` = nom normalisé lu dans le rapport ; `Client`.

## États calculés
| État rapport | Règle |
|---|---|
| Conforme | 0 observation |
| Soldé | toutes les obs `Levé` |
| En cours | au moins une obs `En cours` ou avec `DevisRef` |
| À traiter | sinon |

| Échéance | Règle (aujourd'hui = `today`) |
|---|---|
| En retard | `ProchaineVisite < today` et aucun rapport plus récent même site + type |
| À planifier | `ProchaineVisite - today <= 60 j` |
| À jour | sinon |

Périodicité par défaut (mois, à faire valider par Joe) : Gaz 12, Chauffage 12, Électricité (Q18 / élec) 12, SSI / moyens de secours 12, Levage 6, Ascenseur 1… (Ascenseur : pas de défaut, saisie manuelle). Socotec donne « Prochaine vérification » : elle prime.

## Review Focus
1. PDF scanné (pas de texte) → format `inconnu`, message « PDF sans texte (scan) », pas de plantage. Test : Task 5.
2. Même PDF déposé deux fois (dans le même lot ou un lot ultérieur) → zéro création la 2e fois. Test : Task 7.
3. Observation sur 2 pages (coupée par l'en-tête/pied de page répété) → texte recollé, en-têtes et pieds ignorés. Test : Tasks 3 et 4.
4. Site lu inconnu de `GS_Sites` → import bloqué tant que Joe n'a pas choisi le site ; site hors `WRITES.sites` → refus clair. Test : Task 7.
5. Rapport sans observation (nacelle, Q18, chauffage) → une ligne Rapport, `NbObs = 0`, état Conforme. Test : Tasks 3 à 5.

---

### Task 1: Extraction du texte PDF + fixtures anonymisées

**Files:**
- Create: `src/cr/pdf-text.js`, `scripts/pdf-to-lines.mjs`, `tests/fixtures/cr/*.txt`
- Modify: `package.json` (dépendance `pdfjs-dist`, épinglée)
- Test: `tests/cr-pdf-text.test.js`

**Interfaces:**
- Produces: `pdfToLines(data: ArrayBuffer|Uint8Array, { pdfjs }?) -> Promise<{ lines: string[], pages: number, hasText: boolean }>`. Les lignes reproduisent la mise en page : items regroupés par `y` (tolérance 2 pt), espaces insérés selon l'écart en `x` (1 espace ≈ 4,5 pt, minimum 1), une ligne vide entre pages et le marqueur `\f` en tête de chaque page.
- Produces: `loadFixture(name) -> string[]` dans `tests/helpers/cr.js`.

- [ ] Step 1 : `scripts/pdf-to-lines.mjs <in.pdf> <out.txt>` (pdfjs legacy, Node) génère les fixtures à partir des 5 PDF de Joe ; anonymiser à la main (noms de clients, adresses, personnes, n° d'affaire → valeurs fictives cohérentes). Fichiers : `bv-gaz.txt`, `bv-chauffage.txt`, `socotec-msi.txt`, `qc-q18.txt`, `qc-levage.txt`. Les PDF originaux ne sont **pas** commités.
- [ ] Step 2 : test `pdfToLines` sur un PDF minimal construit en test (2 colonnes de texte) → `lines` contient `"Gauche     Droite"` (≥ 2 espaces entre) et `hasText === true` ; PDF sans texte → `hasText === false`.
- [ ] Step 3 : implémenter, `npm test -- cr-pdf-text` PASS.
- [ ] Step 4 : commit `feat(cr): extraction texte PDF + fixtures anonymisées`.

### Task 2: Modèle CR (clés, états, périodicités, normalisation)

**Files:** Create `src/cr/model.js` ; Test `tests/cr-model.test.js`

**Interfaces:**
- Produces:
  - `ORGS = { BV: 'Bureau Veritas', Socotec: 'Socotec', Qualiconsult: 'Qualiconsult' }`
  - `normText(s) -> string` (minuscules, sans accents, ponctuation → espace, espaces compactés)
  - `rapportKey(org, numRapport) -> string` = `` `${org}|${numRapport}` ``
  - `obsRef(org, numRapport, n, codeObs?) -> string` : `codeObs` s'il existe (BV), sinon `` `${org}-${numRapport}-${String(n).padStart(2,'0')}` ``
  - `defaultPeriodicite(typeControle) -> number|null`
  - `prochaineVisite(rapport) -> 'YYYY-MM-DD'|null` (valeur lue sinon `DateVisite + PeriodiciteMois`)
  - `etatRapport(rapport, obs[]) -> 'Conforme'|'À traiter'|'En cours'|'Soldé'`
  - `etatEcheance(rapport, allRapports[], today: 'YYYY-MM-DD') -> 'À jour'|'À planifier'|'En retard'`
  - `parseDateFr(s) -> 'YYYY-MM-DD'|null` (accepte `20/05/2026`, `21/4/2026`, `03/09/26`)

- [ ] Step 1 : tests — `obsRef('Socotec','38840/26/9376',1) === 'Socotec-38840/26/9376-01'` ; `obsRef('BV','x',1,'JS/220526/165851/0') === 'JS/220526/165851/0'` ; `parseDateFr('03/09/26') === '2026-09-03'` ; `parseDateFr('21/4/2026') === '2026-04-21'` ; les 4 états rapport ; échéance : `ProchaineVisite` à J+61 → À jour, J+60 → À planifier, J-1 sans rapport plus récent → En retard, J-1 avec rapport plus récent même `Client`+`TypeControle` → À jour.
- [ ] Step 2 : FAIL ; Step 3 : implémenter ; Step 4 : PASS ; Step 5 : commit `feat(cr): modèle et états calculés`.

### Task 3: Lecteur Bureau Veritas

**Files:** Create `src/cr/parse-bv.js` ; Test `tests/cr-parse-bv.test.js`

**Interfaces:**
- Consumes: `parseDateFr`, `obsRef` (Task 2).
- Produces: `parseBV(lines: string[]) -> ParsedReport` où
  `ParsedReport = { org, nomRapport, typeControle, numRapport, dateVisite, dateRapport, avisGeneral, prochaineVisite: string|null, observations: Obs[], warnings: string[] }`
  `Obs = { n, refObs, codeObs|null, localisation, pointVerifie, constat, preconisation, datePremierSignalement|null, dejaSignale: boolean|null }`

Repères (fixtures) : `Nom du site :` ; titre = ligne après « bon fonctionnement des installations » (ex. `GAZ COMBUSTIBLES`) ; `Intervention du dd/mm/yyyy` ; `Référence du rapport :` ; `Rédigé le :` ; observations = section « Liste récapitulative des observations » jusqu'à la première « Fiche n° 1 » détaillée ; un bloc = `Point vérifié` + `Actions à entreprendre` (colonnes gauche/droite) jusqu'à `Code Obs. :` + `Date de 1er signalement:` (valeurs sur la ligne suivante) ; `Localisation :` de la fiche courante ; `Avis général` : « Non satisfaisant » si au moins une fiche l'est. `dejaSignale = datePremierSignalement < dateVisite`. Ignorer les lignes `Rapport – V`, `Copyright BUREAU VERITAS`, `page x/y`.

- [ ] Step 1 : tests sur `bv-gaz.txt` → 3 observations, codes `JS/220526/165851/0`, `MT/160622/120744/0`, `JS/230525/113158/0` (ou leurs équivalents anonymisés), 2e obs `datePremierSignalement === '2022-06-16'` et `dejaSignale === true`, 3e obs `localisation` contient `CUISINE`, `avisGeneral === 'Non satisfaisant'`, `typeControle === 'Gaz combustibles'`. Sur `bv-chauffage.txt` → `typeControle === 'Production chauffage'`, observations de la fiche 1 seulement, fiche 2 « Satisfaisant ».
- [ ] Step 2-4 : FAIL → implémenter → PASS ; Step 5 : commit `feat(cr): lecteur Bureau Veritas`.

### Task 4: Lecteur Socotec

**Files:** Create `src/cr/parse-socotec.js` ; Test `tests/cr-parse-socotec.test.js`

**Interfaces:** Produces `parseSocotec(lines) -> ParsedReport`.

Repères : `N° du rapport :` ; `Date du rapport :` ; `Mission réalisée le` ; `Prochaine vérification : mm/yy` → `prochaineVisite` = 1er du mois ; `typeControle` = ligne sous « RAPPORT DE VÉRIFICATION » (ex. `Sécurité Incendie en Exploitation`) ; nom du site = 1re ligne sous `Adresse d'intervention :`. Observations : dans chaque section `II VERIFICATION DES INSTALLATIONS` / `<Bâtiment> / <Installation>`, bloc « Localisation / Equipement … N° Observation » : ligne `<loc>  <élément>`, ligne `dd/mm/yyyy - Déjà signalé : oui|non.`, numéro seul à droite, texte `constat / préconisation` (coupé au premier ` / ` suivi d'une majuscule). `pointVerifie` = `<Installation> — <élément>`. Ignorer les en-têtes `Affaire n° :`, `Nature de la mission`, `Lieu de vérification`.

- [ ] Step 1 : tests sur `socotec-msi.txt` → 2 obs, n° 1 et 2, `refObs` `Socotec-<num>-01`, `localisation` contient `Niveau 0`, `constat` commence par `Extincteur(s) non accroché(s)`, `preconisation` commence par `Accrocher`, `dejaSignale === false`, `prochaineVisite === '2027-09-01'`, `avisGeneral === 'Non satisfaisant'`.
- [ ] Step 2-4 ; Step 5 : commit `feat(cr): lecteur Socotec`.

### Task 5: Lecteur Qualiconsult + aiguillage

**Files:** Create `src/cr/parse-qualiconsult.js`, `src/cr/parse.js` ; Test `tests/cr-parse.test.js`

**Interfaces:**
- Produces `parseQualiconsult(lines) -> ParsedReport` (deux modèles : Q18 si `Q 18` / `APSAD D18`, sinon GoProd).
- Produces `detectOrg(lines) -> 'BV'|'Socotec'|'Qualiconsult'|null` (`BUREAU VERITAS` | `SOCOTEC` | `QUALICONSULT`).
- Produces `parseReport(lines, { hasText }) -> ParsedReport | { format: 'inconnu', reason: string }`.

Q18 : site = `Nom (ou raison sociale)` de la section « Etablissement objet » ; date = `procédé le dd/mm/yyyy` ; n° = `Q18-<date>` si aucun n° ; type `Électricité (Q18)` ; observations = lignes de la section « Points de non-conformité… » jusqu'à « Commentaires », vide si `Sans objet` ; `dejaSignale` lu dans la grille si une croix est dans la colonne « déjà signalé ». GoProd : `Référence` (ligne sous l'en-tête `N° d'affaire  Référence  Année`), `Date d'émission`, type = 2 lignes sous « RAPPORT DE VERIFICATION PERIODIQUE » (ex. `Levage — Elevateur de personnel suspendu`), observations section 6 (`Absence d'observation` → 0), avis = section 7.

- [ ] Step 1 : tests — `qc-q18.txt` → 0 obs, `avisGeneral === 'Satisfaisant'`, `dateVisite === '2026-03-20'` ; `qc-levage.txt` → 0 obs, `typeControle` commence par `Levage` ; `detectOrg` sur chaque fixture ; `parseReport([], { hasText: false })` → `{ format: 'inconnu', reason: 'PDF sans texte (scan)' }` ; lignes sans organisme → `format: 'inconnu'`.
- [ ] Step 2-4 ; Step 5 : commit `feat(cr): lecteur Qualiconsult et aiguillage`.
- [ ] Note pour Joe : redemander 1-2 rapports Qualiconsult **avec** observations ; ajouter la fixture et un test quand ils arrivent.

### Task 6: Rapprochement des récurrences + correspondance des sites

**Files:** Create `src/cr/match.js` ; Test `tests/cr-match.test.js`

**Interfaces:**
- Produces `similarity(a, b) -> number` (Dice sur bigrammes de mots de `normText`, 0..1).
- Produces `matchObs(newObs: Obs, ctx: { client, typeControle, org }, previous: ObsRow[]) -> { kind: 'code'|'sur'|'doute'|'aucun', candidate?: ObsRow, score?: number }`. Règles : même `codeObs` → `code` ; candidats = même `Client` + `TypeControle`, statut ≠ `Levé` ; score = 0,6 × sim(constat) + 0,4 × sim(localisation) ; ≥ 0,8 → `sur` ; 0,6–0,8 → `doute` ; sinon `aucun`.
- Produces `resolveSite(nomRapport, sitesMap: Record<string,string>) -> string|null` (clé = `normText(nomRapport)`).

- [ ] Step 1 : tests — même code BV → `code` ; texte identique, localisation identique → `sur` ; texte reformulé (« Extincteurs non accrochés » vs « Extincteur(s) non accroché(s) ») → `sur` ou `doute`, jamais `aucun` ; autre type de contrôle → `aucun` ; obs précédente `Levé` ignorée ; `resolveSite('SCI  Paix - LLG9', { 'sci paix llg9': 'Votre site' }) === 'Votre site'`.
- [ ] Step 2-4 ; Step 5 : commit `feat(cr): rapprochement des observations et des sites`.

### Task 7: Listes, conversions et écritures (store)

**Files:**
- Modify: `src/config.js` (`LISTS.crRapports`, `LISTS.crObs`, `LISTS.crSites`, `lot: 'CR'`), `src/core/store.js`
- Create: `src/cr/lists.js`
- Test: `tests/cr-store.test.js`

**Interfaces:**
- Produces (`src/cr/lists.js`) : `rapportToSP(r) / rapportFromSP(id, f)`, `obsToSP(o) / obsFromSP(id, f)`, `sitesFromSP(items) -> Record<string,string>`.
- Produces (store) :
  - `loadCR() -> Promise<{ rapports, observations, sites }>`
  - `importReport(parsed, { client, pdfUrl, links: Record<n, { refOrigine, datePremierSignalement }> }) -> Promise<{ created: { rapport: boolean, obs: number }, skipped: string[] }>` : refuse via `guard(client)` ; si `rapportKey` existe déjà → rien créé, `skipped` le dit ; sinon 1 création Rapport puis 1 création par observation (`Statut: 'Ouvert'`, `Recurrente` = lien trouvé ou `dejaSignale`).
  - `saveSiteMapping(nomRapport, client)` : création dans `GS_CR_Sites` si absente.
  - `updateObs(obsId, client, { statut, dateLevee, devisRef, commentaire })` : `updateItem` sur cette seule ligne ; `Levé` sans date → date du jour.
  - Aucune fonction de suppression.

- [ ] Step 1 : tests sur faux Graph (modèle `tests/lot2.test.js`) — import de la fixture Socotec convertie → 1 POST rapport + 2 POST obs ; 2e import identique → 0 écriture ; client hors `WRITES.sites` → `WriteError` et 0 écriture ; rapport 0 obs → 1 POST, `NbObs: 0` ; `updateObs` → 1 PATCH ; aucune requête `DELETE` dans tout le fichier de test.
- [ ] Step 2-4 ; Step 5 : commit `feat(cr): listes CR et écritures ligne par ligne`.

### Task 8: Écran « Import CR »

**Files:** Create `src/views/cr-import.js` ; Modify `src/core/roles.js` (app `cr`, vues `import`, `suivi` ; droits : admin = tout, user = rien, rs = `cr:suivi` en lecture), `src/main.js`, `src/core/demo-data.js` (listes CR de démo) ; Test `tests/cr-roles.test.js`

Comportement : zone de dépôt multi-PDF → pour chaque fichier, carte « organisme / type / n° / date / nb obs / site » ; site résolu par `resolveSite`, sinon liste déroulante des sites (`st.sites`) obligatoire, mémorisée par `saveSiteMapping` à l'enregistrement ; format inconnu → carte rouge avec la raison, non importable ; observations en tableau, rapprochements `doute` avec boutons « Même réserve » / « Nouvelle » ; bouton « Enregistrer dans SharePoint » désactivé tant qu'un site ou un doute n'est pas tranché ; résultat affiché (créés / ignorés). Pas de champ PdfUrl automatique dans ce lot : champ texte facultatif « Lien du PDF » (voir Question 2).

- [ ] Step 1 : tests rôles — `can('user','cr:import') === false`, `can('rs','cr:suivi') === true`, `readOnly('rs','cr:suivi') === true`.
- [ ] Step 2 : implémenter l'écran ; vérification manuelle `npm run dev` → `?demo=1`, déposer les 5 PDF : 5 cartes, 3 avec obs/2 sans, aucun format inconnu.
- [ ] Step 3 : commit `feat(cr): écran d'import des rapports`.

### Task 9: Écran « Suivi CR » + création des listes

**Files:** Create `src/views/cr-suivi.js`, `scripts/cr-lists.md` (colonnes à créer, types) ; Modify `src/main.js`

Comportement : filtres Site / Organisme / Type / État ; tableau Rapports (état rapport, état échéance en pastille couleur, nb obs ouvertes, prochaine visite) ; clic → observations du rapport, statut modifiable (`updateObs`), lien devis (texte `DevisRef`, lien GS_Devis au lot 3). Tri par défaut : En retard, puis À traiter, puis À planifier.

- [ ] Step 1 : vérification manuelle en démo (états visibles, changement de statut met à jour l'état du rapport sans recharger).
- [ ] Step 2 : **Joe** crée les 3 listes selon `scripts/cr-lists.md` (ou donne son go pour que l'app les crée via Graph).
- [ ] Step 3 : test réel sur « Votre site » uniquement, après go de Joe : import d'1 PDF, vérification dans SharePoint, 2e import = 0 création.
- [ ] Step 4 : commit `feat(cr): écran de suivi`, push de la branche ; merge sur `lot-2`/`main` seulement après go de Joe.

## Questions ouvertes (à trancher par Joe, n'empêchent pas Tasks 1-7)
1. Périodicités par défaut (tableau ci-dessus) à valider.
2. Stockage des PDF : lien collé à la main (prévu) ou dépôt automatique dans une bibliothèque SharePoint « Controles reglementaires/<Site>/ » (ajoute `graph.uploadFile`, une tâche de plus).
3. Qui importe : admin seulement (prévu) ou aussi les techniciens ?
