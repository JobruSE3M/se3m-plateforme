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

/* Drapeau « présence du contrôleur » par ligne SST (index de ligne) : plan.needsCr = index triés, sans doublon. Ne touche jamais à cells. */
/* Type de contrôle déduit du nom d'une prestation SST (accents et casse ignorés) ; null si aucun mot-clé. */
const CR_KEYWORDS = [
  ['Sécurité incendie', /\bssi\b|incendie|sprinkler/],
  ['Moyens de secours', /\bsss\b|moyens de secours/],
  ['Levage', /ascenseur|levage|nacelle/],
  ['Gaz', /\bgaz\b/],
  ['Électricité', /electricite|electrique/],
];
export const CR_TYPES = CR_KEYWORDS.map(([t]) => t);
export function crTypeOfPrestation(nomPrestation) {
  const s = String(nomPrestation == null ? '' : nomPrestation).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const [type, re] of CR_KEYWORDS) if (re.test(s)) return type;
  return null;
}

/* Drapeau effectif : la case manuelle (plan.needsCr) si elle contient la ligne, sinon le calcul automatique par mots-clés. */
export function sstNeedsCr(plan, i) {
  if (!plan) return false;
  if (Array.isArray(plan.needsCr) && plan.needsCr.includes(i)) return true;
  return Array.isArray(plan.ssts) && crTypeOfPrestation(plan.ssts[i]) !== null;
}

export function sstSetNeedsCr(plan, i, on) {
  const base = plan || {};
  const n = Array.isArray(base.ssts) ? base.ssts.length : 0;
  const cur = Array.isArray(base.needsCr) ? base.needsCr : [];
  const set = new Set(cur);
  if (Number.isInteger(i) && i >= 0 && i < n) { if (on) set.add(i); else set.delete(i); }
  return { ...base, needsCr: [...set].sort((a, b) => a - b) };
}

/* Types de contrôle « non concernés » pour ce site : plan.crIgnored = types triés, sans doublon (dans le DataJSON, aucune colonne en plus). */
export function crIgnoredOf(plan) {
  return plan && Array.isArray(plan.crIgnored) ? plan.crIgnored.filter((t) => typeof t === 'string') : [];
}

export function sstSetCrIgnored(plan, type, on) {
  const base = plan || {};
  const set = new Set(crIgnoredOf(base));
  if (typeof type === 'string' && type) { if (on) set.add(type); else set.delete(type); }
  return { ...base, crIgnored: [...set].sort((a, b) => a.localeCompare(b, 'fr')) };
}

