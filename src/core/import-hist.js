/* Import d'un ancien historique d'événements -> GS_Entries (repris du studio, web/historique.js).
   AJOUT seulement, Title = hist_<hash(date|client|type|opérations)> : un réimport ne crée pas de doublon. */
export const H_TYPES = ['Fait marquant', 'Information', 'Astreinte', 'Sous-traitant'];
export const H_FIELDS = [ // [nom SharePoint, libellé, sorte, alias]
  ['DateDebut', 'Date début', 'date', ['date debut', 'date de debut', 'date d appel', 'date d intervention', 'date', 'datedebut']],
  ['DateFin', 'Date fin', 'date', ['date fin', 'date de fin', 'datefin']],
  ['Client', 'Client', 'client', ['client', 'site', 'client site']],
  ['Localisation', 'Localisation', 'text', ['localisation', 'batiment', 'lieu', 'emplacement']],
  ['EntryType', 'Type', 'type', ['type', 'information fait marquant', 'fait marquant information', 'entrytype', 'type d evenement', 'source']],
  ['Operations', 'Opérations', 'text', ['operations', 'operation', 'symptome', 'nature des travaux', 'objet', 'description']],
  ['Actions', 'Actions', 'text', ['actions', 'actions menees', 'compte rendu', 'descriptif des actions menees', 'action']],
  ['Commentaire', 'Commentaire', 'text', ['commentaire', 'commentaires', 'remarque', 'remarques']],
  ['Impact', 'Impact énergétique (Oui/Non)', 'impact', ['impact', 'impact energetique']],
  ['CRI', 'N° CRI', 'text', ['cri', 'n cri', 'numero cri', 'no cri']],
  ['Intervenant', 'Intervenant', 'text', ['intervenant', 'technicien']],
  ['LotTechnique', 'Lot technique', 'text', ['lot tech', 'lot technique', 'lottechnique']],
  ['HeureAppel', "Heure d'appel", 'time', ['h appel', 'heure d appel', 'heureappel', 'heure appel']],
  ['HeureArrivee', "Heure d'arrivée", 'time', ['h arrivee', 'heure d arrivee', 'heurearrivee', 'heure arrivee']],
  ['HeureDepart', 'Heure de départ', 'time', ['h depart', 'heure de depart', 'heuredepart', 'heure depart']],
  ['Societe', 'Société', 'text', ['societe', 'nom de la societe', 'entreprise', 'sous traitant']],
  ['Lot', 'Lot (sous-traitant)', 'text', ['lot st', 'lot', 'lot sous traitant']],
  ['UserId', 'Utilisateur (auteur)', 'text', ['utilisateur', 'userid', 'auteur']],
  ['_Batiment', 'Bâtiment / secteur (devant la localisation)', 'text', ['secteur', 'batiment', 'bat', 'zone', 'immeuble', 'site batiment']],
];
export const HF = Object.fromEntries(H_FIELDS.map((f) => [f[0], f]));
const OUT = ['Title', ...H_FIELDS.map((f) => f[0]).filter((k) => !k.startsWith('_'))];
/* Ajoute un bâtiment devant la localisation (sauf s'il y est déjà) */
export const withBat = (bat, loc) => { bat = String(bat || '').trim(); loc = String(loc || '').trim(); return !bat ? loc : !loc ? bat : hnorm(loc).includes(hnorm(bat)) ? loc : `${bat} – ${loc}`; };
export const hnorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const pad = (n) => String(n).padStart(2, '0');
const empty = (v) => v == null || (typeof v === 'string' && v.trim() === '');

