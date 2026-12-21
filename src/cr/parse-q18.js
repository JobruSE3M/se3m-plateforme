/* Lecteur des comptes rendus Q18 (CNPP, domaine 18) au modèle réel : numéro « Rapport n° x/y.z.Q18 ».
   L'organisme est lu dans le texte (Bureau Veritas, ou Qualiconsult). Observations : blocs « Code Obs. ». */
import { parseDateFr, obsRef } from './model.js';
import { after, avisQ18, clean, findIdx } from './parse-util.js';

const FOOT = /^\s*(\d+\/\d+\s+)?Rapport n°|Doc\. Réf\.|Ce compte rendu doit|entraîner de risque|^\f$|^\s*$/;

/* Deux modèles : CNPP « Rapport n° x.Q18 » (BV, Qualiconsult) et Socotec « N° du compte rendu Q18 : x/y/z ». */
export const isQ18Layout = (lines) => lines.some((l) => /Rapport n°\s*:?\s*[\d.\/]+\.Q18/.test(l) || /N° du compte rendu Q18\s*:/.test(l));

export function parseQ18Layout(lines) {
  const joined = lines.join('\n');
  const numRapport = (joined.match(/Rapport n°\s*:?\s*([\d.\/]+\.Q18)/) || [])[1]
    || (joined.match(/N° du compte rendu Q18\s*:\s*([\d\/]+)/) || [])[1] || '';
  const iEtab = findIdx(lines, /Etablissement objet de la vérification/);
  const nomRapport = iEtab >= 0 ? after(lines.slice(iEtab), /Nom \(ou raison sociale\)/) : '';
  const iOrg = findIdx(lines, /^\s*Organisme\s*$/);
  const orgBlock = lines.slice(iOrg, iEtab > 0 ? iEtab : iOrg + 8).join(' ');
  const org = /BUREAU VERITAS/i.test(orgBlock) ? 'BV' : /QUALICONSULT/i.test(orgBlock) ? 'Qualiconsult' : /SOCOTEC/i.test(orgBlock) ? 'Socotec' : 'BV';
  const dateVisite = parseDateFr((joined.match(/avoir procédé,?\s+(?:le\s+)?(?:le\s+|du\s+)?(\d{2}\/\d{2}\/\d{4})/) || [])[1]);
  const dateRapport = parseDateFr((joined.match(/effectuée\s+A\s+[^\n]*?le\s+(\d{2}\/\d{2}\/\d{4})/) || joined.match(/\bA\s+[A-ZÉ ]+\s+le\s+(\d{2}\/\d{2}\/\d{4})/) || [])[1]);

  const observations = [];
  let cur = null;
  const flush = () => { if (cur) { observations.push(cur); cur = null; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/Code Obs\.\s*:/);
    if (m) {
      flush();
      const next = clean(lines[i + 1] || '');
      const code = (next.match(/^([A-Z]{2}\/\d{6}\/\d{6}\/\d)/) || [])[1] || null;
      const d1 = parseDateFr((next.match(/\d{2}\/\d{2}\/\d{4}/) || [''])[0]);
      const art = clean(next.replace(/^[A-Z]{2}\/\d{6}\/\d{6}\/\d/, '').replace(/\d{2}\/\d{2}\/\d{4}/, ''));
      cur = { n: observations.length + 1, codeObs: code, refObs: obsRef(org, numRapport, observations.length + 1, code), localisation: '', pointVerifie: '', constat: art, preconisation: '', datePremierSignalement: d1, dejaSignale: d1 && dateVisite ? d1 < dateVisite : null };
      i++;
      continue;
    }
    if (cur && !FOOT.test(l) && !/Art\. Réf\./.test(l)) cur.constat = clean(`${cur.constat} ${l}`);
    if (cur && /Rapport n°/.test(l)) flush();
  }
  flush();

  // Modèle Socotec : pas de « Code Obs. », les points sont lignes « JJ/MM/AAAA : texte » sous « Observations ».
  if (!observations.length && org === 'Socotec') {
    const iObs = findIdx(lines, /^\s*Observations\s/);
    for (let i = Math.max(iObs, 0); i < lines.length && iObs >= 0; i++) {
      const m = lines[i].match(/^\s*(\d{2}\/\d{2}\/\d{4})\s*:\s*(.+)$/);
      if (!m) continue;
      const n = observations.length + 1;
      observations.push({ n, codeObs: null, refObs: obsRef(org, numRapport, n), localisation: '', pointVerifie: '', constat: clean(m[2]), preconisation: '', datePremierSignalement: parseDateFr(m[1]), dejaSignale: null });
    }
  }

  return {
    org, nomRapport: clean(nomRapport), typeControle: 'Électricité (Q18)', numRapport, dateVisite, dateRapport,
    ...(observations.length ? { avisGeneral: 'Non satisfaisant', warnings: [] } : avisQ18(lines)), prochaineVisite: null, observations,
  };
}
