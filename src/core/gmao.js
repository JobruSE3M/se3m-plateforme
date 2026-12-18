/* Envoi GMAO : exports NouvelAtrium (O.E.P., DI) et Sellsy (devis) -> listes SharePoint.
   Repris de l'outil du studio (outils/gmao_vers_sharepoint.py) : type reconnu par ses colonnes,
   clé = id (ou Id document), nouvelle ligne = création, ligne modifiée = mise à jour des seuls champs changés,
   ligne identique = rien. JAMAIS de suppression. « Type devis » n'est jamais écrasé par un import. */

const OEP = [
  ['id', 'Title', 'text'], ['Semaine \\ Année', 'Semaine', 'text'], ['Mainteneur(s)', 'Mainteneurs', 'note'],
  ['Etat', 'Etat', 'text'], ["Date de changement d'état éclaircie", 'DateEclaircie', 'date'],
  ["Date de changement d'état soleil", 'DateSoleil', 'date'], ["Famille d'équipements", 'Famille', 'text'],
  ['Ensembles fonctionnels', 'EnsembleFonctionnel', 'text'], ['Code équipement', 'CodeEquipement', 'text'],
  ['Libellé équipement', 'LibelleEquipement', 'text'], ['Ensemble immobilier', 'EnsembleImmobilier', 'text'],
  ['Localisation', 'Localisation', 'text'], ['Description équipement', 'DescriptionEquipement', 'note'],
  ['Liste des sous équipements', 'SousEquipements', 'note'], ['Temps standard prévu', 'TempsStandard', 'number'],
  ['Temps prévu', 'TempsPrevu', 'number'], ['Temps réel', 'TempsReel', 'number'],
  ['Date de réalisation', 'DateRealisation', 'date'], ['Code de la gamme', 'CodeGamme', 'text'],
  ['Nom de la gamme', 'NomGamme', 'text'], ['Corps de la gamme', 'CorpsGamme', 'note'], ['Commentaires', 'Commentaires', 'note'],
];
const DI = [
  ['id', 'Title', 'text'], ['Ensemble immobilier', 'EnsembleImmobilier', 'text'], ['Identifiant', 'Identifiant', 'number'],
  ['Référence', 'Reference', 'text'], ['Etat', 'Etat', 'text'], ['Priorité', 'Priorite', 'text'],
  ['Créé le', 'CreeLe', 'date'], ['Société', 'Societe', 'text'], ['Demandeur', 'Demandeur', 'text'],
  ['Localisation', 'Localisation', 'text'], ['Catégorie de motif', 'CategorieMotif', 'text'], ['Motif', 'Motif', 'text'],
  ['Destinataires', 'Destinataires', 'note'], ["Société de l'assigné", 'SocieteAssigne', 'text'],
  ['Assigné à', 'AssigneA', 'text'], ['Description', 'Description', 'note'],
  ['Temps alloué (réaction, hh:mm)', 'TempsAlloueReaction', 'number'],
  ['Temps alloué (acheminement, hh:mm)', 'TempsAlloueAcheminement', 'number'],
  ['Temps alloué (intervention, hh:mm)', 'TempsAlloueIntervention', 'number'],
  ['Temps alloué (différé, en heures)', 'TempsAlloueDiffere', 'number'],
  ['Temps observé (reaction, hh:mm)', 'TempsObserveReaction', 'number'],
  ['Temps observé (acheminement, hh:mm)', 'TempsObserveAcheminement', 'number'],
  ['Temps observé (intervention, hh:mm)', 'TempsObserveIntervention', 'number'],
  ['Temps observé (différé, en heures)', 'TempsObserveDiffere', 'number'],
  ["Durée d'intervention effective (hh:mm)", 'DureeInterventionEffective', 'number'],
  ['Commentaires', 'Commentaires', 'note'], ['Commentaires utilisateurs', 'CommentairesUtilisateurs', 'note'],
  ["Dernier changement d'état orage", 'DernierEtatOrage', 'date'],
  ["Dernier changement d'état pluvieux", 'DernierEtatPluvieux', 'date'],
  ["Dernier changement d'état éclaircie", 'DernierEtatEclaircie', 'date'],
  ["Dernier changement d'état soleil", 'DernierEtatSoleil', 'date'],
  ["Dernier changement d'état différé", 'DernierEtatDiffere', 'date'],
  ['Équipement', 'Equipement', 'text'], ['Sous-équipement', 'SousEquipement', 'text'],
  ['Correctif', 'Correctif', 'number'], ['Régime astreinte', 'RegimeAstreinte', 'number'],
  ['Qualité de l’intervention', 'QualiteIntervention', 'number'],
];
const DEVIS = [
  ['Id document', 'Title', 'text'], ['Numéro', 'Numero', 'text'], ['Id client/Id prospect', 'IdClient', 'text'],
  ['Objet', 'Objet', 'note'], ['Statut', 'Statut', 'text'], ['Client/Prospect', 'Client', 'text'],
  ['Date', 'DateDevis', 'date'], ['Montant HT', 'MontantHT', 'number'], ['Montant TTC', 'MontantTTC', 'number'],
  ['Montant TVA', 'MontantTVA', 'number'], ['Site', 'Site', 'text'], ['Type devis', 'Typedevis', 'text'],
];
export const GMAO_TYPES = {
  oep: { label: 'Entretiens planifiés (O.E.P.)', list: 'gmaoPrev', champs: OEP, key: 'id', signature: ['Code de la gamme', 'Code équipement'] },
  devis: { label: 'Devis (Sellsy)', list: 'devis', champs: DEVIS, key: 'Id document', signature: ['Id document', 'Montant HT'] },
  di: { label: "Demandes d'intervention (DI)", list: 'gmaoCorr', champs: DI, key: 'id', signature: ['Catégorie de motif', 'Créé le'] },
};
const PROTECTED = new Set(['Typedevis']); // classement de Joe : jamais écrasé par un import

