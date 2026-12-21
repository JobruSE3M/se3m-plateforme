/* Contrôles réglementaires : clés, dates, périodicités et états calculés (jamais stockés). */
export const ORGS = { BV: 'Bureau Veritas', Socotec: 'Socotec', Qualiconsult: 'Qualiconsult' };
export const STATUTS = ['Ouvert', 'En cours', 'Levé'];

export function normText(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export const rapportKey = (org, num) => `${org}|${num}`;
export const obsRef = (org, num, n, codeObs) => codeObs || `${org}-${num}-${String(n).padStart(2, '0')}`;

/* 20/05/2026, 21/4/2026, 03/09/26 -> YYYY-MM-DD */
export function parseDateFr(s) {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{2}(?:\d{2})?)/);
  if (!m) return null;
  const y = m[3].length === 2 ? '20' + m[3] : m[3];
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/* Périodicités validées par Joe (09/12/2026), en mois */
const PERIODS = [[/gaz/, 12], [/chauff/, 12], [/electri|q18/, 12], [/incendie|ssi|secours/, 12], [/levage|nacelle|elevateur/, 6]];
export function defaultPeriodicite(type) {
  const t = normText(type);
  const p = PERIODS.find(([re]) => re.test(t));
  return p ? p[1] : null;
}

export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, last));
  return dt.toISOString().slice(0, 10);
}

export function prochaineVisite(r) {
  if (r.prochaineVisite) return r.prochaineVisite;
  const p = r.periodiciteMois || defaultPeriodicite(r.typeControle);
  return r.dateVisite && p ? addMonths(r.dateVisite, p) : null;
}

export function etatRapport(r, obs) {
  const mine = obs.filter((o) => o.rapportKey === r.key);
  // réserves annoncées mais absentes de la liste (import coupé, observations non lues) : jamais « Conforme »
  if (!mine.length) return r.nbObs > 0 || r.avisGeneral === 'Non satisfaisant' ? 'À traiter' : 'Conforme';
  if (mine.every((o) => o.statut === 'Levé')) return 'Soldé';
  if (mine.some((o) => o.statut === 'En cours' || (o.statut !== 'Levé' && o.devisRef))) return 'En cours';
  return 'À traiter';
}

const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export function etatEcheance(r, all, today) {
  const newer = all.some((x) => x !== r && x.client === r.client && x.typeControle === r.typeControle && (x.dateVisite || '') > (r.dateVisite || ''));
  if (newer) return 'À jour';
  const pv = prochaineVisite(r);
  if (!pv) return 'À jour';
  const d = days(today, pv);
  if (d < 0) return 'En retard';
  return d <= 60 ? 'À planifier' : 'À jour';
}
