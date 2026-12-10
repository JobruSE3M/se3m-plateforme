/* Cohérence SST : rapproche le Planning SST d'un site et les événements saisis (GS_Entries).
   Règles validées par Joe (10/12/2026) :
   - même site, même semaine à ±tol (1 par défaut) ;
   - événement « Sous-traitant » dont la société est dans le nom de la ligne = correspondance sûre ;
   - « Fait marquant » / « Information » dont le texte cite la société ou la prestation = à reclasser ;
   - lignes « … - SE3M » : faites en interne, affichées pour le client (RM), jamais de correction ni d'avis ;
   - prestations continues (6 semaines de suite ou plus) : hors retards. */
import { sstWeekKey } from './lists.js';

export const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s) => norm(s).replace(/ /g, '');

/* Mots trop courants pour identifier une prestation */
const GENERIC = new Set(['groupe', 'maintenance', 'controle', 'verification', 'entretien', 'passage', 'traitement', 'installation', 'installations', 'moyen', 'moyens', 'secours', 'societe', 'prestation', 'automatique', 'automatiques', 'interieure', 'parking', 'bureau', 'veritas', 'qualiconsult', 'socotec', 'apave']);
/* Synonymes utiles sur le terrain */
const ALIAS = [
  [/groupe electrogene/, ['\\bge\\b', 'electrogene']],
  [/nacelle|levage|elevat/, ['nacelle', 'levage', 'elevat']],
  [/porte/, ['porte']],
  [/hotte/, ['hotte']],
  [/analyse d eau/, ['analyse d eau', 'legionel', 'potabilite']],
  [/colonne/, ['colonne']],
  [/extincteur/, ['extincteur']],
  [/desenfumage/, ['desenfumage']],
  [/onduleur/, ['onduleur']],
  [/adoucisseur/, ['adoucisseur']],
];

export const isSe3m = (name) => /(^|[^a-z])se3m([^a-z]|$)/.test(norm(name));

/* Société(s) et mots-clés d'une ligne du planning « Prestation - Société » (l'ordre varie selon les sites) */
export function rowProfile(name) {
  const parts = String(name).split(/\s+-\s+|\s*\(\s*|\s*\)\s*/).map(norm).filter(Boolean);
  const n = norm(name);
  const words = new Set(n.split(' ').filter((w) => w.length >= 5 && !GENERIC.has(w)));
  const pats = [...words].map((w) => w);
  ALIAS.forEach(([re, al]) => { if (re.test(n)) pats.push(...al); });
  return { name, parts, pats: [...new Set(pats)].map((p) => new RegExp(p.startsWith('\\b') ? p : p.replace(/ /g, '\\s?'))), se3m: isSe3m(name) };
}

/* L'événement Sous-traitant correspond-il à cette ligne ? (société contenue, espaces ignorés) */
export function sameCompany(prof, societe) {
  const s = compact(societe);
  if (s.length < 2) return false;
  return prof.parts.some((p) => { const c = p.replace(/ /g, ''); return c.length >= 2 && (c.includes(s) || s.includes(c)); });
}

/* Le texte d'un fait marquant cite-t-il la ligne ? (société, prestation ou synonyme) */
export function textCites(prof, e) {
  const t = norm([e.operations, e.actions, e.commentaire, e.societe].join(' '));
  const tc = t.replace(/ /g, '');
  const comp = prof.parts.filter((p) => !GENERIC.has(p) && p.replace(/ /g, '').length >= 3);
  if (comp.some((p) => { const c = p.replace(/ /g, ''); return c.length >= 5 ? tc.includes(c) : new RegExp(`\\b${p}\\b`).test(t); })) return true;
  return prof.pats.some((re) => re.test(t));
}

const keysAround = (iso, tol) => {
  const [y, m, d] = iso.split('-').map(Number);
  const out = [];
  for (let k = -tol; k <= tol; k++) out.push(sstWeekKey(new Date(y, m - 1, d + 7 * k)));
  return out;
};

