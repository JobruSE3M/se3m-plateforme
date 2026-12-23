/* Synoptique (lot 4e) : arbre des compteurs d'une énergie, bilan par nœud, et proposition automatique
   de l'arbre en rapprochant la conso d'un compteur de la somme de celles d'autres compteurs.
   Rien n'est écrit ici ; la vue enregistre LinkedMeters / IsGeneral / IsCalculated après validation humaine. */
import { chartConso, meterConso, lastPeriods } from './meters.js';

/* Arbre à partir d'une table parent -> enfants (links: Map id -> [ids]) */
export function buildTree(meters, links) {
  const byId = new Map(meters.map((m) => [m.id, m]));
  const childOf = new Map();
  links.forEach((kids, p) => { if (byId.has(p)) kids.forEach((k) => { if (byId.has(k) && k !== p && !childOf.has(k)) childOf.set(k, p); }); });
  const kidsOf = (id) => (links.get(id) || []).filter((k) => byId.has(k) && childOf.get(k) === id);
  const seen = new Set();
  const node = (id, depth) => { seen.add(id); return { m: byId.get(id), depth, kids: kidsOf(id).filter((k) => !seen.has(k)).map((k) => node(k, depth + 1)) }; };
  const roots = meters.filter((m) => !childOf.has(m.id) && (links.get(m.id) || []).some((k) => byId.has(k))).map((m) => node(m.id, 0));
  const loose = meters.filter((m) => !seen.has(m.id));
  return { roots, loose, childOf };
}

/* Compteurs vus avec les liens donnés : un parent sans relevé propre est calculé (Σ) */
export const withLinks = (meters, links, hasOwn) => meters.map((m) => { const k = links.get(m.id) || []; return { ...m, isGeneral: k.length > 0 || m.isGeneral, linkedMeters: k, isCalculated: k.length ? !hasOwn(m.id) : m.isCalculated }; });

/* Bilan d'un nœud sur un mois : conso propre (relevée) vs somme des enfants */
export function balance(X, m, kids, period, readOnlyOwn) {
  const own = readOnlyOwn ? meterConso(X, m, period) : chartConso(X, m, period);
  const vals = kids.map((k) => chartConso(X, k, period));
  const known = vals.filter((v) => v != null);
  const sum = known.length ? known.reduce((a, b) => a + b, 0) : null;
  if (own == null || sum == null || own === 0) return { own, sum, gap: null, pct: null, state: own == null ? 'calc' : 'none' };
  const gap = own - sum, pct = Math.round((1000 * sum) / own) / 10;
  const state = Math.abs(gap) / Math.abs(own) <= 0.05 ? 'ok' : gap < 0 ? 'over' : 'under';
  return { own, sum, gap: Math.round(gap * 100) / 100, pct, state };
}

/* Séries de conso relevées (n derniers mois) par compteur */
export function series(X, meters, end, n = 12) {
  const P = lastPeriods(end, n);
  const out = new Map();
  meters.forEach((m) => out.set(m.id, P.map((p) => meterConso(X, m, p))));
  return { P, S: out };
}

/* Erreur relative de « parent ≈ somme des enfants » sur les mois où tout est connu */
export function fitError(parent, kids) {
  let num = 0, den = 0, n = 0;
  parent.forEach((v, i) => {
    if (v == null || v <= 0) return;
    let s = 0; for (const k of kids) { const x = k[i]; if (x == null) return; s += x; }
    num += Math.abs(v - s); den += Math.abs(v); n++;
  });
  return n >= 3 && den > 0 ? { err: num / den, months: n } : null;
}

/* Proposition d'arbre : pour chaque compteur parent possible (du plus petit au plus gros),
   cherche le groupe d'autres compteurs dont la somme colle le mieux à sa conso (≤ tol).
   Recherche gloutonne + échanges, puis on retire les enfants déjà pris. */
