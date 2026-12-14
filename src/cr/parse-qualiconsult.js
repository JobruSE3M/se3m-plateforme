/* Lecteur Qualiconsult : compte rendu Q18 (APSAD D18) et rapports GoProd (levage, etc.).
   Aucun exemple avec observations reçu : la lecture des observations est prudente et signalée. */
import { parseDateFr, obsRef, normText } from './model.js';
import { after, clean, findIdx, sentenceCase } from './parse-util.js';

const WARN_OBS = 'Observations Qualiconsult lues sur un modèle non encore vérifié : contrôle-les avant d\'enregistrer';

function obsFromBlock(block, org, num, loc) {
  const items = [];
  for (const raw of block) {
    const l = clean(raw);
    if (!l || /^(sans objet|absence d'observation|obs\.?|n°)$/i.test(l) || /Nombre total/i.test(l)) continue;
    const m = l.match(/^(?:(\d{1,3})[.)]?\s+|[-•▪]\s+)(.*)$/);
    if (m || !items.length) items.push({ n: m && m[1] ? Number(m[1]) : items.length + 1, text: [m ? m[2] : l] });
    else items[items.length - 1].text.push(l);
  }
  return items.map((it) => {
    const t = it.text.join(' ');
    const d1 = t.match(/signal[ée]e? (?:pour la premi[èe]re fois )?le (\d{1,2}\/\d{1,2}\/\d{2,4})/i);
    return {
      n: it.n, codeObs: null, refObs: obsRef('Qualiconsult', num, it.n), localisation: loc, pointVerifie: '',
      constat: t, preconisation: '', datePremierSignalement: d1 ? parseDateFr(d1[1]) : null, dejaSignale: d1 ? true : null,
    };
  });
}

function parseQ18(lines) {
  const iEtab = findIdx(lines, /Etablissement objet de la vérification/);
  const nomRapport = iEtab >= 0 ? after(lines.slice(iEtab), /Nom \(ou raison sociale\)/) : '';
  const dateVisite = parseDateFr(after(lines, /procédé le/));
  const numRapport = `Q18-${dateVisite}-${normText(nomRapport).replace(/ /g, '-').slice(0, 40)}`;
  const a = findIdx(lines, /Points de non-conformité ou anomalies/);
  const b = findIdx(lines, /^\s*Commentaires\s*$/, a + 1);
  const block = a >= 0 ? lines.slice(a + 1, b < 0 ? undefined : b).filter((l) => !/Rappeler le cas échéant/.test(l)) : [];
  const observations = obsFromBlock(block, 'Qualiconsult', numRapport, '');
  const risque = lines.some((l) => /^\s*peut entraîner des risques/.test(l));
  return {
    org: 'Qualiconsult', nomRapport, typeControle: 'Électricité (Q18)', numRapport, dateVisite,
    dateRapport: parseDateFr(after(lines, /effectuée\s+A\s*:\s*le/)),
    avisGeneral: observations.length || risque ? 'Non satisfaisant' : 'Satisfaisant',
    prochaineVisite: null, observations, warnings: observations.length ? [WARN_OBS] : [],
  };
}

function parseGoProd(lines) {
  const iRef = findIdx(lines, /N° d.affaire\s+Référence\s+Année/);
  const numRapport = iRef >= 0 ? clean((lines[iRef + 1] || '').trim().split(/\s{2,}/)[1]) : '';
  const iT = findIdx(lines, /RAPPORT DE VERIFICATION PERIODIQUE/);
  const typeControle = iT >= 0 ? [lines[iT + 1], lines[iT + 2]].map(sentenceCase).join(' — ') : '';
  const nomRapport = iT >= 0 ? clean(lines[iT + 3]) : '';
  const iDate = findIdx(lines, /Date d.émission/);
  const equipement = iDate > 0 ? clean(lines[iDate - 1]) : '';
  const a = findIdx(lines, /^\s*6\.\s+OBSERVATION[^.]*$/);
  const b = findIdx(lines, /^\s*7\.\s+CONCLUSION[^.]*$/, a + 1);
  const block = a >= 0 ? lines.slice(a + 1, b < 0 ? undefined : b).filter((l) => !/^\s*Obs\.\s+Observation\(s\) ne permettant/.test(l) && !/^\s*Obs\.?\s*$|^\s*n°\s*$/.test(l)) : [];
  const observations = obsFromBlock(block, 'Qualiconsult', numRapport, equipement);
  const concl = b >= 0 ? lines.slice(b + 1, b + 4).join(' ') : '';
  return {
    org: 'Qualiconsult', nomRapport, typeControle, numRapport,
    dateVisite: parseDateFr(after(lines, /Date de fin de vérification/)) || parseDateFr(after(lines, /Date d.émission/)),
    dateRapport: parseDateFr(after(lines, /Date d.émission/)),
    avisGeneral: observations.length || !/pas fait appara[iî]tre d[’']anomalie/.test(concl) ? 'Non satisfaisant' : 'Satisfaisant',
    prochaineVisite: null, observations, warnings: observations.length ? [WARN_OBS] : [],
  };
}

export function parseQualiconsult(lines) {
  return lines.some((l) => /APSAD D18|^\s*Q 18\s*$/.test(l)) ? parseQ18(lines) : parseGoProd(lines);
}
