/* Lecteur des RVRE CH Qualiconsult (installations de chauffage, ventilation, climatisation, en ERP/IGH).
   La « Synthèse des observations » liste chaque point : « N°  Référence  AVIS  texte ». Les points NS sont des observations. */
import { parseDateFr } from './model.js';
import { after, clean, findIdx } from './parse-util.js';

export const isRvreChLayout = (lines) =>
  lines.some((l) => /^\s*RVRE CH\s*$/.test(l)) && lines.some((l) => /SYNTH[ÈE]SE DES OBSERVATIONS/.test(l));

const ITEM = /^\s*(\d{1,2})\s+(§\S+)\s+(NS|S|SO|NV)\s*(.*)$/;
const HEAD = /^\s*[A-ZÉÈÀÇ’' ,()\/-]{12,}\s*$/;
const STOP = /^\s*\d+\.\s*[A-ZÉ]/;

export function parseRvreCh(lines) {
  const joined = lines.join('\n');
  const numAff = (joined.match(/N° Affaire\s*:\s*(\d+)/) || [])[1] || '';
  const numRef = (joined.match(/Réf\. Rapport\s*:\s*([A-Z]+\s*\d+)/) || [])[1] || '';
  const numRapport = [numRef, numAff && `(affaire ${numAff})`].filter(Boolean).join(' ');
  const dateVisite = parseDateFr((joined.match(/Date de la visite\s*:\s*(\d{2}\/\d{2}\/\d{4})/) || [])[1]);
  const dateRapport = parseDateFr((joined.match(/Date d'envoi du rapport\s*:\s*(\d{2}\/\d{2}\/\d{4})/) || [])[1]);

  const iSynth = findIdx(lines, /SYNTH[ÈE]SE DES OBSERVATIONS/);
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
      if (it[3] === 'NS') cur = { n: observations.length + 1, codeObs: null, refObs: null, localisation: heading, pointVerifie: heading, constat: '', preconisation: '', datePremierSignalement: null, dejaSignale: null, article: it[2], page, text: [clean(it[4])] };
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