function serialParts(x) {
  const d = new Date(Math.round((x - 25569) * 86400) * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes() };
}
function valid(y, mo, d) {
  const x = new Date(Date.UTC(y, mo - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : null;
}
export function toDate(v) { // jour en premier pour les textes : 05/03/2024 = 5 mars
  if (empty(v)) return null;
  if (v instanceof Date) return isNaN(v) ? null : `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  if (typeof v === 'number') { if (v < 20000 || v > 80000) return null; const p = serialParts(v); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; }
  const t = String(v).trim(); let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) return valid(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(t))) { let y = +m[3]; if (y < 100) y += 2000; return valid(y, +m[2], +m[1]); }
  if (/^\d+([.,]\d+)?$/.test(t)) return toDate(Number(t.replace(',', '.')));
  return null;
}
export function toTime(v) {
  if (empty(v)) return null;
  if (v instanceof Date) return `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  if (typeof v === 'number') { const p = serialParts(v % 1); return `${pad(p.H)}:${pad(p.M)}`; }
  const t = String(v).trim().toLowerCase(); let m;
  if ((m = /(\d{1,2})\s*[:h]\s*(\d{2})?/.exec(t)) && +m[1] < 24) return `${pad(+m[1])}:${pad(+(m[2] || 0))}`;
  if (/^\d+([.,]\d+)?$/.test(t)) return toTime(Number(t.replace(',', '.')));
  return null;
}
export const toImpact = (v) => (/^(oui|o|yes|y|x|1|true|vrai)$/.test(hnorm(v)) ? 'Oui' : 'Non');
export function autoType(v) {
  const t = hnorm(v);
  if (!t) return null;
  if (/^(fait marquant|fm|faits marquants)/.test(t)) return 'Fait marquant';
  if (/^info/.test(t)) return 'Information';
  if (/^astreinte/.test(t)) return 'Astreinte';
  if (/^(sous traitant|st|sous traitance)/.test(t)) return 'Sous-traitant';
  return null;
}
export function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
/* sigOf = début du texte : donne l'identifiant des lignes déjà importées, ne pas changer. fullSig = texte entier : vrai doublon */
export const fullSig = (r) => [String(r.DateDebut || '').slice(0, 10), hnorm(r.Client), hnorm(r.EntryType), hnorm(r.Operations)].join('|');
export const sigOf = (r) => [String(r.DateDebut || '').slice(0, 10), hnorm(r.Client), hnorm(r.EntryType), hnorm(r.Operations).slice(0, 120)].join('|');

export function headerRow(rows) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) if ((rows[i] || []).filter((c) => typeof c === 'string' && c.trim()).length >= 3) return i;
  return 0;
}
/* Correspondance automatique colonnes -> champs + type par défaut */
export function guessMap(cols) {
  const map = {}, used = new Set();
  cols.forEach((c) => { const n = hnorm(c), hit = H_FIELDS.find((f) => !used.has(f[0]) && f[3].includes(n)); if (hit) { map[c] = hit[0]; used.add(hit[0]); } });
  const has = (a) => cols.some((c) => a.includes(hnorm(c)));
  const defType = has(['heure d appel', 'h appel', 'symptome']) ? 'Astreinte' : has(['nom de la societe', 'nature des travaux']) ? 'Sous-traitant' : 'Fait marquant';
  return { map, defType, defClient: '', copyEnd: true, valType: {}, valClient: {}, valBat: {} };
}

