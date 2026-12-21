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
  if (s === 'ra' || /^responsable d.?affaires?/.test(s)) return 'ra';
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

/* Droits par écran propres à un compte (GS_Access.ModulesJSON, texte JSON) : { email: {route: 'w'|'r'} } */
export function modulesFromSP(items, parse) {
  const map = {};
  items.forEach(({ fields: f }) => { const m = parse(f.ModulesJSON); if (m) map[String(f.Title || '').trim().toLowerCase()] = m; });
  return map;
}

/* Stock (GS_Stock) : un article par ligne et par site */
const numOr = (v, d = null) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.')); return v === '' || v == null || Number.isNaN(n) ? d : n; };
export function stockFromSP(id, f) {
  return {
    spId: id, article: String(f.Title || '').trim(), site: String(f.Client || '').trim(), ref: f.Reference || '', cat: f.Categorie || '',
    place: f.Emplacement || '', qty: numOr(f.Quantite, 0), min: numOr(f.SeuilMini), unit: f.Unite || '', supplier: f.Fournisseur || '',
    note: f.Commentaire || '', by: f.MajPar || '', at: f.MajLe || '',
  };
}
export function stockToSP(s) {
  return {
    Title: s.article, Client: s.site, Reference: s.ref || '', Categorie: s.cat || '', Emplacement: s.place || '',
    Quantite: numOr(s.qty, 0), SeuilMini: numOr(s.min), Unite: s.unit || '', Fournisseur: s.supplier || '', Commentaire: s.note || '',
  };
}
/* Catégories proposées (Joe 11/12 : liste fermée + « Autre » à préciser). Valeur enregistrée = libellé,
   ou « Autre : <précision> ». [libellé, exemples affichés en aide] */
