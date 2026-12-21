/* Aiguillage : organisme détecté -> lecteur ; sinon « format inconnu » (jamais de devinette). */
import { parseBV } from './parse-bv.js';
import { parseSocotec } from './parse-socotec.js';
import { parseQualiconsult } from './parse-qualiconsult.js';
import { isQ18Layout, parseQ18Layout } from './parse-q18.js';
import { isAerationLayout, parseAeration } from './parse-aeration.js';
import { isRvreChLayout, parseRvreCh } from './parse-rvre-ch.js';

const PARSERS = { BV: parseBV, Socotec: parseSocotec, Qualiconsult: parseQualiconsult };

export function detectOrg(lines) {
  const t = lines.join('\n');
  if (/BUREAU VERITAS/i.test(t)) return 'BV';
  if (/SOCOTEC/i.test(t)) return 'Socotec';
  if (/QUALICONSULT|442 848 925|GoProd/i.test(t)) return 'Qualiconsult';
  return null;
}

/* Aucune observation lue alors que leur liste est introuvable, ou que l'avis est défavorable : on ne conclut pas à la place
   de l'utilisateur. `obsNonLues` impose de vérifier le PDF, et l'avis n'est jamais « Satisfaisant » d'office. */
function prudent(r) {
  if (r.observations.length || !(r.warnings.length || r.avisGeneral === 'Non satisfaisant')) return r;
  return { ...r, obsNonLues: true, avisGeneral: r.avisGeneral === 'Non satisfaisant' ? r.avisGeneral : '' };
}

export function parseReport(lines, { hasText = true } = {}) {
  if (!hasText) return { format: 'inconnu', reason: 'PDF sans texte (scan)' };
  if (isQ18Layout(lines)) {
    const q = parseQ18Layout(lines);
    return q.numRapport && q.dateVisite ? prudent(q) : { format: 'inconnu', reason: 'Modèle Q18 non reconnu (n° de rapport ou date de visite introuvable)' };
  }
  if (isRvreChLayout(lines)) {
    const r = parseRvreCh(lines);
    return r.numRapport ? r : { format: 'inconnu', reason: 'Modèle RVRE CH non reconnu (référence introuvable)' };
  }
  if (isAerationLayout(lines)) {
    const a = parseAeration(lines);
    return a.numRapport ? a : { format: 'inconnu', reason: 'Modèle AALT non reconnu (n° de rapport introuvable)' };
  }
  const org = detectOrg(lines);
  if (!org) return { format: 'inconnu', reason: 'Organisme non reconnu (ni Bureau Veritas, ni Socotec, ni Qualiconsult)' };
  try {
    const r = PARSERS[org](lines);
    if (!r.numRapport || !r.dateVisite) return { format: 'inconnu', reason: `Modèle ${org} non reconnu (n° de rapport ou date de visite introuvable)` };
    return prudent(r);
  } catch (e) {
    return { format: 'inconnu', reason: `Lecture ${org} impossible : ${e.message}` };
  }
}
