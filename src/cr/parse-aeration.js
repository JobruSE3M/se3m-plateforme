/* Lecteur des rapports Qualiconsult « Vérifications réglementaires AALT » (aération et assainissement des locaux de travail).
   Pas de codes observation : les points non satisfaisants (NS) sont relevés dans les fiches de vérification,
   en fin de ligne (« ... NS »), sous le nom de la fiche (« BUREAUX ZONE NORD ... CTA 02 »). */
import { parseDateFr, obsRef } from './model.js';
import { after, clean } from './parse-util.js';

export const isAerationLayout = (lines) =>
  lines.some((l) => /Vérifications réglementaires AALT|aération et assainissement des locaux de travail/i.test(l)) &&
  lines.some((l) => /FICHES DE VERIFICATION/.test(l));

/* En-tête de fiche : « BUREAUX ZONE SUD ....... CTA 01 » ou « CTA BUREAUX COTE NORD ....... CTA NORD ». */
const FICHE = /^\s{5,}([A-ZÉÈÀÇ][^\s].*?)\s{3,}(CTA[A-Z0-9 ]*?)\s*$/;
const DEBIT = /^(Soufflage|Reprise|Air neuf|Débit)/i;
const NS_END = /^\s*(.*?\S)\s+NS\s*$/;

export function parseAeration(lines) {
  const joined = lines.join('\n');
  const numRapport = clean((joined.match(/A\s?ffaire N°\s*:?\s*(\d+)/) || [])[1] || '')
    + (joined.match(/Réf\.\s*:\s*(DB\d+)/) ? ' / réf. ' + joined.match(/Réf\.\s*:\s*(DB\d+)/)[1] : '');
  const nomRapport = clean(after(lines, /Maître d'ouvrage \/ Chef d’établissement\s*:/));
  const dateRapport = parseDateFr(after(lines, /Diffusion du rapport\s*:/));
  const dateVisite = parseDateFr((joined.match(/Mission:[^\n]*?Date\s*:\s*(\d{2}\/\d{2}\/\d{4})/) || [])[1]);

  const observations = [];
  let fiche = '', page = null;
  for (const l of lines) {
    const pg = l.match(/Page\s*:\s*(\d+)\/\d+/);
    if (pg) { page = Number(pg[1]); continue; }
    const f = l.match(FICHE);
    if (f) { fiche = clean(`${f[1]} (${f[2].replace(/\s+/g, ' ')})`); continue; }
    const m = l.match(NS_END);
    if (!m || !fiche) continue;
    const constat = clean(m[1]);
    // Soufflage et reprise d'une même fiche = un seul point « Débit de l'installation ».
    const prev = observations[observations.length - 1];
    if (prev && prev.pointVerifie === fiche && DEBIT.test(constat) && DEBIT.test(prev.constat)) {
      prev.constat = `${prev.constat} ; ${constat}`;
      continue;
    }
    observations.push({
      n: observations.length + 1, codeObs: null, refObs: obsRef('Qualiconsult', numRapport, observations.length + 1), localisation: fiche, pointVerifie: fiche,
      constat, preconisation: '', datePremierSignalement: null, dejaSignale: null, page,
    });
  }

  return {
    org: 'Qualiconsult', nomRapport, typeControle: 'Aération et assainissement des locaux de travail (AALT)',
    numRapport, dateVisite, dateRapport, avisGeneral: null, prochaineVisite: null,
    observations, warnings: [],
  };
}
