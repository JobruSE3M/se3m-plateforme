/* Lecteur des exports Excel BV Link (« Liste des observations et réserves »).
   Une intervention (colonne « N° intervention ») = un rapport. Les lignes « KO - Doublon » sont écartées.
   Une date de levée = observation traitée (statut « Levé »). */
import { obsRef, parseDateFr } from './model.js';
import { clean } from './parse-util.js';

const COLONNES_REQUISES = ['N° intervention', 'Observation ID', 'Sujet', 'Date'];
const TRAITEMENTS_ECARTES = ['KO - Doublon'];

export function isBvLinkHeaders(headers) {
  return COLONNES_REQUISES.every((h) => headers.includes(h));
}

/* Date Excel (nombre de jours) ou date JS ou texte -> YYYY-MM-DD. Un export BV Link stocke 23 h 59 la veille : on arrondit au jour. */
export function isoDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10);
  if (v instanceof Date) {
    const d = new Date(v.getTime() + 12 * 3600e3);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return parseDateFr(v);
}

const valeurFrequente = (vals) => {
  const cnt = new Map();
  for (const v of vals) if (v) cnt.set(v, (cnt.get(v) || 0) + 1);
  let best = '', n = 0;
  for (const [v, c] of cnt) if (c > n) { best = v; n = c; }
  return best;
};

function construireRapport(num, lignes) {
  const warnings = [];
  const domaines = new Set(lignes.map((r) => clean(r['Domaine'])).filter(Boolean));
  if (domaines.size > 1) warnings.push(`Plusieurs domaines dans l'intervention ${num} : ${[...domaines].join(', ')}`);
  const dates = lignes.map((r) => isoDate(r['Date'])).filter(Boolean).sort();
  const dateVisite = dates.length ? dates[dates.length - 1] : null;

  const observations = lignes.map((r, i) => {
    const n = i + 1;
    const codeObs = clean(r['Observation ID']) || null;
    const levee = isoDate(r['Levée observation']);
    return {
      n, codeObs, refObs: obsRef('BV', num, n, codeObs),
      localisation: clean(r['Equipement']), pointVerifie: clean(r['Sujet']),
      constat: clean(r['Commentaire']), preconisation: clean(r['Détails']),
      datePremierSignalement: isoDate(r['Date première émission']),
      dejaSignale: null,
      statut: levee ? 'Levé' : 'Ouvert', dateLevee: levee || '',
    };
  });

  return {
    org: 'BV',
    nomRapport: valeurFrequente(lignes.map((r) => clean(r['Site']))),
    typeControle: valeurFrequente([...domaines]),
    numRapport: num, dateVisite, dateRapport: null, avisGeneral: '', prochaineVisite: null,
    observations, warnings,
  };
}

/* Lignes (objets par en-tête) -> { reports, skipped } */
export function parseBvLinkRows(rows) {
  const groupes = new Map();
  let skipped = 0;
  for (const r of rows) {
    const num = clean(r['N° intervention']);
    if (!num || !clean(r['Sujet']) || TRAITEMENTS_ECARTES.includes(clean(r['Traitement']))) { skipped++; continue; }
    if (!groupes.has(num)) groupes.set(num, []);
    groupes.get(num).push(r);
  }
  const reports = [...groupes].map(([num, lignes]) => construireRapport(num, lignes));
  return { reports, skipped };
}
