/* Données CR : lecture des 3 listes, import d'un rapport, mise à jour d'une observation.
   Créations et mises à jour ligne par ligne uniquement ; aucune suppression. */
import { LISTS } from '../config.js';
import { isoLocal } from '../core/lists.js';
import { WriteError, changedFields } from '../core/store.js';
import { rapportKey, obsRef } from './model.js';
import { siteKey } from './match.js';
import { rapportToSP, rapportFromSP, obsToSP, obsFromSP, sitesFromSP } from './lists.js';

const today = () => isoLocal();

export function createCrStore(graph, store) {
  const cr = { rapports: [], observations: [], sites: {}, loaded: false };

  async function loadCR() {
    const [r, o, s] = await Promise.all([LISTS.crRapports, LISTS.crObs, LISTS.crSites].map((l) => graph.items(l.name)));
    cr.rapports = r.map((i) => rapportFromSP(i.id, i.fields));
    cr.observations = o.map((i) => obsFromSP(i.id, i.fields));
    cr.sites = sitesFromSP(s);
    cr.loaded = true;
    return cr;
  }

  function guard(client) {
    if (store.role !== 'admin') throw new WriteError("L'import des contrôles réglementaires est réservé aux admins.");
    if (!client) throw new WriteError('Choisis le site GMAO avant d\'enregistrer.');
    const c = store.canWrite(client);
    if (!c.ok) throw new WriteError(c.why);
  }

  async function saveSiteMapping(nomRapport, client) {
    const k = siteKey(nomRapport);
    if (!k || cr.sites[k] === client) return false;
    if (cr.sites[k]) return false; // déjà relié à un autre site : on ne touche pas (correction manuelle dans SharePoint)
    await graph.createItem(LISTS.crSites.name, { Title: nomRapport, Client: client });
    cr.sites[k] = client;
    return true;
  }

  /* Observation déjà en liste ? Par référence, ou par texte pour une ligne sans référence :
     l'ancienne version n'enregistrait que la 1re observation de ces rapports, seule la n° 1 peut donc lui correspondre */
  const refOf = (parsed, o) => o.refObs || obsRef(parsed.org, parsed.numRapport, o.n);
  const hasObs = (parsed, o) => {
    const key = rapportKey(parsed.org, parsed.numRapport), ref = refOf(parsed, o);
    return cr.observations.some((x) => x.rapportKey === key && (x.refObs ? x.refObs === ref : o.n === 1 && x.constat === (o.constat || '') && x.localisation === (o.localisation || '')));
  };
  const missingObs = (parsed) => parsed.observations.filter((o) => !hasObs(parsed, o));

  /* parsed = ParsedReport ; links = { [n]: { refOrigine, datePremierSignalement } } décidés à l'écran */
  async function importReport(parsed, { client, pdfUrl = '', links = {} } = {}) {
    guard(client);
    if (!cr.loaded) await loadCR();
    const key = rapportKey(parsed.org, parsed.numRapport);
    // rapport déjà là : import coupé en route ? On relit SharePoint et on n'ajoute que les observations manquantes
    const deja = cr.rapports.some((r) => r.key === key);
    if (deja) {
      await loadCR();
      const ex = cr.rapports.find((r) => r.key === key);
      if (ex && ex.client !== client) throw new WriteError(`Le rapport ${key} est déjà rattaché au site ${ex.client}.`);
    } else {
      await saveSiteMapping(parsed.nomRapport, client);
      const rap = { ...parsed, client, pdfUrl, importePar: store.st.email, importeLe: today() };
      const rr = await graph.createItem(LISTS.crRapports.name, rapportToSP(rap));
      cr.rapports.push(rapportFromSP(rr.id, rapportToSP(rap)));
    }

    const skipped = [];
    let nObs = 0;
    for (const o of parsed.observations) {
      const refObs = refOf(parsed, o);
      if (hasObs(parsed, o)) { skipped.push(refObs); continue; }
      const link = links[o.n] || {};
      const row = {
        ...o, refObs, rapportKey: key, client, org: parsed.org, typeControle: parsed.typeControle,
        refOrigine: link.refOrigine || '', datePremierSignalement: link.datePremierSignalement || o.datePremierSignalement,
        recurrente: !!(link.refOrigine || o.dejaSignale), statut: o.dateLevee ? 'Levé' : 'Ouvert',
      };
      const r = await graph.createItem(LISTS.crObs.name, obsToSP(row));
      cr.observations.push(obsFromSP(r.id, obsToSP(row)));
      nObs++;
    }
    if (deja && !nObs) return { created: { rapport: false, obs: 0 }, skipped: [`Rapport ${key} déjà importé`] };
    return { created: { rapport: !deja, obs: nObs }, skipped };
  }

  async function updateObs(obsId, patch) {
    const o = cr.observations.find((x) => x.id === obsId);
    if (!o) throw new WriteError('Observation introuvable');
    const c = store.canWrite(o.client, 'cr');
    if (!c.ok) throw new WriteError(c.why);
    const next = { ...o, ...patch };
    if (next.statut === 'Levé' && !next.dateLevee) next.dateLevee = today();
    if (next.statut !== 'Levé') next.dateLevee = '';
    const pick = (x) => { const { Statut, DateLevee, DevisRef, Commentaire } = obsToSP(x); return { Statut, DateLevee, DevisRef, Commentaire }; };
    const f = changedFields(pick(o), pick(next));
    if (!Object.keys(f).length) return o; // rien de modifié : aucune écriture
    await graph.updateItem(LISTS.crObs.name, obsId, f);
    Object.assign(o, next);
    return o;
  }

  return { cr, loadCR, importReport, missingObs, saveSiteMapping, updateObs };
}
