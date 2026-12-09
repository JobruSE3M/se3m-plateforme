/* Rapprochement d'une observation avec celles des rapports précédents, et des noms de site. */
import { normText } from './model.js';

const STEM = (w) => w.replace(/(s|x)$/, '');
function bigrams(s) {
  const w = normText(s).split(' ').filter((x) => x.length > 1).map(STEM);
  const out = new Set();
  for (let i = 0; i < w.length; i++) out.add(i + 1 < w.length ? w[i] + ' ' + w[i + 1] : w[i]);
  if (w.length) w.forEach((x) => out.add(x));
  return out;
}

/* Dice sur mots + bigrammes de mots (0..1) */
export function similarity(a, b) {
  const A = bigrams(a), B = bigrams(b);
  if (!A.size && !B.size) return 1;
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return (2 * inter) / (A.size + B.size);
}

export const SEUIL_SUR = 0.8;
export const SEUIL_DOUTE = 0.6;

/* previous : observations déjà en liste ({ refObs, codeObs?, client, typeControle, constat, localisation, statut }) */
export function matchObs(o, ctx, previous) {
  if (o.codeObs) {
    const same = previous.find((p) => p.refObs === o.codeObs || p.refOrigine === o.codeObs);
    if (same) return { kind: 'code', candidate: same, score: 1 };
  }
  let best = null;
  for (const p of previous) {
    if (p.client !== ctx.client || p.typeControle !== ctx.typeControle || p.statut === 'Levé') continue;
    if (p.refObs === o.refObs) continue;
    const score = 0.6 * similarity(o.constat, p.constat) + 0.4 * similarity(o.localisation, p.localisation);
    if (!best || score > best.score) best = { candidate: p, score };
  }
  if (!best || best.score < SEUIL_DOUTE) return { kind: 'aucun' };
  return { kind: best.score >= SEUIL_SUR ? 'sur' : 'doute', ...best };
}

export const siteKey = (nom) => normText(nom);
export function resolveSite(nomRapport, sitesMap) {
  return sitesMap[siteKey(nomRapport)] || null;
}
