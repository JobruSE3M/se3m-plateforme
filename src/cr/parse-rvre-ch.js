/* Lecteur des RVRE CH Qualiconsult (installations de chauffage, ventilation, climatisation, en ERP/IGH).
   La « Synthèse des observations » liste chaque point : « N°  Référence  AVIS  texte ». Les points NS sont des observations. */
import { parseDateFr, obsRef } from './model.js';
import { after, clean, findIdx } from './parse-util.js';

// Deux variantes : « RVRE CH » seul sur une ligne (CTA 2025), ou « Rapport QCE-RVRE CH-GZ IGH » (VRECH, IGH).
export const isRvreChLayout = (lines) =>
  lines.some((l) => /^\s*RVRE CH\s*$/.test(l) || /RVRE CH-GZ IGH|installations CH dans\s+les IGH/i.test(l)) &&
  lines.some((l) => /synth[èe]se des observations/i.test(l));

const ITEM = /^\s*(\d{1,2})\s+(§\S+)\s+(NS|S|SO|NV)\s*(.*)$/;
const HEAD = /^\s*[A-ZÉÈÀÇ’' ,()\/-]{12,}\s*$/;
const STOP = /^\s*\d+\.\s*[A-ZÉ]/;

export function parseRvreCh(lines) {
  const joined = lines.join('\n');
  const numAff = (joined.match(/N° Affaire\s*:\s*(\d+)/) || [])[1] || '';
  const numRef = (joined.match(/Réf\. Rapport\s*:\s*([A-Z]+\s*\d+)/) || [])[1] || '';
  // Variante IGH : « N° d’affaire  Référence » puis « 3400129396  5320636 » sur la ligne suivante.
  const igh = joined.match(/N° d[’']affaire\s+Référence\s*\n\s*(\d{6,})\s+(\d{4,})/);
  const numRapportIgh = igh ? `${igh[2]} (affaire ${igh[1]})` : '';
  const numRapport = numRapportIgh || [numRef, numAff && `(affaire ${numAff})`].filter(Boolean).join(' ');
  // Variante IGH : la date est écrite juste AU-DESSUS de son libellé (« 08/06/2026 / Date de vérification »).
  const dateVisite = parseDateFr((joined.match(/Date de la visite\s*:\s*(\d{2}\/\d{2}\/\d{4})/) || joined.match(/(\d{2}\/\d{2}\/\d{4})\s*\n\s*Date de v[ée]rification/) || [])[1]);
  const dateRapport = parseDateFr((joined.match(/Date d'envoi du rapport\s*:\s*(\d{2}\/\d{2}\/\d{4})/) || joined.match(/(\d{2}\/\d{2}\/\d{4})\s*\n\s*Date d[’']émission/) || [])[1]);

  const iSynth = findIdx(lines, /synth[èe]se des observations/i);
  const observations = [];
  const avis = [];
  let heading = '', cur = null, page = null;
  const flush = () => { if (cur) { cur.constat = clean(cur.text.join(' ')); observations.push(cur); cur = null; } };
  for (let i = iSynth + 1; i < lines.length; i++) {
    const l = lines[i];
    if (STOP.test(l) && !ITEM.test(l)) break;
    const pg = l.match(/Page\s*\d+\/\d+/);
    if (pg) continue;
    const it = l.match(ITEM);
    if (it) {
      flush();
      avis.push({ n: Number(it[1]), ref: it[2], avis: it[3] });
      if (it[3] === 'NS') cur = { n: observations.length + 1, codeObs: null, refObs: obsRef('Qualiconsult', numRapport, observations.length + 1), localisation: heading, pointVerifie: heading, constat: '', preconisation: '', datePremierSignalement: null, dejaSignale: null, article: it[2], page, text: [clean(it[4])] };
      continue;
    }
    if (HEAD.test(l)) { flush(); heading = clean(l); continue; }
    if (cur && l.trim() && !/^\s*(N°|AVIS|OBSERVATIONS)\b/.test(l)) cur.text.push(clean(l));
  }
  flush();

  return {
    org: 'Qualiconsult', nomRapport: clean(after(lines, /Diffusion\s*:/)),
    typeControle: 'RVRE CH - installations de chauffage, ventilation, climatisation',
    numRapport, dateVisite, dateRapport, avisGeneral: null, prochaineVisite: null,
    observations, avis, warnings: [],
  };
}
