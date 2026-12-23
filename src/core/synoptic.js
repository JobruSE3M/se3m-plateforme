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

/* Disposition de haut en bas : le général en haut, ses sous-compteurs dessous, cartes de hauteurs différentes.
   Plus de « cols » sous-compteurs sans enfant : ils s'empilent en « cols » colonnes sous leur parent, le dessin reste lisible.
   Les arbres se suivent de gauche à droite et passent à la ligne au-delà de maxW.
   Rend { at: Map(id → {x, y}), links: [{ from, to, d }], width, height }. */
export function layTree(roots, { W, heightOf, cols = 4, gap = 20, rowGap = 44, stackGap = 12, rootGap = 40, maxW = Infinity }) {
  const at = new Map(), links = [], IN = 18;
  const h = (n) => heightOf(n.m.id);
  const units = new Map(), wide = new Map();
  const size = (n) => {
    const leaves = n.kids.filter((k) => !k.kids.length);
    let us;
    if (leaves.length > cols) {
      const per = Math.ceil(leaves.length / cols);
      us = n.kids.filter((k) => k.kids.length).map((k) => ({ n: k, w: size(k) }));
      for (let i = 0; i < leaves.length; i += per) us.push({ stack: leaves.slice(i, i + per), w: W + IN });
    } else us = n.kids.map((k) => ({ n: k, w: size(k) }));
    units.set(n, us);
    const w = Math.max(W, us.reduce((t, u) => t + u.w + gap, -gap));
    wide.set(n, w);
    return w;
  };
  let bottom = 0;
  const put = (n, x, y, rowY, level) => {
    const us = units.get(n), w = wide.get(n);
    bottom = Math.max(bottom, y + h(n));
    if (!us.length) { at.set(n.m.id, { x, y }); return x + W / 2; }
    const next = rowY[level + 1];
    let ux = x + (w - us.reduce((t, u) => t + u.w + gap, -gap)) / 2;
    const mids = us.map((u) => {
      const left = ux; ux += u.w + gap;
      if (u.n) return put(u.n, left, next, rowY, level + 1);
      let cy = next;
      u.stack.forEach((k) => { at.set(k.m.id, { x: left + IN, y: cy }); cy += h(k) + stackGap; });
      bottom = Math.max(bottom, cy - stackGap);
      return left + IN + W / 2;
    });
    const mid = Math.min(Math.max((mids[0] + mids[mids.length - 1]) / 2, x + W / 2), x + w - W / 2);
    at.set(n.m.id, { x: mid - W / 2, y });
    const y1 = y + h(n), my = (y1 + next) / 2;
    us.forEach((u, i) => {
      if (u.n) { links.push({ from: n.m.id, to: u.n.m.id, d: `M${mid},${y1} C${mid},${my} ${mids[i]},${my} ${mids[i]},${next}` }); return; }
      const cx = at.get(u.stack[0].m.id).x, tx = cx - IN + 4;
      u.stack.forEach((k) => { const ky = at.get(k.m.id).y + h(k) / 2; links.push({ from: n.m.id, to: k.m.id, d: `M${mid},${y1} C${mid},${my} ${tx},${my} ${tx},${next} L${tx},${ky} L${cx},${ky}` }); });
    });
    return mid;
  };
  let x = 0, y = 0, width = 0;
  roots.forEach((n) => {
    const w = size(n);
    if (x && x + w > maxW) { x = 0; y = bottom + rootGap; }
    // même hauteur de départ pour toutes les cartes d'un même niveau de l'arbre
    const tall = []; const walk = (k, l) => { tall[l] = Math.max(tall[l] || 0, h(k)); k.kids.forEach((q) => walk(q, l + 1)); }; walk(n, 0);
    const rowY = [y]; tall.forEach((t, l) => { rowY[l + 1] = rowY[l] + t + rowGap; });
    put(n, x, y, rowY, 0);
    width = Math.max(width, x + w);
    x += w + rootGap;
  });
  return { at, links, width, height: bottom };
}
