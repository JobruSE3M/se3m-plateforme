/* État de l'app et chargement des listes (lecture seule au lot 1). */
import { LISTS, WRITES } from '../config.js';
import { userFromSP, accessFromSP, clientsFromSP, entryFromSP, entryToSP, optionalEntryFields, planningFromSP, applyPlanningChanges, devisFromSP } from './lists.js';
import { roleOf, sitesFor } from './roles.js';

export class WriteError extends Error {}

export function createStore(graph, email, writes = WRITES) {
  const st = {
    email: String(email || '').toLowerCase(),
    realRole: 'user',
    previewRs: false,
    users: [], access: {}, clients: [], sites: [], entries: [], planning: {}, planningSst: {},
    status: {}, // clé de liste -> { state: 'load' | 'ok' | 'err', n, ms, error }
  };
  const cache = new Map();

  const parsers = {
    users: (it) => it.map((i) => userFromSP(i.id, i.fields)),
    access: accessFromSP,
    clients: clientsFromSP,
    entries: (it) => it.map((i) => entryFromSP(i.id, i.fields))
      .sort((a, b) => (b.dateDebut || '').localeCompare(a.dateDebut || '')),
    planning: (it) => planningFromSP(it, () => ({ employees: [], cells: {} })),
    planningSst: (it) => planningFromSP(it, () => ({ ssts: [], cells: {} })),
    devis: (it) => it.map((i) => devisFromSP(i.id, i.fields)).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  };

  function load(key, { force = false } = {}) {
    if (!force && cache.has(key)) return cache.get(key);
    const t0 = Date.now();
    st.status[key] = { state: 'load' };
    const p = graph.items(LISTS[key].name).then((items) => {
      st[key] = parsers[key](items);
      st.status[key] = { state: 'ok', n: items.length, ms: Date.now() - t0 };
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
  async function boot() {
    await Promise.all([load('users'), load('access'), load('clients')]);
    st.realRole = roleOf(st.email, st.users);
    st.sites = sitesFor(st.email, st.realRole, st.clients, st.access);
    st.known = st.users.some((u) => u.email === st.email);
    // colonnes facultatives de GS_Entries (avis de passage)
    st.entryCols = {};
    try {
      (await graph.columns(LISTS.entries.name)).forEach((c) => {
        if (c.name === 'AvisRecu') st.entryCols.AvisRecu = true;
        if (c.name === 'LienAvis') st.entryCols.LienAvis = c.hyperlinkOrPicture ? 'hyperlink' : 'text';
      });
    } catch (e) { /* liste illisible : champs facultatifs masqués */ }
    return st;
  }

  /* ---------- écritures (ligne par ligne) ---------- */
  /* kind = 'entry' | 'planning' : le RS peut modifier les plannings (demande Joe 09/12), pas le reste */
  function canWrite(site, kind = 'entry') {
    if (!writes.enabled) return { ok: false, why: "L'enregistrement dans SharePoint n'est pas encore ouvert." };
    if (writes.sites && writes.sites.length && !writes.sites.includes(site)) return { ok: false, why: `L'enregistrement n'est ouvert que pour : ${writes.sites.join(', ')}.` };
    if (kind !== 'planning' && (st.realRole === 'rs' || (st.realRole === 'admin' && st.previewRs))) return { ok: false, why: 'Vue Responsable de site : lecture seule.' };
    return { ok: true };
  }
  function guard(site, kind) {
    const c = canWrite(site, kind);
    if (!c.ok) throw new WriteError(c.why);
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
    const map = { type: 'EntryType', societe: 'Societe', lot: 'Lot' };
    const fields = {};
    Object.entries(patch).forEach(([k, v]) => { if (map[k]) fields[map[k]] = v; });
    await graph.updateItem(LISTS.entries.name, e.spId, fields);
    Object.assign(e, patch);
    return e;
  }

  /* Modification complète d'un événement (tiroir de l'Historique) : une seule ligne, tous ses champs */
  async function saveEntry(e) {
    guard(e.client);
    if (!e.spId) throw new WriteError('Événement sans identifiant SharePoint.');
    const fields = { ...entryToSP(e), ...optionalEntryFields(e, st.entryCols) };
    await graph.updateItem(LISTS.entries.name, e.spId, fields);
    const i = st.entries.findIndex((x) => x.spId === e.spId);
    if (i !== -1) st.entries[i] = { ...st.entries[i], ...e };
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

  /* Planning (kind = 'planning' | 'planningSst') : relit la ligne du site, applique seulement
     les changements (par nom de personne, pas par index), puis met à jour cette seule ligne. */
  async function savePlanning(kind, site, changes) {
    guard(site, 'planning');
    const listName = LISTS[kind].name;
    const namesKey = kind === 'planning' ? 'employees' : 'ssts';
    const local = st[kind][site];
    let base = { [namesKey]: [], cells: {} };
    let spId = local && local.spId;
    if (spId) {
      const fresh = await graph.getItem(listName, spId);
      try { base = JSON.parse(fresh.fields.DataJSON || '{}'); } catch (e) { base = { [namesKey]: [], cells: {} }; }
    }
    const next = applyPlanningChanges(base, namesKey, changes);
    const DataJSON = JSON.stringify(next);
    if (spId) await graph.updateItem(listName, spId, { DataJSON });
    else spId = (await graph.createItem(listName, { Title: site, DataJSON })).id;
    st[kind] = { ...st[kind], [site]: { ...next, spId } };
    return st[kind][site];
  }

  return {
    st, load, boot, canWrite, createEntry, updateEntry, saveEntry, saveDevisTypes, savePlanning, checkProof,
    get role() { return st.realRole === 'admin' && st.previewRs ? 'rs' : st.realRole; },
  };
}