export const STOCK_CATEGORIES = [
  ["Électricité – Éclairage", "tubes, lampes, LED, ballasts, drivers, starters"],
  ["Électricité – Appareillage", "disjoncteurs, différentiels, fusibles, contacteurs, relais, prises, interrupteurs"],
  ["Électricité – Câbles et connectique", "câbles, gaines, bornes, cosses, dominos, Wago"],
  ["Électricité – Piles et batteries", "piles, batteries onduleur, batteries BAES"],
  ["CVC – Filtres", "filtres CTA, ventilo-convecteurs, cassettes, poches, médias"],
  ["CVC – Courroies et poulies", "courroies, poulies, paliers, roulements"],
  ["CVC – Moteurs et ventilateurs", "moteurs, ventilateurs, turbines, condensateurs de démarrage"],
  ["CVC – Régulation", "sondes, thermostats, servomoteurs, vannes 3 voies, automates"],
  ["CVC – Fluides frigorigènes", "R32, R410A, R134a, huiles frigorifiques"],
  ["Chauffage – Pièces chaufferie", "brûleurs, électrodes, gicleurs, vases d'expansion, purgeurs"],
  ["Plomberie – Robinetterie", "robinets, mitigeurs, flotteurs, mécanismes de chasse, vannes"],
  ["Plomberie – Raccords et tuyauterie", "raccords, tubes cuivre/PER/PVC, colliers, joints"],
  ["Plomberie – Pompes et circulateurs", "pompes, circulateurs, garnitures mécaniques, pompes de relevage"],
  ["Plomberie – Sanitaires", "abattants, siphons, flexibles, pommeaux, ballons ECS"],
  ["Traitement d'eau", "sel adoucisseur, inhibiteurs, glycol, cartouches, réactifs"],
  ["Sécurité incendie", "extincteurs, détecteurs, BAES, déclencheurs, ferme-portes coupe-feu"],
  ["Contrôle d'accès et serrurerie", "cylindres, serrures, ferme-portes, ventouses, badges"],
  ["Courants faibles", "interphonie, téléphonie, réseau, vidéo, alarme intrusion"],
  ["Ascenseurs", "boutons, voyants, pièces de portes palières"],
  ["Menuiserie et quincaillerie", "charnières, poignées, paumelles, butées, roulettes"],
  ["Vitrerie", "vitrages, joints de vitrage, films"],
  ["Peinture et revêtements", "peinture, enduits, dalles de faux plafond, revêtements de sol"],
  ["Visserie et fixations", "vis, chevilles, boulons, tiges filetées, rivets"],
  ["Consommables d'atelier", "graisse, lubrifiants, silicone, colles, adhésifs, colliers"],
  ["Produits d'entretien", "détergents, dégraissants, désinfectants, papier, sacs"],
  ["EPI", "gants, lunettes, casques, bouchons d'oreilles, harnais, chaussures"],
  ["Outillage", "outils à main, forets, disques, embouts, appareils de mesure"],
  ["Espaces verts", "engrais, semences, petit matériel d'arrosage"],
];
export const STOCK_OTHER = 'Autre';
/* Sépare une catégorie enregistrée en { choice, other } pour le formulaire */
export function splitCat(v) {
  const s = String(v || '').trim();
  if (!s) return { choice: '', other: '' };
  if (STOCK_CATEGORIES.some(([l]) => l === s)) return { choice: s, other: '' };
  return { choice: STOCK_OTHER, other: s.replace(/^Autre\s*:\s*/i, '') };
}
export function joinCat(choice, other) {
  if (choice !== STOCK_OTHER) return choice || '';
  const o = String(other || '').trim();
  return o ? `${STOCK_OTHER} : ${o}` : STOCK_OTHER;
}
/* Tâches RA → RS (GS_Taches) : deux statuts, le RS ne voit que le sien */
export const TASK_RS = ['À faire', 'En cours', 'Fait'];
export const TASK_RA = ['À voir', 'Vu', 'Validée', 'À reprendre'];
export const TASK_PRIO = ['Basse', 'Normale', 'Haute']; // choix SharePoint (Joe 11/12)
export function taskFromSP(id, f) {
  return {
    spId: id, title: String(f.Title || '').trim(), site: String(f.Client || '').trim(), to: String(f.AssigneA || '').trim().toLowerCase(),
    by: String(f.CreePar || '').trim().toLowerCase(), due: String(f.Echeance || '').slice(0, 10), prio: TASK_PRIO.includes(f.Priorite) ? f.Priorite : 'Normale',
    rs: TASK_RS.includes(f.StatutRS) ? f.StatutRS : 'À faire', ra: TASK_RA.includes(f.StatutRA) ? f.StatutRA : 'Vu',
    detail: f.Detail || '', log: f.Suivi || '', at: f.MajLe || '',
  };
}
/* Ouverte = pas encore validée par le RA ; en retard = échéance dépassée et pas faite */
export const taskOpen = (t) => t.ra !== 'Validée';
/* Jour local « AAAA-MM-JJ » (toISOString donne le jour UTC : la veille juste après minuit à Paris) */
export const isoLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const taskLate = (t, today = new Date()) => !!t.due && t.rs !== 'Fait' && taskOpen(t) && t.due < isoLocal(today);
/* Ligne de suivi : « 11/12/2026 16:40 · prenom.nom : texte » */
export function logLine(email, text, now = new Date()) {
  const d = now.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  return `${d} · ${String(email).split('@')[0]} : ${String(text).trim()}`;
}
export const lowStock = (s) => s.min != null && s.qty <= s.min;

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
    avisRecu: f.AvisRecu === undefined ? '' : (toBool(f.AvisRecu) ? 'Oui' : 'Non'),
    lienAvis: typeof f.LienAvis === 'object' && f.LienAvis ? (f.LienAvis.Url || '') : (f.LienAvis || ''),
    nature: f.NaturePassage || '',
  };
}

/* Colonnes facultatives de GS_Entries : n'envoyées que si elles existent dans la liste
   (et le lien seulement en texte : Graph n'écrit pas les colonnes « Lien hypertexte »). */
export function optionalEntryFields(e, cols = {}) {
  const out = {};
  if (cols.AvisRecu) out.AvisRecu = toBool(e.avisRecu) ? 'Oui' : 'Non';
  if (cols.LienAvis === 'text' && e.lienAvis) out.LienAvis = String(e.lienAvis).trim();
  if (cols.NaturePassage && e.nature) out.NaturePassage = e.nature;
  return out;
}