/* S = { cols, rows, hdr, map, defType, defClient, copyEnd, valType, valClient } ; sp = { clients, existing } */
export function convertHist(S, sp) {
  const clients = sp ? sp.clients : null, cl = clients && Object.fromEntries(clients.map((c) => [hnorm(c), c]));
  const exist = new Map(), existT = new Map();
  (sp ? sp.existing : []).forEach((e) => { exist.set(fullSig(e), e); existT.set(String(e.Title), e); });
  const res = { ok: [], upd: [], locDiff: 0, bad: [], dupFile: 0, dupSp: 0, near: [], warn: { ops: 0, endBefore: 0, clientUnknown: 0 }, typeVals: {}, clientVals: {} };
  const seen = new Set(), titles = new Set();
  const shortSp = new Map((sp ? sp.existing : []).map((e) => [sigOf(e), e]));
  const srcOf = (field) => S.cols.filter((c) => S.map[c] === field);
  S.rows.forEach((row, i) => {
    if (row.every(empty)) return;
    const get = (c) => row[S.cols.indexOf(c)];
    const r = {};
    H_FIELDS.forEach(([name, , kind]) => {
      const cs = srcOf(name); if (!cs.length) return;
      const vals = cs.map(get).filter((v) => !empty(v));
      if (!vals.length) return;
      if (kind === 'date') { r[name] = toDate(vals[0]); if (!r[name]) r['_bad' + name] = String(vals[0]); }
      else if (kind === 'time') r[name] = toTime(vals[0]);
      else if (kind === 'impact') r[name] = toImpact(vals[0]);
      else r[name] = vals.map((v) => (v instanceof Date ? toDate(v) : String(v).trim())).join('\n');
    });
    if (r._Batiment) r.Localisation = withBat(r._Batiment, r.Localisation);
    const rawT = r.EntryType;
    if (rawT != null) { res.typeVals[rawT] = (res.typeVals[rawT] || 0) + 1; r.EntryType = S.valType[rawT] || autoType(rawT) || S.defType; }
    else r.EntryType = S.defType;
    const rawC = r.Client != null ? r.Client : S.defClient;
    if (rawC) {
      res.clientVals[rawC] = (res.clientVals[rawC] || 0) + 1;
      r.Client = S.valClient[rawC] || (cl && cl[hnorm(rawC)]) || rawC;
      if (clients && !clients.includes(r.Client)) res.warn.clientUnknown++;
      const bat = S.valBat && String(S.valBat[rawC] || '').trim();
      if (bat) r.Localisation = withBat(bat, r.Localisation);
    }
    if (!r.DateFin && S.copyEnd) r.DateFin = r.DateDebut;
    if (r.Impact == null) r.Impact = 'Non';
    if (!r.UserId) r.UserId = 'Import historique';
    const line = i + S.hdr + 2;
    if (!r.DateDebut) { res.bad.push({ line, why: r._badDateDebut ? `date début illisible (« ${r._badDateDebut} »)` : 'date début vide' }); return; }
    if (!r.Client) { res.bad.push({ line, why: 'client vide (choisis un client par défaut ou une colonne)' }); return; }
    if (!r.Operations) res.warn.ops++;
    if (r.DateFin && r.DateFin < r.DateDebut) res.warn.endBefore++;
    const sig = fullSig(r), short = sigOf(r); r.Title = 'hist_' + hash(short);
    if (seen.has(sig)) { res.dupFile++; return; }
    seen.add(sig);
    const same = exist.get(sig), close = same || existT.get(r.Title) || shortSp.get(short);
    if (close) {
      res.dupSp++;
      if (!same) { res.near.push(line); return; } // même début de texte seulement : signalé, à vérifier à la main
      /* Ligne déjà dans SharePoint : on propose seulement de COMPLÉTER sa localisation
         (vide, ou contenue dans la nouvelle, ex. « Hazay » -> « ALEGESSEC – Hazay »). Jamais d'écrasement d'une autre valeur. */
      const e = same;
      const to = String(r.Localisation || '').trim(), from = String((e && e.Localisation) || '').trim();
      if (e && e.spId && to && hnorm(to) !== hnorm(from)) {
        if (!from || hnorm(to).includes(hnorm(from))) res.upd.push({ spId: e.spId, client: r.Client, line, from, to, ops: r.Operations || '' });
        else res.locDiff++;
      }
      return;
    }
    if (titles.has(r.Title)) r.Title = 'hist_' + hash(sig); // même début, texte différent dans le fichier : deux événements
    titles.add(r.Title);
    OUT.forEach((k) => { if (r[k] == null) delete r[k]; });
    Object.keys(r).forEach((k) => { if (k.startsWith('_')) delete r[k]; });
    r._line = line; res.ok.push(r);
  });
  return res;
}

/* Noms des colonnes d'une feuille : largeur de la ligne la plus longue (toutes les lignes), noms vides ou en double rendus uniques */
export function sheetColumns(all, hdr) {
  const hd = all[hdr] || [];
  const width = all.slice(hdr + 1).reduce((w, r) => Math.max(w, r.length), hd.length);
  const names = {};
  return Array.from({ length: width }, (_, i) => { let n = String(hd[i] == null || hd[i] === '' ? 'Colonne ' + (i + 1) : hd[i]).trim(); if (names[n]) n += ' (' + (++names[n]) + ')'; else names[n] = 1; return n; });
}