export function proposeTree(meters, S, { tol = 0.06, maxKids = 8, minMonths = 6 } = {}) {
  const tot = (id) => (S.get(id) || []).reduce((a, v) => a + (v > 0 ? v : 0), 0);
  const usable = meters.filter((m) => tot(m.id) > 0);
  const order = [...usable].sort((a, b) => tot(a.id) - tot(b.id));
  const taken = new Set();
  const props = [];
  order.forEach((p) => {
    const ps = S.get(p.id);
    const cand = usable.filter((c) => c.id !== p.id && !taken.has(c.id) && (c.unit || '') === (p.unit || '') && tot(c.id) < tot(p.id) * 1.02 && !props.some((x) => x.parent === c.id && x.kids.includes(p.id)));
    if (cand.length < 1) return;
    let set = [], best = null;
    const err = (ids) => { const f = fitError(ps, ids.map((id) => S.get(id))); return f ? f.err : Infinity; };
    // glouton : on ajoute le compteur qui réduit le plus l'erreur
    for (let step = 0; step < maxKids; step++) {
      let pick = null, e0 = set.length ? err(set) : Infinity;
      cand.forEach((c) => { if (set.includes(c.id)) return; const e = err([...set, c.id]); if (e < e0 - 1e-9) { e0 = e; pick = c.id; } });
      if (!pick) break;
      set.push(pick); best = e0;
    }
    // échanges : retirer un enfant si ça améliore
    let improved = true;
    while (improved && set.length > 1) { improved = false; for (const id of set) { const e = err(set.filter((x) => x !== id)); if (e < best - 1e-9) { set = set.filter((x) => x !== id); best = e; improved = true; break; } } }
    const f = set.length ? fitError(ps, set.map((id) => S.get(id))) : null;
    // garde-fous anti « hasard » : assez de mois, pas plus d'enfants que de mois - 3, chaque enfant indispensable
    const needed = set.every((id) => err(set.filter((x) => x !== id)) > Math.max(tol * 1.5, best * 2));
    if (f && best <= tol && f.months >= Math.max(minMonths, set.length + 3) && needed && (set.length >= 2 || best <= tol / 4)) {
      props.push({ parent: p.id, kids: set, err: Math.round(best * 1000) / 10, months: f ? f.months : 0, score: Math.max(0, Math.round(100 - best * 1000)) });
      set.forEach((id) => taken.add(id));
    }
  });
  return props.sort((a, b) => a.err - b.err);
}

/* Disposition verticale de l'arbre avec des cartes de hauteurs différentes (nom sur plusieurs lignes) :
   chaque sous-arbre a sa propre bande, donc aucune carte n'en recouvre une autre. Rend { top: Map(id → y), height }. */
export function stackTree(roots, heightOf, gap = 14, rootGap = 40) {
  const top = new Map(), H = new Map();
  const size = (n) => { const s = Math.max(heightOf(n.m.id) + gap, n.kids.reduce((t, k) => t + size(k), 0)); H.set(n.m.id, s); return s; };
  const put = (n, y) => {
    const h = heightOf(n.m.id), s = H.get(n.m.id);
    if (!n.kids.length) { top.set(n.m.id, y + (s - gap - h) / 2); return; }
    let ky = y + (s - n.kids.reduce((t, k) => t + H.get(k.m.id), 0)) / 2;
    n.kids.forEach((k) => { put(k, ky); ky += H.get(k.m.id); });
    const mid = (k) => top.get(k.m.id) + heightOf(k.m.id) / 2;
    const want = (mid(n.kids[0]) + mid(n.kids[n.kids.length - 1])) / 2 - h / 2;
    top.set(n.m.id, Math.min(Math.max(want, y), y + s - gap - h));
  };
  let y = 0;
  roots.forEach((n, i) => { if (i) y += rootGap; size(n); put(n, y); y += H.get(n.m.id); });
  return { top, height: Math.max(0, y - gap) };
}
