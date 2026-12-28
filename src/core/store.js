/* État de l'app et chargement des listes (lecture seule au lot 1). */
import { LISTS, WRITES } from '../config.js';
import { userFromSP, accessFromSP, modulesFromSP, stockFromSP, stockToSP, taskFromSP, logLine, clientsFromSP, entryFromSP, entryToSP, optionalEntryFields, planningFromSP, applyPlanningChanges, devisFromSP } from './lists.js';
import { roleOf, sitesFor, parseModules, canWriteKind, canAssignTasks } from './roles.js';
import { GMAO_TYPES, TIME_FIELD, TIME_MARK, diffRows, resolveColumns } from './gmao.js';
import { meterFromSP, meterToSP, readingFromSP, readingToSP, readingId, gcFromSP, gcId, normPeriod } from './meters.js';
import { stationFromText, stationToText } from './dju.js';

export class WriteError extends Error {}

/* Grosses listes GMAO : seules les colonnes affichées, cherchées ou comptées sont lues (le reste sert à l'envoi GMAO, qui relit tout).
   Une colonne ajoutée à l'écran Historique ou à l'accueil RA doit être ajoutée ici. */
const READ_COLS = {
  gmaoCorr: ['Title', 'EnsembleImmobilier', 'Etat', 'Priorite', 'CreeLe', 'CategorieMotif', 'Motif', 'Localisation', 'Description', TIME_FIELD.di, TIME_MARK],
  gmaoPrev: ['Title', 'EnsembleImmobilier', 'Semaine', 'NomGamme', 'LibelleEquipement', 'CodeEquipement', 'Localisation', 'Etat', 'DateRealisation', 'Mainteneurs', TIME_FIELD.oep, TIME_MARK],
};
const FULL_REREAD = 30 * 60000; // au plus tard toutes les 30 min, même si SharePoint annonce la liste inchangée

/* Champs de `after` différents de `before` */
export const changedFields = (before, after) => Object.fromEntries(Object.entries(after).filter(([k, v]) => v !== before[k]));

