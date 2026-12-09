/* Conversion SharePoint <-> objets de l'app. Formats repris de GSite (src/modules/api.js). */

export const EVENT_TYPES = ['Fait marquant', 'Information', 'Astreinte', 'Sous-traitant'];

/* « Oui », true, 'yes', 1 -> true ; tout le reste (dont « Non » en texte) -> false.
   Corrige le bug GSite : `e.impact ? 'Oui' : 'Non'` renvoyait « Oui » pour la chaîne « Non ». */
export function toBool(v) {
  if (v === true || v === 1) return true;
  if (typeof v === 'string') return /^(oui|yes|true|1)$/i.test(v.trim());
  return false;
}

export function userFromSP(id, f) {
  return { spId: id, email: String(f.Title || '').trim().toLowerCase(), role: normRole(f.Role) };
}

export function normRole(r) {
  const s = String(r || '').trim().toLowerCase();
  if (s === 'admin') return 'admin';
  if (s === 'rs' || s.startsWith('responsable')) return 'rs';
  return 'user';
}

export function accessFromSP(items) {
  const map = {};
  items.forEach(({ fields: f }) => {
    let v = [];
    try { v = JSON.parse(f.ClientsJSON || '[]'); } catch (e) { v = []; }
    map[String(f.Title || '').trim().toLowerCase()] = Array.isArray(v) ? v : [];
  });
  return map;
}

export function clientsFromSP(items) {
  return items.map(({ fields: f }) => String(f.Title || '').trim()).filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'fr'));
}

export function entryFromSP(id, f) {
  return {
    spId: id,
    id: f.Title || '',
    dateDebut: (f.DateDebut || '').slice(0, 10),
    dateFin: (f.DateFin || '').slice(0, 10),
    client: f.Client || '',
    type: f.EntryType || '',
    localisation: f.Localisation || '',
    operations: f.Operations || '',
    actions: f.Actions || '',
    commentaire: f.Commentaire || '',
    impact: toBool(f.Impact),
    cri: f.CRI || '',
    intervenant: f.Intervenant || '',
    lotTechnique: f.LotTechnique || '',
    heureAppel: f.HeureAppel || '',
    heureArrivee: f.HeureArrivee || '',
    heureDepart: f.HeureDepart || '',
    societe: f.Societe || '',
    lot: f.Lot || '',
    user: f.UserId || '',
  };
}

/* Tous les champs sont envoyés, quel que soit le type (corrige la saisie incomplète de GSite). */
export function entryToSP(e) {
  return {
    Title: String(e.id || 'entry_' + Date.now()),
    DateDebut: e.dateDebut || null,
    DateFin: e.dateFin || e.dateDebut || null,
    Client: e.client || '',
    EntryType: e.type || '',
    Localisation: e.localisation || '',
    Operations: e.operations || '',
    Actions: e.actions || '',
    Commentaire: e.commentaire || '',
    Impact: toBool(e.impact) ? 'Oui' : 'Non',
    CRI: e.cri || '',
    Intervenant: e.intervenant || '',
    LotTechnique: e.lotTechnique || '',
    HeureAppel: e.heureAppel || '',
    HeureArrivee: e.heureArrivee || '',
    HeureDepart: e.heureDepart || '',
    Societe: e.societe || '',
    Lot: e.lot || '',
    UserId: e.user || '',
  };
}

/* GS_Planning / GS_PlanningSst : Title = site, DataJSON */
export function planningFromSP(items, empty) {
  const out = {};
  items.forEach(({ id, fields: f }) => {
    let d;
    try { d = JSON.parse(f.DataJSON || '{}'); } catch (e) { d = {}; }
    out[String(f.Title || '').trim()] = { ...empty(), ...d, spId: id };
  });
  return out;
}

/* Codes du planning équipe (GSite planning-codes.js) */
export const PLAN_CODES = {
  '0': ['Présent', '#3498db', '#fff'], '1': ['10H-18H', '#5dade2', '#fff'], '2': ['8H-16H', '#2e86c1', '#fff'],
  '3': ['12H-20H', '#1a5276', '#fff'], '4': ['09H-17H', '#5dade2', '#fff'], '5': ['15H-22H', '#1a5276', '#fff'],
  '6': ['07H-15H', '#1a5276', '#fff'], '7': ['11H-19H', '#1a5276', '#fff'], '8': ['08H-12H', '#2e86c1', '#fff'],
  '9': ['08H-10H', '#2e86c1', '#fff'], '10': ['Formation', '#f1c40f', '#333'], '20': ['Congés', '#e67e22', '#333'],
  '30': ['Maladie', '#27ae60', '#333'], '40': ['Repos', '#bdc3c7', '#333'],
};
export const PRESENT_CODES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
export const SST_CODES = { P: ['Prévu', '#4CAF50', '#fff'], F: ['Fait', '#2196F3', '#fff'], R: ['Replanifié', '#FFC107', '#000'] };

export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { year: d.getUTCFullYear(), week: Math.ceil(((d - y0) / 86400000 + 1) / 7) };
}

/* Équipe présente un jour donné : clé de case « i_YYYY-M-D » */
export function teamOn(plan, date) {
  if (!plan || !Array.isArray(plan.employees)) return [];
  const k = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  return plan.employees.map((name, i) => ({ name, code: (plan.cells || {})[i + '_' + k] || '' }))
    .filter((x) => x.code);
}

/* Clé de semaine SST comme GSite : année du lundi + « _S » + n° ISO de ce lundi */
export function sstWeekKey(date) {
  const mon = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  return `${mon.getFullYear()}_S${isoWeek(mon).week}`;
}

/* Passages SST d'une semaine : clé de case « i_YYYY_Sn » */
export function sstOnWeek(plan, date) {
  if (!plan || !Array.isArray(plan.ssts)) return [];
  const k = sstWeekKey(date);
  return plan.ssts.map((name, i) => ({ name, code: (plan.cells || {})[i + '_' + k] || '' }))
    .filter((x) => x.code);
}