/* Lundi d'une clé « YYYY_Sn » (année du lundi, semaine ISO du lundi) */
export function mondayOfKey(key) {
  const [y, n] = key.split('_S').map(Number);
  const jan4 = new Date(y, 0, 4);
  const mon = new Date(y, 0, 4 - ((jan4.getDay() + 6) % 7) + 7 * (n - 1));
  if (mon.getFullYear() !== y && n === 1) mon.setDate(mon.getDate() + 7);
  return mon;
}
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* Plus longue suite de semaines consécutives renseignées sur une ligne */
function longestRun(keys) {
  const t = keys.map((k) => Math.round(mondayOfKey(k).getTime() / 6048e5)).sort((a, b) => a - b);
  let best = 0, run = 0;
  t.forEach((x, i) => { run = i && x === t[i - 1] + 1 ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}

/**
 * @returns {{ items: Array, counts: Object, from: string }}
 * item.status : ok | reclass | missing | toF | late | noCell | noRow | avis | se3m
 */
export function sstCoherence({ plan, entries, site, today = new Date(), tol = 1, from = null }) {
  const P = plan && Array.isArray(plan.ssts) ? plan : { ssts: [], cells: {} };
  const E = (entries || []).filter((e) => e.client === site && e.dateDebut);
  const start = from || (E.length ? E.map((e) => e.dateDebut).sort()[0] : `${today.getFullYear()}-01-01`);
  const curKey = sstWeekKey(today);
  const curMon = mondayOfKey(curKey).getTime();
  const profs = P.ssts.map(rowProfile);
  const cellsByRow = profs.map(() => []);
  Object.entries(P.cells || {}).forEach(([k, code]) => {
    const i = Number(k.split('_')[0]);
    const key = k.slice(k.indexOf('_') + 1);
    if (cellsByRow[i] && code) cellsByRow[i].push({ key, code });
  });
  const continuous = cellsByRow.map((c) => longestRun(c.map((x) => x.key)) >= 6);

  const items = [];
  const usedEntries = new Set();
  const sst = E.filter((e) => e.type === 'Sous-traitant');
  const others = E.filter((e) => e.type === 'Fait marquant' || e.type === 'Information');

  // Lignes possibles d'un passage : par société ; si plusieurs lignes ont la même société, on garde
  // celles dont le lot ou le texte cite la prestation (quand il y en a)
  const rowsOf = new Map();
  sst.forEach((e) => {
    const idx = profs.map((p, i) => (sameCompany(p, e.societe) ? i : -1)).filter((i) => i >= 0);
    const lot = norm(e.lot);
    const nar = idx.length > 1 ? idx.filter((i) => (lot && norm(profs[i].name).includes(lot)) || textCites({ ...profs[i], parts: [] }, e)) : idx;
    rowsOf.set(e, nar.length ? nar : idx);
  });

  cellsByRow.forEach((cells, i) => {
    const prof = profs[i];
    cells.forEach(({ key, code }) => {
      const mon = mondayOfKey(key);
      if (isoOf(mon) < start.slice(0, 10) && isoOf(new Date(mon.getTime() + 6 * 864e5)) < start.slice(0, 10)) return;
      if (mon.getTime() > curMon) return; // à venir
      const past = mon.getTime() < curMon;
      const near = (e) => keysAround(e.dateDebut, tol).includes(key);
      const strong = sst.filter((e) => near(e) && rowsOf.get(e).includes(i));
      const weak = strong.length ? [] : others.filter((e) => near(e) && textCites(prof, e));
      strong.forEach((e) => usedEntries.add(e));
      weak.forEach((e) => usedEntries.add(e));
      const base = { row: prof.name, rowIndex: i, key, week: Number(key.split('_S')[1]), monday: isoOf(mon), code, se3m: prof.se3m, continuous: continuous[i] };
      if (prof.se3m) { items.push({ ...base, status: 'se3m', entry: strong[0] || weak[0] || null }); return; }
      if (code === 'F') {
        if (strong.length) {
          strong.forEach((e) => items.push({ ...base, status: e.avisRecu === 'Oui' || e.lienAvis ? 'ok' : 'avis', entry: e }));
        } else if (weak.length) weak.forEach((e) => items.push({ ...base, status: 'reclass', entry: e }));
        else if (!continuous[i]) items.push({ ...base, status: 'missing', entry: null });
      } else if ((code === 'P' || code === 'R') && past) {
        const e = strong[0] || weak[0];
        if (e) items.push({ ...base, status: 'toF', entry: e, weakMatch: !strong.length });
        else if (!continuous[i]) items.push({ ...base, status: 'late', entry: null });
      }
    });
  });

  // Passages Sous-traitant saisis sans case au planning (dans la période)
  sst.filter((e) => !usedEntries.has(e) && e.dateDebut >= start.slice(0, 10)).forEach((e) => {
    const key = sstWeekKey(new Date(...e.dateDebut.split('-').map((x, j) => Number(x) - (j === 1 ? 1 : 0))));
    const i = rowsOf.get(e).length ? rowsOf.get(e)[0] : -1;
    const base = { key, week: Number(key.split('_S')[1]), monday: isoOf(mondayOfKey(key)), entry: e, code: '' };
    if (i === -1) items.push({ ...base, row: '', rowIndex: -1, status: 'noRow' });
    else if (profs[i].se3m) items.push({ ...base, row: profs[i].name, rowIndex: i, status: 'se3m', se3m: true });
    else items.push({ ...base, row: profs[i].name, rowIndex: i, status: 'noCell' });
  });

  items.sort((a, b) => b.monday.localeCompare(a.monday) || a.row.localeCompare(b.row));
  const counts = items.reduce((c, x) => ((c[x.status] = (c[x.status] || 0) + 1), c), {});
  return { items, counts, from: start.slice(0, 10) };
}
