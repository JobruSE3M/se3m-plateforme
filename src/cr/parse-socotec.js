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

/* Autres mises en page Socotec (moyens de secours, SSI, désenfumage triennal) : le N° d'observation est un
   nombre calé à droite en fin de ligne ; le texte de l'observation suit sur les lignes suivantes. */
const NUM_RIGHT = /^(.*?\S)\s+(\d{1,2})\s*$/;   // numéro en fin de ligne, après du texte (colonne N°)
const NUM_ALONE = /^\s{60,}(\d{1,2})\s*$/;      // numéro seul, calé à droite
const NUM_STOP = /^\s*(III\s+ANNEXE|IV\s+ANNEXE|4\.\s+(SYNTHESE|NATURE)|8\.\s+ANNEXE)/;
const NUM_NOISE = /^\s*(Affaire n°|Nature de la mission|Lieu de vérification|\d+\/\d+\s*$|Parties ou éléments non vérifiés|N°\s*$|Observation\s*$)|^\f$|^\s*$/;

export function numberedObservations(lines, numRapport) {
  const iSection = lines.findIndex((l) => /^\s*(II VERIFICATION DES INSTALLATIONS|3\. OBSERVATIONS SUR LES ELEMENTS VERIFIES)\s*$/.test(l));
  if (iSection < 0) return [];
  // Les tableaux commencent à l'entête « Localisation » (avant, ce sont des descriptions avec des chiffres).
  const iStart = lines.findIndex((l, i) => i > iSection && /^\s*Localisation\b/.test(l));
  if (iStart < 0) return [];
  const out = [];
  let cur = null;
  const flush = () => { if (cur) { cur.constat = clean(cur.text.join(' ')); out.push(cur); cur = null; } };
  for (let i = iStart + 1; i < lines.length; i++) {
    const l = lines[i];
    if (NUM_STOP.test(l)) break;
    const m = l.match(NUM_RIGHT) || l.match(NUM_ALONE);
    const num = m && Number(m[m.length - 1]);
    if (m && num > 0 && !/\d+\/\d+/.test(l)) { flush(); cur = { n: num, codeObs: null, text: [] }; continue; }
    if (cur && !NUM_NOISE.test(l)) cur.text.push(l.trim());
  }
  flush();
  return out.map((o) => ({
    n: o.n, codeObs: null, refObs: obsRef('Socotec', numRapport, o.n), localisation: '', pointVerifie: '',
    constat: o.constat, preconisation: '', datePremierSignalement: null, dejaSignale: null,
  }));
}

/* Rapport électrique R.4226-16 (chapitre I) : « 2 16/12/2025 : texte » ; la date est celle du premier signalement
   (ou la date de fin d'intervention pour une observation nouvelle). */
export function electricObservations(lines, numRapport) {
  const out = [];
  const seen = new Set();
  for (const l of lines) {
    const m = l.match(/^\s*(\d{1,2})\s+(\d{2}\/\d{2}\/\d{4})\s*:\s*(.+)$/);
    if (!m) continue;
    const n = Number(m[1]);
    if (seen.has(n)) continue;
    seen.add(n);
    out.push({
      n, codeObs: null, refObs: obsRef('Socotec', numRapport, n), localisation: '', pointVerifie: '',
      constat: clean(m[3]), preconisation: '', datePremierSignalement: parseDateFr(m[2]), dejaSignale: null,
    });
  }
  return out;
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
  if (observations.length === 0) observations.push(...numberedObservations(lines, numRapport));
  if (observations.length === 0) observations.push(...electricObservations(lines, numRapport));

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