export function detectKind(cols) {
  const c = new Set(cols.map((x) => String(x).trim()));
  return Object.keys(GMAO_TYPES).find((k) => GMAO_TYPES[k].signature.every((s) => c.has(s))) || null;
}

/* Feuille -> objets { en-tête: valeur } ; les nombres au format date deviennent { __d }, au format heure { __h } (heures) */
export function sheetRecords(XLSX, ws) {
  const ref = ws['!ref'];
  if (!ref) return [];
  const R = XLSX.utils.decode_range(ref);
  const head = [];
  for (let c = R.s.c; c <= R.e.c; c++) { const x = ws[XLSX.utils.encode_cell({ r: R.s.r, c })]; head.push(x ? String(x.v).trim() : ''); }
  const out = [];
  for (let r = R.s.r + 1; r <= R.e.r; r++) {
    const o = {}; let any = false;
    head.forEach((h, i) => {
      if (!h) return;
      const x = ws[XLSX.utils.encode_cell({ r, c: R.s.c + i })];
      if (!x || x.v == null || x.v === '') { o[h] = null; return; }
      any = true;
      const z = String(x.z || '');
      if (x.t === 'n' && /[yd]/i.test(z.replace(/"[^"]*"/g, ''))) o[h] = { __d: x.v };
      else if (x.t === 'n' && /h|\[h\]|:mm/i.test(z)) o[h] = { __h: x.v * 24 };
      else if (x.t === 'd') o[h] = x.v;
      else o[h] = x.v;
    });
    if (any) out.push(o);
  }
  return out;
}

const isEmpty = (v) => v == null || v === '' || (typeof v === 'number' && isNaN(v));
const pad = (n) => String(n).padStart(2, '0');
/* Date -> ISO UTC (heure de Paris supposée, comme le script : on passe par l'heure locale du navigateur) */
function toUtc(v) {
  if (isEmpty(v)) return null;
  let d = null;
  if (v && typeof v === 'object' && '__d' in v) v = v.__d;
  if (v && typeof v === 'object' && '__h' in v) return null;
  if (v instanceof Date) d = v;
  else if (typeof v === 'number') { const u = new Date(Math.round((v - 25569) * 864e5)); d = new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds()); }
  else {
    const t = String(v).trim(); let m;
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(t))) d = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    else { d = new Date(t); }
  }
  if (!d || isNaN(d)) return null;
  return d.toISOString().slice(0, 19) + 'Z';
}
/* Durée -> heures (nombre, « hh:mm », Date 1899) */
function toHours(v) {
  if (isEmpty(v)) return null;
  if (v instanceof Date) { const base = Date.UTC(1899, 11, 30); return Math.round(((v.getTime() - v.getTimezoneOffset() * 6e4 - base) / 36e5) * 1e4) / 1e4; }
  if (v && typeof v === 'object' && '__h' in v) return Math.round(v.__h * 1e4) / 1e4; // cellule au format heure
  if (v && typeof v === 'object' && '__d' in v) return Math.round((v.__d % 1) * 24 * 1e4) / 1e4;
  if (typeof v === 'number') return Math.round(v * 1e4) / 1e4; // nombre d'heures
  const m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(String(v).trim());
  if (m) return Math.round((+m[1] + +m[2] / 60 + +(m[3] || 0) / 3600) * 1e4) / 1e4;
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return isNaN(n) ? null : Math.round(n * 1e4) / 1e4;
}
const isDur = (src) => /Temps|Durée/.test(src);

/* Temps modifiable à la main par un admin. TIME_MARK = colonne « qui a saisi » : remplie, l'envoi GMAO ne touche plus au temps. */
export const TIME_FIELD = { di: 'DureeInterventionEffective', oep: 'TempsReel' };
export const TIME_MARK = 'TempsSaisi';
/* « 1:30 », « 1h30 », « 1,5 » -> heures ; vide -> null ; illisible -> undefined */
export function parseHours(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/h$/, '').replace('h', ':');
  if (!s) return null;
  if (!/^(\d+:[0-5]\d|\d+([.,]\d+)?)$/.test(s)) return undefined;
  return toHours(s);
}