export function isHttpsLink(s) {
  return /^https:\/\/[^\s]+$/i.test(String(s || '').trim());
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

/* GS_Planning / GS_PlanningSst : Title = site, DataJSON. Site en double : la dernière ligne sert, `lignes` = nombre de lignes (signalé à l'écran) */
export function planningFromSP(items, empty) {
  const out = {};
  items.forEach(({ id, fields: f }) => {
    let d;
    try { d = JSON.parse(f.DataJSON || '{}'); } catch (e) { d = {}; }
    const k = String(f.Title || '').trim(), n = out[k] ? (out[k].lignes || 1) + 1 : 1;
    out[k] = { ...empty(), ...d, spId: id, ...(n > 1 ? { lignes: n } : {}) };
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
/* [clé, libellé, obligatoire (1/0), type]. Obligatoires = ce qu'il faut pour les pages du rapport mensuel (règle Joe 11/12) */
export const EVENT_FIELDS = {
  'Fait marquant': [['operations', 'Opérations réalisées', 1, 'ta'], ['actions', 'Actions à prévoir', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta'], ['cri', 'N° CRI', 0, 'text'], ['impact', 'Impact énergétique', 1, 'oui-non']],
  Information: [['operations', 'Opérations réalisées', 1, 'ta'], ['actions', 'Actions à prévoir', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta']],
  Astreinte: [['operations', 'Symptôme', 1, 'ta'], ['actions', 'Compte-rendu', 1, 'ta'], ['commentaire', 'Commentaire', 0, 'ta'], ['heureAppel', "Heure d'appel", 1, 'time'], ['heureArrivee', "Heure d'arrivée", 1, 'time'], ['heureDepart', 'Heure de départ', 1, 'time'], ['intervenant', 'Intervenant', 1, 'text'], ['lotTechnique', 'Lot technique', 1, 'text']],
  'Sous-traitant': [['operations', 'Nature des travaux', 1, 'ta'], ['actions', 'Descriptif des actions', 0, 'ta'], ['commentaire', 'Commentaire', 0, 'ta'], ['societe', 'Société', 1, 'text'], ['lot', 'Lot', 1, 'text'], ['heureArrivee', "Heure d'arrivée", 0, 'time'], ['heureDepart', 'Heure de départ', 0, 'time']],
};
/* Localisation obligatoire pour ces types (pages FM et astreintes du rapport) */
export const LOC_REQUIRED = ['Fait marquant', 'Astreinte'];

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
/* strict = formulaire Nouvel événement ; non strict (fiche de l'Historique) : seul le champ principal est exigé,
   pour pouvoir corriger d'anciennes lignes incomplètes */
export function validateEntry(e, strict = true) {
  const err = {};
  if (!e.client) err.client = 'Choisis un site dans la barre du haut.';
  if (!EVENT_TYPES.includes(e.type)) err.type = "Choisis un type d'événement.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.dateDebut || '')) err.dateDebut = 'Indique la date de début.';
  if (e.dateFin && e.dateFin < e.dateDebut) err.dateFin = 'La date de fin est avant la date de début.';
  (EVENT_FIELDS[e.type] || []).forEach(([k, l, req]) => { if (req && (strict || k === 'operations') && !String(e[k] || '').trim()) err[k] = `${l} : champ obligatoire.`; });
  if (strict && LOC_REQUIRED.includes(e.type) && !String(e.localisation || '').trim()) err.localisation = 'Localisation : champ obligatoire.';
  if (e.lienAvis && !isHttpsLink(e.lienAvis)) err.lienAvis = 'Colle un lien qui commence par https:// (lien de partage Dropbox ou SharePoint).';
  return err;
}

/* Passages SST en retard : case P (prévu) ou R (replanifié) dans une semaine déjà terminée.
   Fenêtre : 12 derniers mois. Renvoie [{ name, code, key, week, start }] du plus ancien au plus récent. */
export function sstOverdue(plan, today = new Date()) {
  if (!plan || !Array.isArray(plan.ssts)) return [];
  const mon = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const from = new Date(mon); from.setFullYear(from.getFullYear() - 1);
  const starts = {};
  [mon.getFullYear() - 1, mon.getFullYear()].forEach((y) => weeksOfYear(y).forEach((w) => { starts[`${y}_S${w.num}`] = w.start; }));
  const out = [];
  Object.entries(plan.cells || {}).forEach(([k, code]) => {
    if (code !== 'P' && code !== 'R') return;
    const m = /^(\d+)_(\d{4}_S\d+)$/.exec(k);
    if (!m) return;
    const start = starts[m[2]];
    if (!start || start >= mon || start < from) return;
    const name = plan.ssts[+m[1]];
    if (name) out.push({ name, code, key: m[2], week: +m[2].split('_S')[1], start });
  });
  return out.sort((a, b) => a.start - b.start);
}

/* ---------- Devis (GS_Devis, export Sellsy) ---------- */
export const DEVIS_TYPES = ['Fonctionnement', 'Confort', 'Amélioration', 'Sécurité'];
const num = (v) => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };
/* Date SharePoint « 2023-04-02T22:00:00Z » = minuit à Paris : on garde le jour local, pas le jour UTC */
const spDay = (v) => { const t = String(v || ''); if (!t.includes('T')) return t.slice(0, 10); const d = new Date(t); return isNaN(d) ? t.slice(0, 10) : d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); };
export function devisFromSP(id, f) {
  return {
    // noms internes du modèle (Numero…) OU noms affichés d'une liste créée depuis Excel (field_1… relus par nom affiché)
    spId: id, id: f.Title || '', numero: f.Numero || f['Numéro'] || '', objet: f.Objet || '', statut: f.Statut || '',
    client: f.Client || f['Client/Prospect'] || '', date: spDay(f.DateDevis || f.Date),
    ht: num(f.MontantHT ?? f['Montant HT']), ttc: num(f.MontantTTC ?? f['Montant TTC']),
    site: String(f.Site || '').trim(), type: f.Typedevis || f['Type devis'] || '',
  };
}
/* Statut Sellsy -> famille : acc (accepté), fac (facturé), att (en attente client), ref (refusé/annulé/expiré), bro (brouillon) */
export function devisState(statut) {
  const s = String(statut).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/factur/.test(s)) return 'fac';
  if (/accept|sign|valid|commande/.test(s)) return 'acc';
  if (/refus|annul|expir|perdu/.test(s)) return 'ref';
  if (/brouillon/.test(s)) return 'bro';
  return 'att';
}
/* Suggestion de « Type devis » selon les règles de Joe (07/12/2026), dans l'ordre :
   Sécurité (prioritaire) > P2 (pas de type) > Remplacement = Fonctionnement > Amélioration (économie d'énergie) > Confort > Fonctionnement */
export function suggestDevisType(objet) {
  const s = String(objet).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const why = (type, r) => ({ type, why: r });
  if (/incendie|baes|coupe[- ]?feu|reserve|legionel|desenfum|extincteur|\bssi\b|sprinkl|\bria\b|colonne seche|alarme|evacuation|garde[- ]corps|ligne de vie|securite|eclairage de secours|cmsi|detection (incendie|gaz)/.test(s)) return why('Sécurité', 'organe de sécurité');
  if (/\bp2\b|contrat de maintenance|maintenance (annuelle|preventive) contractuelle/.test(s)) return why('', 'devis P2 : pas de type');
  if (/remplacement|remplacer/.test(s)) return why('Fonctionnement', 'remplacement');
  if (/\bled\b|relamping|detecteur(s)? de presence|variateur|\bgtb\b|\bgtc\b|calorifug|isolation|economie d.?energie|pompe a chaleur|horloge|regulation|free[- ]?cooling|recuperat/.test(s)) return why('Amélioration', "économie d'énergie");
  if (/pigeon|confort|embelliss|peinture|decorat|\bstore|location|amenagement|climatiseur d.?appoint/.test(s)) return why('Confort', 'confort sans économie');
  return why('Fonctionnement', 'réparation / maintenance');
}
