/* Lecteur Socotec : « II VERIFICATION DES INSTALLATIONS », tableaux d'observations par installation. */
import { parseDateFr, obsRef } from './model.js';
import { after, clean, findIdx } from './parse-util.js';

const NOISE = /^\f$|^\s*$|^\s*(Affaire n°|Nature de la mission|Lieu de vérification)/;
const SECTION = /^\s*\d+\s+(.+?)\s*\/\s*(.+?)\s*$/;           // « 3 Bâtiment BETA. / Extincteurs mobiles »
const SEEN = /(\d{2}\/\d{2}\/\d{4})\s*-\s*Déjà signalé\s*:\s*(oui|non)/i;

/* « Bâtiment BETA. / Niveau 0 INSTALLATION / Mise en oeuvre » -> [loc, élément] */
export function splitLocElement(s) {
  const cols = s.trim().split(/\s{2,}/);
  if (cols.length > 1) return [clean(cols[0]), clean(cols.slice(1).join(' '))];
  const m = s.match(/^(.*?)\s+([A-ZÉÈÀÇ]{3,}(?: [A-ZÉÈÀÇ]+)* \/ .*)$/);
  return m ? [clean(m[1]), clean(m[2])] : [clean(s), ''];
}

export function splitConstat(t) {
  const m = t.match(/^(.*?)\s*\/\s+(?=[A-ZÉÈÀÇ])(.*)$/);
  return m ? [clean(m[1]).replace(/\s+\.$/, '.'), clean(m[2])] : [clean(t), ''];
}

/* Date de fin de mission : « Mission réalisée le X » ou « Mission réalisée du X au Y » (on garde Y). */
export function missionEnd(lines) {
  const m = lines.join('\n').match(/Mission réalisée\s+(?:le|du)\s+(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+au\s+(\d{1,2}\/\d{1,2}\/\d{2,4}))?/);
  return m ? (m[2] || m[1]) : '';
}

export function parseSocotec(lines) {
  const warnings = [];
  const numRapport = after(lines, /N° du rapport\s*:/);
  const iTitle = findIdx(lines, /RAPPORT DE VÉRIFICATION/);
  const iType = findIdx(lines, /^\s{0,20}\S/, iTitle + 1);
  const iAddr = findIdx(lines, /Adresse d'intervention\s*:/);
  const pv = (lines.join('\n').match(/Prochaine vérification\s*:\s*(\d{2})\/(\d{2,4})/) || []);

  const observations = [];
  const iStart = findIdx(lines, /II VERIFICATION DES INSTALLATIONS/);
  if (iStart < 0) warnings.push('Section « Vérification des installations » introuvable');
  let installation = '', inTable = false, cur = null;
  const flush = () => {
    if (!cur) return;
    const [constat, preconisation] = splitConstat(cur.text.join(' '));
    const n = cur.n || observations.length + 1;
    observations.push({
      n, codeObs: null, refObs: obsRef('Socotec', numRapport, n),
      localisation: cur.loc, pointVerifie: [installation, cur.el].filter(Boolean).join(' — '),
      constat, preconisation, datePremierSignalement: cur.deja ? null : cur.date, dejaSignale: cur.deja,
    });
    cur = null;
  };
  for (let i = iStart + 1; iStart >= 0 && i < lines.length; i++) {
    const l = lines[i];
    if (NOISE.test(l)) continue;
    if (/^\s*(Parties ou éléments non vérifiés|III\s)/.test(l)) { flush(); inTable = false; continue; }
    const sec = !inTable && l.match(SECTION);
    if (sec && /^\s{8,}\d/.test(l)) { installation = clean(sec[2]); continue; }
    if (/Localisation \/ Equipement/.test(l)) { inTable = true; continue; }
    if (!inTable || /^\s*(N°|Observation)\s*$/.test(l)) continue;
    const seen = (lines[i + 1] || '').match(SEEN);
    if (seen) {
      flush();
      const [loc, el] = splitLocElement(l);
      cur = { loc, el, date: parseDateFr(seen[1]), deja: seen[2].toLowerCase() === 'oui', n: 0, text: [] };
      i++;
      continue;
    }
    if (cur && /^\s*\d{1,3}\s*$/.test(l)) { cur.n = Number(l.trim()); continue; }
    if (cur) cur.text.push(clean(l));
  }
  flush();

  return {
    org: 'Socotec',
    nomRapport: iAddr >= 0 ? clean((lines[iAddr + 1] || '').split(/\s{2,}/).filter(Boolean)[0]) : '',
    typeControle: iType >= 0 ? clean(lines[iType].split(/\s{2,}/).filter(Boolean)[0]) : '',
    numRapport,
    dateVisite: parseDateFr(missionEnd(lines)),
    dateRapport: parseDateFr(after(lines, /Date du rapport\s*:/)),
    avisGeneral: observations.length ? 'Non satisfaisant' : 'Satisfaisant',
    prochaineVisite: pv[1] ? `${pv[2].length === 2 ? '20' + pv[2] : pv[2]}-${pv[1]}-01` : null,
    observations, warnings,
  };
}