/* Objets lus dans l'Excel -> lignes SharePoint (noms internes du modèle) */
export function toSpRows(kind, records) {
  const t = GMAO_TYPES[kind];
  const cols = records.length ? Object.keys(records[0]) : [];
  const missing = t.champs.map((c) => c[0]).filter((c) => !cols.includes(c));
  const warn = [];
  if (missing.includes(t.key)) return { rows: [], warn: [`colonne « ${t.key} » absente`], missing };
  if (missing.length) warn.push('colonnes absentes (ignorées) : ' + missing.join(', '));
  let trunc = 0;
  const rows = [];
  records.forEach((rec) => {
    const k = rec[t.key];
    if (isEmpty(k)) return;
    const f = {};
    t.champs.forEach(([src, name, typ]) => {
      if (!(src in rec)) return;
      const v = rec[src];
      if (name === 'Title') { f.Title = typeof v === 'number' ? String(Math.trunc(v)) : String(v).trim(); return; }
      if (isEmpty(v)) { f[name] = null; return; }
      if (typ === 'date') f[name] = toUtc(v);
      else if (typ === 'number') f[name] = isDur(src) ? (typeof v === 'number' && /hh:mm/.test(src) ? Math.round(v * 24 * 1e4) / 1e4 : toHours(v)) : (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : toHours(v));
      else {
        let x = v;
        if (x && typeof x === 'object' && '__d' in x) { const iso = toUtc(x); x = iso ? new Date(iso) : ''; }
        if (x && typeof x === 'object' && '__h' in x) { const h = x.__h; x = `${pad(Math.floor(h))}:${pad(Math.round((h % 1) * 60))}`; }
        let s = String(x instanceof Date ? `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` : x).trim();
        if (typ === 'text' && s.length > 255) { s = s.slice(0, 255); trunc++; }
        f[name] = s || null;
      }
    });
    rows.push(f);
  });
  if (trunc) warn.push(`${trunc} texte(s) coupé(s) à 255 caractères`);
  return { rows, warn, missing };
}

const normV = (v, typ) => {
  if (v == null || v === '') return null;
  if (typ === 'number') { const n = Number(v); return isNaN(n) ? null : Math.round(n * 1e4) / 1e4; }
  if (typ === 'date') return String(v).slice(0, 19).replace('Z', '');
  return String(v).trim();
};

/* Comparaison avec la liste : existing = [{ id, fields }] ; internal = nom modèle -> nom interne réel */
export function diffRows(kind, rows, existing, internal = null) {
  const t = GMAO_TYPES[kind];
  const typ = Object.fromEntries(t.champs.map(([, n, ty]) => [n, ty]));
  const I = (n) => (internal ? internal[n] : n);
  const byKey = new Map(existing.map((i) => [String(i.fields.Title), i]));
  const creates = [], updates = [];
  let same = 0, dupFile = 0;
  const seen = new Set();
  rows.forEach((r) => {
    if (seen.has(r.Title)) { dupFile++; return; }
    seen.add(r.Title);
    const usable = Object.keys(r).filter((n) => I(n));
    const ex = byKey.get(String(r.Title));
    if (!ex) {
      const fields = {};
      usable.forEach((n) => { if (r[n] != null) fields[I(n)] = r[n]; });
      creates.push({ key: r.Title, fields });
      return;
    }
    const patch = {};
    usable.forEach((n) => {
      if (n === 'Title') return;
      if (PROTECTED.has(n)) return;
      if (n === TIME_FIELD[kind] && I(TIME_MARK) && normV(ex.fields[I(TIME_MARK)], 'text') !== null) return; // saisi à la main
      if (normV(r[n], typ[n]) !== normV(ex.fields[I(n)], typ[n])) patch[I(n)] = r[n];
    });
    if (Object.keys(patch).length) updates.push({ key: r.Title, id: ex.id, fields: patch });
    else same++;
  });
  return { creates, updates, same, dupFile };
}

/* Noms internes réels : par nom, puis par nom affiché, puis par en-tête de l'export (liste créée par import Excel) */
export function resolveColumns(kind, cols) {
  const t = GMAO_TYPES[kind];
  const byName = new Set(cols.map((c) => c.name));
  const byDisp = Object.fromEntries(cols.map((c) => [String(c.displayName || '').trim().toLowerCase(), c.name]));
  const internal = {}, missing = [];
  t.champs.forEach(([src, n]) => {
    if (byName.has(n)) internal[n] = n;
    else if (byDisp[n.toLowerCase()]) internal[n] = byDisp[n.toLowerCase()];
    else if (byDisp[src.toLowerCase()]) internal[n] = byDisp[src.toLowerCase()];
    else missing.push(n);
  });
  internal.Title = 'Title';
  const mark = cols.find((c) => c.name === TIME_MARK || String(c.displayName || '').trim() === TIME_MARK);
  if (mark) internal[TIME_MARK] = mark.name;
  return { internal, missing: missing.filter((m) => m !== 'Title') };
}