/* Visites CR saisies à la main : plan.crManual = [{ type, date }] (date ISO « YYYY-MM-DD »), dans le DataJSON du planning SST. */
function crManualNorm(type, date) {
  const t = typeof type === 'string' ? type.trim() : '';
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(date || ''));
  return t && m ? { type: t, date: m[1] } : null;
}
export function crManualOf(plan) {
  const out = [];
  for (const x of plan && Array.isArray(plan.crManual) ? plan.crManual : []) {
    const v = x && crManualNorm(x.type, x.date);
    if (v && !out.some((o) => o.type === v.type && o.date === v.date)) out.push(v);
  }
  return out;
}
export function crManualAdd(plan, type, date) {
  const base = plan || {};
  const v = crManualNorm(type, date);
  const cur = crManualOf(base);
  if (!v || cur.some((o) => o.type === v.type && o.date === v.date)) return { ...base, crManual: cur };
  return { ...base, crManual: [...cur, v] };
}
export function crManualRemove(plan, type, date) {
  const base = plan || {};
  const v = crManualNorm(type, date);
  return { ...base, crManual: crManualOf(base).filter((o) => !v || o.type !== v.type || o.date !== v.date) };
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

/* Applique des changements de planning à des données fraîches.
   changes = { add: ['Nom'], cells: [{ name, key, code }], crManual: [{ op: 'add'|'remove', type, date }] } ; key = « YYYY-M-D » ou « YYYY_Sn » ; code '' = vider. */
export function applyPlanningChanges(base, namesKey, changes) {
  const names = Array.isArray(base[namesKey]) ? base[namesKey].slice() : [];
  const cells = { ...(base.cells || {}) };
  const idx = (n) => { let i = names.indexOf(n); if (i === -1) { names.push(n); i = names.length - 1; } return i; };
  (changes.add || []).forEach(idx);
  (changes.cells || []).forEach(({ name, key, code }) => {
    const k = idx(name) + '_' + key;
    if (code) cells[k] = code; else delete cells[k];
  });
  let next = { ...base, [namesKey]: names, cells };
  for (const c of changes.crManual || []) next = c.op === 'remove' ? crManualRemove(next, c.type, c.date) : crManualAdd(next, c.type, c.date);
  return next;
}

export const planDayKey = (y, m0, d) => `${y}-${m0 + 1}-${d}`;

/* Semaines d'une année comme GSite : à partir du premier lundi, n° ISO du lundi */
export function weeksOfYear(year) {
  const out = [];
  const d = new Date(year, 0, 1);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  while (d.getFullYear() === year) {
    out.push({ num: isoWeek(d).week, start: new Date(d) });
    d.setDate(d.getDate() + 7);
  }
  return out;
}

/* Champs du formulaire par type d'événement : [clé, libellé, obligatoire, type] (ta = grand texte) */
export const EVENT_FIELDS = {
  'Fait marquant': [['operations', 'Opérations réalisées', 1, 'ta'], ['actions', 'Actions à prévoir', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta'], ['cri', 'N° CRI', 0, 'text'], ['impact', 'Impact énergétique', 0, 'oui-non']],
  Information: [['operations', 'Opérations réalisées', 1, 'ta'], ['actions', 'Actions à prévoir', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta']],
  Astreinte: [['operations', 'Symptôme', 1, 'ta'], ['actions', 'Compte-rendu', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta'], ['heureAppel', "Heure d'appel", 0, 'time'], ['heureArrivee', "Heure d'arrivée", 0, 'time'], ['heureDepart', 'Heure de départ', 0, 'time'], ['intervenant', 'Intervenant', 0, 'text'], ['lotTechnique', 'Lot technique', 0, 'text']],
  'Sous-traitant': [['operations', 'Nature des travaux', 1, 'ta'], ['actions', 'Descriptif des actions', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta'], ['societe', 'Société', 0, 'text'], ['lot', 'Lot', 0, 'text'], ['heureArrivee', "Heure d'arrivée", 0, 'time'], ['heureDepart', 'Heure de départ', 0, 'time']],
};

/* « HH:MM » -> minutes ; écart b - a en « 1 h 05 » (passage de minuit géré) */
export function hhmmDiff(a, b) {
  const m = (s) => { const x = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return x ? +x[1] * 60 + +x[2] : null; };
  const ma = m(a), mb = m(b);
  if (ma === null || mb === null) return '';
  let d = mb - ma;
  if (d < 0) d += 1440;
  return `${Math.floor(d / 60)} h ${String(d % 60).padStart(2, '0')}`;
}

/* Contrôle d'un événement avant enregistrement : { champ: message } */
export function validateEntry(e) {
  const err = {};
  if (!e.client) err.client = 'Choisis un site dans la barre du haut.';
  if (!EVENT_TYPES.includes(e.type)) err.type = "Choisis un type d'événement.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.dateDebut || '')) err.dateDebut = 'Indique la date de début.';
  if (e.dateFin && e.dateFin < e.dateDebut) err.dateFin = 'La date de fin est avant la date de début.';
  (EVENT_FIELDS[e.type] || []).forEach(([k, l, req]) => { if (req && !String(e[k] || '').trim()) err[k] = `${l} : champ obligatoire.`; });
  return err;
}
