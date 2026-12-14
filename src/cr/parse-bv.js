/* Lecteur Bureau Veritas : « Liste récapitulative des observations issues de la vérification ». */
import { parseDateFr, obsRef } from './model.js';
import { after, clean, findIdx, joinFrags, sentenceCase } from './parse-util.js';

const NOISE = /^\f$|^\s*$|Rapport – V|Copyright BUREAU VERITAS/;
const SKIP = /^\s*(N° interne|Avis G[ée]n[ée]ral|Point vérifié|ÉQUIPEMENT|Périmètre vérifié|Les vérifications|récapitulative des observations|des observations issues|vérification\s*$)/;

export function parseBV(lines) {
  const warnings = [];
  const numRapport = after(lines, /Référence du rapport\s*:/);
  const dateVisite = parseDateFr(after(lines, /Intervention du/));
  const iTitle = findIdx(lines, /bon fonctionnement des installations/);
  const typeControle = iTitle >= 0 ? sentenceCase(lines[iTitle + 1]) : '';
  const nonSat = lines.some((l) => /Avis général\s*:\s*Non satisfaisant/i.test(l));

  const observations = [];
  const start = findIdx(lines, /^\s*Liste récapitulative\s*$/);
  if (start < 0) warnings.push('Liste récapitulative introuvable');
  let end = findIdx(lines, /^\s*Fiche n°\s*1\s{2,}/, start + 1);
  if (end < 0) end = lines.length;

  let col = 0, loc = '', left = [], right = [];
  for (let i = start + 1; start >= 0 && i < end; i++) {
    const l = lines[i];
    if (NOISE.test(l)) continue;
    const fiche = l.match(/Fiche N°\s*\d+\s*:/i);
    if (fiche) { loc = ''; left = []; right = []; continue; }
    const lm = l.match(/^\s*Localisation\s*:\s*(.*)$/);
    if (lm) { loc = clean(lm[1]).replace(/\s*>\s*/g, ' > '); continue; }
    if (/Point vérifié/.test(l)) { col = l.indexOf('Actions'); continue; }
    if (SKIP.test(l)) continue;
    if (/Code Obs\.\s*:/.test(l)) {
      const v = lines[i + 1] || '';
      const code = clean(v.slice(0, col));
      const d1 = parseDateFr(v.slice(col));
      const n = observations.length + 1;
      observations.push({
        n, codeObs: code || null, refObs: obsRef('BV', numRapport, n, code),
        localisation: loc, pointVerifie: joinFrags(left), constat: joinFrags(right), preconisation: '',
        datePremierSignalement: d1, dejaSignale: d1 && dateVisite ? d1 < dateVisite : null,
      });
      left = []; right = []; i++;
      continue;
    }
    left.push(clean(l.slice(0, col)));
    right.push(clean(l.slice(col)));
  }

  return {
    org: 'BV',
    nomRapport: after(lines, /Nom du site\s*:/),
    typeControle, numRapport, dateVisite,
    dateRapport: parseDateFr(after(lines, /Rédigé le\s*:/)),
    avisGeneral: nonSat ? 'Non satisfaisant' : 'Satisfaisant',
    prochaineVisite: null,
    observations, warnings,
  };
}