export function createStore(graph, email, writes = WRITES) {
  const st = {
    email: String(email || '').toLowerCase(),
    realRole: 'user',
    previewRs: false, // admin en aperçu d'un autre rôle (previewRole : rs | ra | user)
    previewRole: 'rs',
    users: [], access: {}, modules: {}, clients: [], sites: [], entries: [], planning: {}, planningSst: {},
    status: {}, // clé de liste -> { state: 'load' | 'ok' | 'err', n, ms, error }
  };
  const cache = new Map();
  const siteCache = new Map(); // lignes d'un seul site, en attendant la liste entière : 'liste|site' -> promesse
  const edits = {}; // temps saisis dans l'app : 'liste' -> Map(spId -> { at, f }), pour qu'une lecture partie avant ne les efface pas
  const keepEdits = (key, rows, since) => { const m = edits[key]; if (m) rows.forEach((r) => { const e = m.get(r.spId); if (e && e.at >= since) Object.assign(r, e.f); }); return rows; };
  const readAt = {}, seen = {}; // dernière lecture, et date de modification SharePoint connue à ce moment

  const parsers = {
    users: (it) => it.map((i) => userFromSP(i.id, i.fields)),
    access: (it) => { st.modules = modulesFromSP(it, parseModules); return accessFromSP(it); },
    clients: (it) => { st.stations = Object.fromEntries(it.map((i) => [String(i.fields.Title || '').trim(), { spId: i.id, choix: stationFromText(i.fields.StationMeteo) }])); return clientsFromSP(it); },
    entries: (it) => it.map((i) => entryFromSP(i.id, i.fields))
      .sort((a, b) => (b.dateDebut || '').localeCompare(a.dateDebut || '')),
    planning: (it) => planningFromSP(it, () => ({ employees: [], cells: {} })),
    planningSst: (it) => planningFromSP(it, () => ({ ssts: [], cells: {} })),
    meters: (it) => it.map((i) => meterFromSP(i.id, i.fields)),
    readings: (it) => it.map((i) => readingFromSP(i.id, i.fields)).filter((r) => r.meterId && r.period),
    generalConsumptions: (it) => it.map((i) => gcFromSP(i.id, i.fields)),
    gmaoCorr: (it) => it.map((i) => ({ spId: i.id, ...i.fields })),
    gmaoPrev: (it) => it.map((i) => ({ spId: i.id, ...i.fields })),
    tasks: (it) => it.map((i) => taskFromSP(i.id, i.fields)).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.title.localeCompare(b.title, 'fr')),
    stock: (it) => it.map((i) => stockFromSP(i.id, i.fields)).sort((a, b) => a.article.localeCompare(b.article, 'fr')),
    devis: (it) => it.map((i) => devisFromSP(i.id, i.fields)).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  };

  /* Colonnes d'une liste créée depuis Excel : noms internes field_1, field_2… -> noms affichés, et colonnes à lire */
  async function shapeOf(key) {
    const map = {}, cols = await graph.columns(LISTS[key].name);
    cols.forEach((c) => { if (c.displayName && c.name !== c.displayName && /^field_\d+$/.test(c.name)) map[c.name] = c.displayName; });
    const want = READ_COLS[key], select = want ? cols.map((c) => c.name).filter((n) => want.includes(map[n] || n)) : [];
    const siteCol = select.find((n) => (map[n] || n) === 'EnsembleImmobilier'); // introuvable : lecture complète
    if (siteCol && !select.includes('Title')) select.unshift('Title');
    return { select, siteCol, rename: (items) => items.map((i) => ({ ...i, fields: Object.fromEntries(Object.entries(i.fields || {}).map(([k, v]) => [map[k] || k, v])) })) };
  }
  /* Lignes d'un seul site, sans attendre tous les autres. Tableau vide si le site n'y est pas sous ce nom exact
     ou si SharePoint refuse le filtre : l'écran attend alors la liste entière (load). */
  function loadSite(key, site) {
    const id = key + '|' + site;
    if (!siteCache.has(id)) {
      const t0 = Date.now();
      siteCache.set(id, shapeOf(key).then(async ({ select, siteCol, rename }) => (siteCol ? keepEdits(key, parsers[key](rename(await graph.items(LISTS[key].name, { select, filter: { col: siteCol, value: site } }))), t0) : []))
        .catch(() => { siteCache.delete(id); return []; }));
    }
    return siteCache.get(id);
  }

  function load(key, { force = false } = {}) {
    if (!force && cache.has(key)) return cache.get(key);
    const t0 = Date.now();
    st.status[key] = { state: 'load' };
    /* listes créées depuis Excel : noms internes field_1, field_2… -> on relit les champs sous leur nom affiché */
    const name = LISTS[key].name;
    const read = async () => {
      if (!['gmaoCorr', 'gmaoPrev', 'devis'].includes(key)) return graph.items(name);
      const early = key === 'devis' ? graph.items(name) : null; // devis : colonnes et lignes en même temps
      if (early) early.catch(() => {});
      const { select, siteCol, rename } = await shapeOf(key);
      const items = await (early || (siteCol ? graph.items(name, { select, ahead: true }).catch((e) => { if (e.status !== 400) throw e; return graph.items(name); }) : graph.items(name)));
      return rename(items);
    };
    const p = read().then((items) => {
      st[key] = parsers[key](items);
      if (READ_COLS[key]) { keepEdits(key, st[key], t0); [...siteCache.keys()].filter((k) => k.startsWith(key + '|')).forEach((k) => siteCache.delete(k)); }
      st.status[key] = { state: 'ok', n: items.length, ms: Date.now() - t0 };
      readAt[key] = Date.now();
      return st[key];
    }, (e) => {
      st.status[key] = { state: 'err', error: e.message };
      cache.delete(key);
      throw e;
    });
    cache.set(key, p);
    return p;
  }

  /* Socle : utilisateurs, accès, sites -> rôle + sites visibles */
  /* Préchargement en arrière-plan (demande Joe 11/12) : les grosses listes se chargent une fois, l'une après l'autre,
     pour que le passage d'un type de données à l'autre soit instantané. Erreurs ignorées (l'écran les montrera). */
  async function prefetch(keys) {
    const todo = [...keys];
    const lane = async () => { while (todo.length) { const k = todo.shift(); if (!cache.has(k)) { try { await load(k); } catch (e) { /* relu à l'ouverture de l'écran */ } } } };
    await Promise.all([lane(), lane()]); // deux à la fois
  }
  /* Rafraîchissement automatique (demande Joe 11/12) : relit en fond toutes les listes déjà chargées, l'une après l'autre,
     pour voir sans F5 ce qui a changé (dans l'app ou directement dans SharePoint). Rend true si quelque chose a changé. */
  let refreshing = false;
  async function refresh() {
    if (refreshing) return false;
    refreshing = true;
    let changed = false;
    try {
      const dates = {};
      if (Object.keys(READ_COLS).some((k) => cache.has(k))) { try { (await graph.listsOverview()).forEach((l) => { dates[l.displayName] = l.lastModifiedDateTime; }); } catch (e) { /* tout sera relu */ } }
      for (const k of [...cache.keys()]) {
        const d = dates[LISTS[k].name];
        if (READ_COLS[k] && d && seen[k] === d && Date.now() - readAt[k] < FULL_REREAD) continue; // liste inchangée
        const before = JSON.stringify(st[k]);
        try { await load(k, { force: true }); seen[k] = d; } catch (e) { continue; }
        if (JSON.stringify(st[k]) !== before) changed = true;
      }
      if (changed) {
        st.realRole = roleOf(st.email, st.users);
        st.sites = sitesFor(st.email, st.realRole, st.clients, st.access);
      }
    } finally { refreshing = false; }
    return changed;
  }
  async function boot() {
    // tout part en même temps : socle + colonnes facultatives de GS_Entries (avis de passage)
    st.entryCols = {};
    const cols = graph.columns(LISTS.entries.name).then((cs) => cs.forEach((c) => {
      if (c.name === 'AvisRecu') st.entryCols.AvisRecu = true;
      if (c.name === 'LienAvis') st.entryCols.LienAvis = c.hyperlinkOrPicture ? 'hyperlink' : 'text';
      if (c.name === 'NaturePassage') st.entryCols.NaturePassage = true;
    }), () => { /* liste illisible : champs facultatifs masqués */ });
    await Promise.all([load('users'), load('access'), load('clients'), cols]);
    st.realRole = roleOf(st.email, st.users);
    st.sites = sitesFor(st.email, st.realRole, st.clients, st.access);
    st.known = st.users.some((u) => u.email === st.email);
    return st;
  }

  const role = () => (st.realRole === 'admin' && st.previewRs ? st.previewRole || 'rs' : st.realRole);
  /* droits propres au compte (GS_Access.ModulesJSON) ; aperçu RS de l'admin = droits RS par défaut */
  const rights = () => (st.previewRs ? null : st.modules[st.email] || null);

  /* ---------- écritures (ligne par ligne) ---------- */
  /* kind = 'entry' | 'planning' : le RS peut modifier les plannings (demande Joe 09/12), pas le reste */
  function canWrite(site, kind = 'entry') {
    if (!writes.enabled) return { ok: false, why: "L'enregistrement dans SharePoint n'est pas encore ouvert." };
    if (writes.sites && writes.sites.length && !writes.sites.includes(site)) return { ok: false, why: `L'enregistrement n'est ouvert que pour : ${writes.sites.join(', ')}.` };
    if (!canWriteKind(role(), kind, rights())) return { ok: false, why: 'Tes droits : lecture seule sur cet écran.' };
    return { ok: true };
  }
  function guard(site, kind) {
    const c = canWrite(site, kind);
    if (!c.ok) throw new WriteError(c.why);
  }

  /* Relit la ligne, calcule les champs à écrire (null = rien à écrire), puis écrit seulement si personne ne l'a
     changée entre la lecture et l'écriture ; sinon recommence sur la nouvelle version. Renvoie la ligne à jour. */
  async function rewrite(listName, spId, build) {
    for (let i = 0; i < 4; i++) {
      const cur = await graph.getItem(listName, spId);
      const fields = build(cur.fields);
      if (!fields) return cur.fields;
      try { await graph.updateItem(listName, spId, fields, cur.etag); return { ...cur.fields, ...fields }; }
      catch (e) { if (e.status !== 412) throw e; }
    }
    throw new WriteError('Cette ligne est modifiée en même temps par quelqu\'un d\'autre : rien n\'a été enregistré. Réessaie dans un instant.');
  }

  /* ---------- stock (GS_Stock) : tout rôle ayant l'écran Stock en écriture ---------- */
  const stamp = () => ({ MajPar: st.email, MajLe: new Date().toISOString() });
  /* before = article tel qu'affiché à l'ouverture de la fiche : seuls les champs modifiés partent, et la quantité
     n'est écrite que si personne ne l'a changée entre-temps */
  async function saveStock(s, before = null) {
    if (!String(s.article || '').trim()) throw new WriteError("Saisis le nom de l'article.");
    guard(s.site, 'stock');
    let spId = s.spId, saved;
    if (before && spId) {
      const mine = changedFields(stockToSP(before), stockToSP(s));
      saved = await rewrite(LISTS.stock.name, spId, (cur) => {
        const now = stockFromSP(spId, cur).qty;
        if ('Quantite' in mine && now !== before.qty) throw new WriteError(`La quantité a changé entre-temps (${now} dans SharePoint). Ferme la fiche et rouvre-la avant de la corriger.`);
        return Object.keys(mine).length ? { ...mine, ...stamp() } : null; // rien de modifié : aucune écriture
      });
    } else {
      saved = { ...stockToSP(s), ...stamp() };
      if (spId) await graph.updateItem(LISTS.stock.name, spId, saved);
      else spId = (await graph.createItem(LISTS.stock.name, saved)).id;
    }
    const row = stockFromSP(spId, saved);
    st.stock = [...(st.stock || []).filter((x) => x.spId !== spId), row].sort((a, b) => a.article.localeCompare(b.article, 'fr'));
    return row;
  }
  /* Entrée / sortie : relit la quantité dans SharePoint juste avant (deux personnes en même temps) */
  async function adjustStock(s, delta) {
    guard(s.site, 'stock');
    const row = stockFromSP(s.spId, await rewrite(LISTS.stock.name, s.spId, (cur) => {
      const had = Number(cur.Quantite) || 0, q = Math.max(0, had + delta);
      return q === had ? null : { Quantite: q, ...stamp() };
    }));
    st.stock = (st.stock || []).map((x) => (x.spId === s.spId ? row : x));
    return row;
  }
  async function deleteStock(s, { confirmed = false } = {}) {
    guard(s.site, 'stock');
    await graph.deleteItem(LISTS.stock.name, s.spId, { confirmed });
    st.stock = (st.stock || []).filter((x) => x.spId !== s.spId);
  }

  /* ---------- tâches (GS_Taches) ---------- */
  const putTask = (row) => { st.tasks = [...(st.tasks || []).filter((x) => x.spId !== row.spId), row]; return row; };
  /* relit la ligne avant d'écrire (suivi = journal ajouté, jamais écrasé).
     check = champs demandés par l'utilisateur : s'ils sont déjà ceux de SharePoint, aucune écriture */
  async function patchTask(t, fields, note, check = null) {
    return putTask(taskFromSP(t.spId, await rewrite(LISTS.tasks.name, t.spId, (cur) => {
      const row = (f) => JSON.stringify(taskFromSP(t.spId, { ...cur, ...f }));
      if (check && row(check) === row({})) return null;
      const f = { ...fields, MajLe: new Date().toISOString() };
      if (note) f.Suivi = [cur.Suivi || '', logLine(st.email, note)].filter(Boolean).join('\n');
      return f;
    })));
  }
  /* RA / admin : création et modification (titre, site, RS, échéance, priorité, détail) */
  async function saveTask(t) {
    if (!canAssignTasks(role())) throw new WriteError('Seul un responsable d\'affaires ou un admin crée et modifie les suivis.');
    if (!String(t.title || '').trim()) throw new WriteError('Saisis l\'intitulé du suivi.');
    if (!t.to) throw new WriteError('Choisis le responsable de site.');
    guard(t.site, 'task');
    const f = { Title: t.title.trim(), Client: t.site, AssigneA: t.to, Echeance: t.due || '', Priorite: t.prio || 'Normale', Detail: t.detail || '' };
    if (t.spId) return patchTask(t, f, 'suivi modifié', f);
    const all = { ...f, CreePar: st.email, StatutRS: 'À faire', StatutRA: 'Vu', Suivi: logLine(st.email, 'suivi créé'), MajLe: new Date().toISOString() };
    const r = await graph.createItem(LISTS.tasks.name, all);
    return putTask(taskFromSP(r.id, all));
  }
  /* RS assigné : son statut ou un commentaire -> le RA voit « À voir » */
  async function rsUpdate(t, { status, note } = {}) {
    if (t.to !== st.email && role() !== 'admin') throw new WriteError('Ce suivi ne t\'est pas assigné.');
    guard(t.site, 'task');
    const f = { StatutRA: 'À voir' };
    if (status) f.StatutRS = status;
    return patchTask(t, f, [status && `statut RS → ${status}`, note].filter(Boolean).join(' · '), note ? null : { StatutRS: status });
  }
  /* RA : son statut (À reprendre renvoie la tâche au RS) ou un commentaire */
  async function raUpdate(t, { status, note } = {}) {
    if (!canAssignTasks(role())) throw new WriteError('Réservé au responsable d\'affaires.');
    guard(t.site, 'task');
    const f = {};
    if (status) f.StatutRA = status;
    if (status === 'À reprendre') f.StatutRS = 'À faire';
    return patchTask(t, f, [status && status !== 'Vu' && `statut RA → ${status}`, note].filter(Boolean).join(' · '), note ? null : f);
  }
  async function deleteTask(t, { confirmed = false } = {}) {
    if (!canAssignTasks(role())) throw new WriteError('Réservé au responsable d\'affaires.');
    guard(t.site, 'task');
    await graph.deleteItem(LISTS.tasks.name, t.spId, { confirmed });
    st.tasks = (st.tasks || []).filter((x) => x.spId !== t.spId);
  }

  /* Preuve de passage : rangée dans Documents › Preuves passage SST › <site> › <année> */
  const PROOF_TYPES = /\.(msg|eml|pdf|png|jpe?g|heic)$/i;
  const PROOF_MAX = 25 * 1024 * 1024;
  function checkProof(file) {
    if (!file) return null;
    if (!PROOF_TYPES.test(file.name || '')) return 'Formats acceptés : mail (.msg, .eml), PDF ou photo.';
    if (file.size > PROOF_MAX) return 'Fichier trop lourd (25 Mo maximum).';
    return null;
  }
  async function uploadProof(e, file) {
    const bad = checkProof(file);
    if (bad) throw new WriteError(bad);
    const clean = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60);
    const name = `${e.dateDebut}_${clean(e.societe) || 'SST'}_${clean(file.name)}`;
    const path = `Preuves passage SST/${clean(e.client)}/${e.dateDebut.slice(0, 4)}/${name}`;
    return graph.uploadFile(path, file, file.type || 'application/octet-stream');
  }

  /* Nouvel événement : une création, rien d'autre (+ dépôt de la preuve s'il y en a une) */
  async function createEntry(e, proofFile = null) {
    guard(e.client);
    if (proofFile) {
      if (st.entryCols.LienAvis !== 'text') throw new WriteError("La colonne LienAvis (texte) manque dans GS_Entries : impossible d'y ranger le lien de la preuve.");
      const up = await uploadProof(e, proofFile);
      e = { ...e, lienAvis: up.webUrl, avisRecu: 'Oui' };
    }
    const entry = { ...e, id: e.id || 'entry_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), user: st.email };
    const fields = { ...entryToSP(entry), ...optionalEntryFields(entry, st.entryCols) };
    const r = await graph.createItem(LISTS.entries.name, fields);
    const saved = entryFromSP(r.id, r.fields && r.fields.Title ? r.fields : fields);
    if (cache.has('entries')) st.entries = [saved, ...st.entries].sort((a, b) => (b.dateDebut || '').localeCompare(a.dateDebut || ''));
    return saved;
  }

  /* Correction d'un événement existant : seulement les champs donnés (ex. reclasser en Sous-traitant) */
  async function updateEntry(e, patch) {
    guard(e.client);
    if (!e.spId) throw new WriteError('Événement sans identifiant SharePoint.');
    const map = { type: 'EntryType', societe: 'Societe', lot: 'Lot', localisation: 'Localisation' };
    const fields = {};
    Object.entries(patch).forEach(([k, v]) => { if (map[k]) fields[map[k]] = v; });
    await graph.updateItem(LISTS.entries.name, e.spId, fields);
    Object.assign(e, patch);
    return e;
  }

  /* Modification complète d'un événement (tiroir de l'Historique) : une seule ligne, tous ses champs */
  async function saveEntry(e, before = null) {
    guard(e.client);
    if (!e.spId) throw new WriteError('Événement sans identifiant SharePoint.');
    const toSP = (x) => ({ ...entryToSP(x), ...optionalEntryFields(x, st.entryCols) });
    // before = événement tel qu'affiché à l'ouverture : seuls les champs modifiés partent (ceux d'un collègue sont gardés)
    const fields = before ? changedFields(toSP(before), toSP(e)) : toSP(e);
    if (!Object.keys(fields).length) return e;
    await graph.updateItem(LISTS.entries.name, e.spId, fields);
    const i = st.entries.findIndex((x) => x.spId === e.spId);
    if (i !== -1) st.entries[i] = { ...st.entries[i], ...(before ? changedFields(before, e) : e) };
    return e;
  }

  /* Devis : « Type devis » ligne par ligne (une requête par devis modifié), jamais toute la liste */
  async function saveDevisTypes(changes) {
    const done = [];
    for (const { devis, type } of changes) {
      guard(devis.site);
      await graph.updateItem(LISTS.devis.name, devis.spId, { Typedevis: type || null });
      devis.type = type || '';
      done.push(devis);
    }
    return done;
  }

  /* ---------- Envoi GMAO : comparaison puis écriture ligne par ligne (jamais de suppression) ---------- */
  function canWriteGmao() {
    if (!writes.enabled || !writes.gmao) return { ok: false, why: "L'envoi GMAO vers SharePoint n'est pas encore ouvert (go de Joe attendu)." };
    if (st.realRole !== 'admin' || st.previewRs) return { ok: false, why: 'Envoi réservé aux administrateurs.' };
    return { ok: true };
  }
  /* Temps d'une DI ou d'un préventif saisi à la main (admin) : la ligne est marquée pour que l'envoi GMAO ne l'écrase plus */
  async function saveGmaoTime(kind, row, hours, site) {
    const c = canWriteGmao();
    if (!c.ok) throw new WriteError(c.why);
    guard(site);
    const name = LISTS[GMAO_TYPES[kind].list].name, field = TIME_FIELD[kind];
    const { internal } = resolveColumns(kind, await graph.columns(name));
    if (!internal[field]) throw new WriteError(`Colonne « ${field} » absente de ${name}.`);
    if (!internal[TIME_MARK]) throw new WriteError(`Ajoute la colonne « ${TIME_MARK} » (texte) à la liste ${name} avant de saisir.`);
    const mark = hours == null ? null : st.email;
    if ((row[field] ?? null) === (hours ?? null) && !!row[TIME_MARK] === !!mark) return row; // même temps déjà saisi : aucune écriture
    await graph.updateItem(name, row.spId, { [internal[field]]: hours, [internal[TIME_MARK]]: mark });
    row[field] = hours;
    row[TIME_MARK] = mark;
    const key = GMAO_TYPES[kind].list, f = { [field]: hours, [TIME_MARK]: mark };
    (edits[key] ??= new Map()).set(row.spId, { at: Date.now(), f });
    const same = (st[key] || []).find((r) => r.spId === row.spId); // l'écran peut encore montrer les lignes du site seul
    if (same) Object.assign(same, f);
    return row;
  }
  async function gmaoPrepare(kind, rows) {
    const t = GMAO_TYPES[kind], name = LISTS[t.list].name;
    const [cols, existing] = await Promise.all([graph.columns(name), graph.items(name)]);
    const { internal, missing } = resolveColumns(kind, cols);
    return { kind, name, missing, ...diffRows(kind, rows, existing, internal), total: existing.length };
  }
  async function runPool(jobs, n, onProgress) {
    let i = 0, done = 0; const ko = [];
    const worker = async () => { while (i < jobs.length) { const j = jobs[i++]; try { await j.run(); } catch (e) { ko.push(`${j.key} : ${e.message}`); } done++; if (onProgress) onProgress(done, jobs.length); } };
    await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, worker));
    return { ok: done - ko.length, ko };
  }
  async function gmaoApply(plan, onProgress) {
    const c = canWriteGmao();
    if (!c.ok) throw new WriteError(c.why);
    const jobs = [
      ...plan.creates.map((x) => ({ key: x.key, run: () => graph.createItem(plan.name, x.fields) })),
      ...plan.updates.map((x) => ({ key: x.key, run: () => graph.updateItem(plan.name, x.id, x.fields) })),
    ];
    const r = await runPool(jobs, 4, onProgress);
    cache.delete(GMAO_TYPES[plan.kind].list);
    siteCache.clear();
    return r;
  }

  /* ---------- Import d'historique : AJOUT seulement dans GS_Entries, site par site (liste blanche) ---------- */
  async function importEntries(rows, onProgress) {
    const allowed = rows.filter((r) => canWrite(r.Client).ok && !(st.realRole !== 'admin' || st.previewRs));
    const refused = rows.length - allowed.length;
    const jobs = allowed.map((r) => { const f = { ...r }; delete f._line; return { key: `ligne ${r._line}`, run: () => graph.createItem(LISTS.entries.name, f) }; });
    const res = await runPool(jobs, 4, onProgress);
    cache.delete('entries');
    await load('entries');
    return { ...res, refused };
  }

  /* Complète la localisation de lignes déjà importées : un PATCH { Localisation } par ligne, admin seulement */
  async function fixLocalisations(items, onProgress) {
    const admin = st.realRole === 'admin' && !st.previewRs;
    const allowed = items.filter((u) => admin && canWrite(u.client).ok);
    const jobs = allowed.map((u) => ({ key: `ligne ${u.line}`, run: async () => {
      await graph.updateItem(LISTS.entries.name, u.spId, { Localisation: u.to });
      const e = (st.entries || []).find((x) => String(x.spId) === String(u.spId)); if (e) e.localisation = u.to;
    } }));
    const res = await runPool(jobs, 4, onProgress);
    return { ...res, refused: items.length - allowed.length };
  }

  /* ---------- Compteurs : un relevé = une ligne (création ou mise à jour), comme GSite ---------- */
  async function upsertReading(meter, period, indexValue) {
    guard(meter.clientId);
    const p = normPeriod(period);
    const list = st.readings || [];
    const ex = list.find((r) => r.meterId === meter.id && r.period === p);
    const r = { id: ex ? ex.id : readingId(meter.id, p), meterId: meter.id, period: p, indexValue: Number(indexValue), userId: st.email };
    if (ex && ex.spId && ex.indexValue === r.indexValue) return ex; // même index : aucune écriture
    if (ex && ex.spId) { await graph.updateItem(LISTS.readings.name, ex.spId, { IndexValue: r.indexValue, UserId: r.userId }); Object.assign(ex, r); return ex; }
    const res = await graph.createItem(LISTS.readings.name, readingToSP(r));
    const saved = { ...r, spId: res.id };
    st.readings = [...list, saved];
    return saved;
  }
  /* Confirme (conso = valeur affichée) ou annule (null) une conso signalée incohérente, sur le relevé qui ferme le mois.
     Seule la colonne ConsoValidee est écrite ; l'index n'est jamais touché. */
  async function confirmConso(meter, reading, conso) {
    guard(meter.clientId, 'reading');
    if (!reading || !reading.spId) throw new WriteError('Pas de relevé à confirmer pour ce mois.');
    const name = LISTS.readings.name;
    if (!(await graph.columns(name)).some((c) => c.name === 'ConsoValidee')) throw new WriteError(`Ajoute la colonne « ConsoValidee » (nombre) à la liste ${name} avant de confirmer.`);
    await rewrite(name, reading.spId, (f) => {
      if (conso != null && Number(f.IndexValue) !== reading.indexValue) throw new WriteError("L'index a changé dans SharePoint depuis l'affichage : recharge la page avant de confirmer.");
      return { ConsoValidee: conso };
    });
    // la liste a pu être relue pendant l'écriture : on met à jour la ligne actuelle
    [reading, (st.readings || []).find((r) => r.spId === reading.spId)].forEach((r) => { if (r) r.consoOk = conso; });
  }
  /* Le choix Chaud / Froid a sa colonne : absente, rien n'est écrit */
  let fluideOk = false;
  async function needFluide() {
    const name = LISTS.meters.name;
    if (!fluideOk) fluideOk = (await graph.columns(name)).some((c) => c.name === 'Fluide');
    if (!fluideOk) throw new WriteError(`Ajoute la colonne « Fluide » (une ligne de texte) à la liste ${name} avant de choisir Chaud ou Froid. Rien n'a été enregistré.`);
  }
  /* Fiche compteur (4d) : création ou mise à jour d'UNE ligne GS_Meters (champs modifiés seulement). Pas de suppression. */
  async function saveMeter(m, patch) {
    guard(m.clientId);
    const next = { ...m, ...patch };
    const all = meterToSP(next), before = m.spId ? meterToSP(m) : {};
    if ((all.Fluide || '') !== (before.Fluide || '')) await needFluide();
    if (!m.spId) {
      const taken = new Set((st.meters || []).map((x) => x.id));
      if (!next.id || taken.has(next.id)) throw new WriteError('Identifiant de compteur déjà utilisé.');
      const res = await graph.createItem(LISTS.meters.name, all);
      const saved = { ...next, spId: res.id };
      st.meters = [...(st.meters || []), saved];
      return saved;
    }
    const fields = {};
    if (before.Fluide && !all.Fluide) fields.Fluide = null;
    Object.keys(all).forEach((k) => { if (k !== 'Title' && JSON.stringify(all[k]) !== JSON.stringify(before[k])) fields[k] = all[k]; });
    if ((m.linkedMeters || []).length && !(next.linkedMeters || []).length) fields.LinkedMeters = '[]';
    if (Object.keys(fields).length) await graph.updateItem(LISTS.meters.name, m.spId, fields);
    Object.assign(m, patch);
    return m;
  }

  /* Station météo du site (GS_Clients.StationMeteo, colonne créée par Joe) : administrateur seulement */
  async function saveStation(site, choix) {
    if (st.realRole !== 'admin' || st.previewRs) throw new WriteError('seul un administrateur peut mémoriser la station du site.');
    guard(site);
    const row = (st.stations || {})[site], name = LISTS.clients.name;
    if (!row) throw new WriteError(`site introuvable dans ${name}.`);
    if (!(await graph.columns(name)).some((c) => c.name === 'StationMeteo')) throw new WriteError(`ajoute la colonne « StationMeteo » (une ligne de texte) à la liste ${name}.`);
    await graph.updateItem(name, row.spId, { StationMeteo: stationToText(choix) });
    row.choix = { ...choix };
  }

  /* Déplacer des compteurs vers un autre site : PATCH ClientId seul, ligne par ligne (les relevés suivent par MeterId) */
  async function moveMeters(list, toSite, onProgress) {
    if (st.realRole !== 'admin' || st.previewRs) throw new WriteError('Réservé aux administrateurs.');
    guard(toSite);
    list.forEach((m) => guard(m.clientId));
    return runPool(list.map((m) => ({ key: m.name, run: async () => { await graph.updateItem(LISTS.meters.name, m.spId, { ClientId: toSite }); m.clientId = toSite; } })), 4, onProgress);
  }

  /* Import d'historique compteurs (4b) : crée les compteurs manquants puis les relevés, ligne par ligne.
     Les valeurs différentes ne sont mises à jour que si elles sont dans plan.updates (choix explicite). Aucune suppression. */
  async function importMeters(site, plan, onProgress) {
    guard(site);
    if (st.realRole !== 'admin' || st.previewRs) throw new WriteError('Import réservé aux administrateurs.');
    const total = plan.newMeters.length + plan.creates.length + plan.updates.length;
    let done = 0; const tick = () => onProgress && onProgress(++done, total);
    const r1 = await runPool(plan.newMeters.map((m) => ({ key: m.name, run: async () => { const res = await graph.createItem(LISTS.meters.name, meterToSP(m)); st.meters = [...(st.meters || []), { ...m, spId: res.id }]; tick(); } })), 4);
    const okIds = new Set((st.meters || []).map((m) => m.id));
    const creates = plan.creates.filter((c) => okIds.has(c.meterId));
    st.readings = [...(st.readings || [])];
    const r2 = await runPool(creates.map((c) => ({ key: `${c.meterId} ${c.period}`, run: async () => { const r = { ...c, userId: st.email || 'Import compteurs' }; const res = await graph.createItem(LISTS.readings.name, readingToSP(r)); st.readings.push({ ...r, spId: res.id }); tick(); } })), 4);
    const r3 = await runPool(plan.updates.map((u) => ({ key: `${u.name} ${u.period}`, run: async () => { await graph.updateItem(LISTS.readings.name, u.spId, { IndexValue: u.to }); const ex = (st.readings || []).find((x) => String(x.spId) === String(u.spId)); if (ex) ex.indexValue = u.to; tick(); } })), 4);
    return { meters: r1.ok, readings: r2.ok, updates: r3.ok, ko: [...r1.ko, ...r2.ko, ...r3.ko], skippedReadings: plan.creates.length - creates.length };
  }
  async function upsertGeneralConsumption(meter, period, value) {
    guard(meter.clientId);
    const p = normPeriod(period);
    const list = st.generalConsumptions || [];
    const ex = list.find((g) => g.meterId === meter.id && g.period === p);
    if (ex && ex.spId && ex.consumptionValue === Number(value)) return ex; // même valeur : aucune écriture
    if (ex && ex.spId) { await graph.updateItem(LISTS.generalConsumptions.name, ex.spId, { ConsumptionValue: Number(value) }); ex.consumptionValue = Number(value); return ex; }
    const f = { Title: gcId(meter.id, p), MeterId: meter.id, ClientId: meter.clientId, Period: p, ConsumptionValue: Number(value) };
    const res = await graph.createItem(LISTS.generalConsumptions.name, f);
    const saved = { spId: res.id, id: f.Title, meterId: meter.id, clientId: meter.clientId, period: p, consumptionValue: Number(value) };
    st.generalConsumptions = [...list, saved];
    return saved;
  }

  /* Planning (kind = 'planning' | 'planningSst') : relit la ligne du site, applique seulement
     les changements (par nom de personne, pas par index), puis met à jour cette seule ligne. */
  async function savePlanning(kind, site, changes) {
    guard(site, 'planning');
    const listName = LISTS[kind].name;
    const namesKey = kind === 'planning' ? 'employees' : 'ssts';
    const local = st[kind][site];
    let spId = local && local.spId, next;
    if (spId) await rewrite(listName, spId, (cur) => {
      let base;
      try { base = JSON.parse(cur.DataJSON || '{}'); } catch (e) { base = null; }
      // contenu abîmé : ne jamais repartir d'un planning vide, il écraserait l'ancien
      if (!base || typeof base !== 'object' || Array.isArray(base)) throw new WriteError(`Le planning de ${site} est illisible dans SharePoint : rien n'a été enregistré. Restaure la ligne depuis l'historique des versions de ${listName}.`);
      const avant = JSON.stringify(base);
      next = applyPlanningChanges(base, namesKey, changes);
      const DataJSON = JSON.stringify(next);
      return DataJSON === avant ? null : { DataJSON }; // cases déjà à ces codes : aucune écriture
    });
    else {
      next = applyPlanningChanges({ [namesKey]: [], cells: {} }, namesKey, changes);
      spId = (await graph.createItem(listName, { Title: site, DataJSON: JSON.stringify(next) })).id;
    }
    st[kind] = { ...st[kind], [site]: { ...next, spId, ...(local && local.lignes ? { lignes: local.lignes } : {}) } };
    return st[kind][site];
  }

  return {
    st, saveStation, load, loadSite, boot, prefetch, refresh, canWrite, saveStock, adjustStock, deleteStock, saveTask, rsUpdate, raUpdate, deleteTask, createEntry, updateEntry, saveEntry, saveDevisTypes, savePlanning, canWriteGmao, gmaoPrepare, gmaoApply, saveGmaoTime, importEntries, fixLocalisations, importMeters, saveMeter, moveMeters, upsertReading, confirmConso, upsertGeneralConsumption, checkProof,
    get role() { return role(); },
    get rights() { return rights(); },
  };
}
