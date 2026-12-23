/* Synoptique (lot 4e) : arbre des compteurs d'une énergie, bilan par nœud, et proposition automatique
   de l'arbre en rapprochant la conso d'un compteur de la somme de celles d'autres compteurs.
   Rien n'est écrit ici ; la vue enregistre LinkedMeters / IsGeneral / IsCalculated après validation humaine. */
import { chartConso, meterConso, lastPeriods, nextPeriod } from './meters.js';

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

/* Conso propre d'un compteur : celle saisie pour un général, sinon celle de ses index (jamais une somme de sous-compteurs) */
export function ownConso(X, m, period) {
  const g = m.isGeneral ? X.G.get(m.id + '|' + nextPeriod(period)) : null;
  return g && !isNaN(g.consumptionValue) ? g.consumptionValue : meterConso(X, m, period);
}
/* Compteurs qui ont une conso propre (index ou conso saisie) : eux seuls ne sont pas « calculés » quand ils ont des sous-compteurs */
export const ownIds = (readings, generalConsumptions) => new Set([...(readings || []), ...(generalConsumptions || [])].map((r) => r.meterId));

/* Bilan d'un nœud sur un mois : conso propre (relevée) vs somme des enfants */
export function balance(X, m, kids, period, readOnlyOwn) {
  const own = readOnlyOwn ? ownConso(X, m, period) : chartConso(X, m, period);
  const vals = kids.map((k) => chartConso(X, k, period));
  const known = vals.filter((v) => v != null);
  const sum = known.length ? known.reduce((a, b) => a + b, 0) : null;
  if (own == null || sum == null || own === 0) return { own, sum, gap: null, pct: null, state: own == null ? 'calc' : 'none' };
  const gap = own - sum, pct = Math.round((1000 * sum) / own) / 10;
  const state = Math.abs(gap) / Math.abs(own) <= 0.05 ? 'ok' : gap < 0 ? 'over' : 'under';
  return { own, sum, gap: Math.round(gap * 100) / 100, pct, state };
}

/* Séries de conso relevées (n derniers mois) par compteur. Un général sans index : sa conso saisie. */
export function series(X, meters, end, n = 12) {
  const P = lastPeriods(end, n);
  const out = new Map();
  meters.forEach((m) => out.set(m.id, P.map((p) => ownConso(X, m, p))));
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

/* Mois aberrants retirés (NaN) : conso négative, ou un ou deux mois isolés à plus de 5 fois la médiane (saut d'index).
   Au-delà de deux mois, c'est une saison (arrosage, chauffage) : on garde. */
function clean(s) {
  const pos = s.filter((v) => v > 0).sort((a, b) => a - b), med = pos.length >= 3 ? pos[pos.length >> 1] : Infinity;
  const high = pos.filter((v) => v > 5 * med).length;
  return s.map((v) => (v == null || v < 0 || (high <= 2 && v > 5 * med) ? NaN : v));
}

/* Colle entre la conso p d'un général et une somme s, sur les mois connus des deux :
   err = écart relatif moyen ; share = part expliquée ; slope et disp = p suit-il les variations de s, même s'il en manque une part ;
   miss = part des variations de p que s n'explique pas. */
function fit(p, s) {
  let n = 0, P = 0, Q = 0, PP = 0, QQ = 0, PQ = 0, gap = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = s[i]; if (!(a > 0) || !(b >= 0)) continue;
    n++; P += a; Q += b; PP += a * a; QQ += b * b; PQ += a * b; gap += Math.abs(a - b);
  }
  if (n < 3 || !P) return null;
  const vp = PP / n - (P / n) ** 2, vq = QQ / n - (Q / n) ** 2, c = PQ / n - (P * Q) / n / n;
  const slope = vq > 1e-12 ? Math.min(2, Math.max(1, c / vq)) : 1;
  const rest = Math.max(0, vp - 2 * slope * c + slope * slope * vq);
  return { n, err: gap / P, share: Q / P, slope, disp: Math.sqrt(rest) / (P / n), miss: vp > 0 ? rest / vp : 1 };
}

/* Poids de chaque sous-compteur dans la conso du général (moindres carrés avec constante) et son incertitude.
   Un vrai sous-compteur pèse environ 1 ; un compteur sans lien, environ 0. */
function weights(p, kids) {
  const rows = []; p.forEach((v, i) => { if (v > 0 && kids.every((k) => k[i] >= 0)) rows.push([1, ...kids.map((k) => k[i]), v]); });
  const d = kids.length + 1, n = rows.length; if (n < d + 3) return null;
  const scale = Array.from({ length: d }, (_, j) => Math.sqrt(rows.reduce((t, r) => t + r[j] ** 2, 0)) || 1);
  const A = Array.from({ length: d }, (_, a) => [...Array.from({ length: d }, (_, b) => rows.reduce((t, r) => t + (r[a] / scale[a]) * (r[b] / scale[b]), 0)), ...Array.from({ length: d }, (_, b) => (a === b ? 1 : 0))]);
  for (let c = 0; c < d; c++) {
    let q = c; for (let r = c + 1; r < d; r++) if (Math.abs(A[r][c]) > Math.abs(A[q][c])) q = r;
    if (Math.abs(A[q][c]) < 1e-10) return null;
    [A[c], A[q]] = [A[q], A[c]];
    const k = A[c][c]; A[c] = A[c].map((v) => v / k);
    A.forEach((row, r) => { if (r !== c && row[c]) { const f = row[c]; A[r] = row.map((v, j) => v - f * A[c][j]); } });
  }
  const xy = scale.map((s, j) => rows.reduce((t, r) => t + (r[j] / s) * r[d], 0));
  const beta = scale.map((s, a) => xy.reduce((t, v, b) => t + A[a][d + b] * v, 0) / s);
  const s2 = rows.reduce((t, r) => t + (r[d] - beta.reduce((u, b, j) => u + b * r[j], 0)) ** 2, 0) / (n - d);
  return kids.map((_, j) => ({ w: beta[j + 1], se: Math.sqrt(Math.max(0, s2 * A[j + 1][d + j + 1])) / scale[j + 1] }));
}

/* Groupes de compteurs candidats pour un général : on avance de front avec les meilleurs groupes (pas un seul),
   puis on ajoute, retire ou échange un compteur tant que ça améliore. */
function searchGroups(p, cand, score, maxKids, width = 10) {
  const plus = (s, k) => s.map((v, i) => v + k[i]), key = (ids) => [...ids].sort((a, b) => a - b).join();
  const total = (ids) => ids.reduce((s, i) => plus(s, cand[i]), p.map(() => 0));
  const pool = [];
  let beam = [{ ids: [], s: p.map(() => 0) }];
  for (let k = 1; k <= Math.min(maxKids, cand.length) && beam.length; k++) {
    const next = new Map();
    beam.forEach((b) => cand.forEach((c, i) => {
      if (b.ids.includes(i)) return;
      const ids = [...b.ids, i], id = key(ids); if (next.has(id)) return;
      const s = plus(b.s, c), e = score(s, k);
      if (e < Infinity) next.set(id, { ids, s, e });
    }));
    beam = [...next.values()].sort((a, b) => a.e - b.e).slice(0, width);
    pool.push(...beam.slice(0, 3));
  }
  const done = new Map();
  pool.sort((a, b) => a.e - b.e).slice(0, 8).forEach((g) => {
    let cur = g;
    for (let turn = 0; turn < 20; turn++) {
      let best = cur;
      const tryIt = (ids) => { if (!ids.length || ids.length > maxKids) return; const e = score(total(ids), ids.length); if (e < best.e - 1e-9) best = { ids, e }; };
      cand.forEach((_, i) => { if (!cur.ids.includes(i)) { tryIt([...cur.ids, i]); cur.ids.forEach((o) => tryIt([...cur.ids.filter((x) => x !== o), i])); } });
      cur.ids.forEach((o) => tryIt(cur.ids.filter((x) => x !== o)));
      if (best === cur) break;
      cur = best;
    }
    done.set(key(cur.ids), cur.ids);
    done.set(key(g.ids), g.ids);
  });
  return [...done.values()];
}

/* Proposition d'arbre : pour chaque général possible (du plus petit au plus gros), le groupe d'autres compteurs dont la
   somme colle à sa conso. Deux passages : d'abord les sommes complètes (écart ≤ tol), puis, avec les compteurs restants,
   les sommes partielles (partial : une part du général n'est pas sous-comptée, à vérifier).
   Un compteur n'est gardé que si la conso du général suit vraiment la sienne, ou si la somme tombe juste à 0,5 % près :
   des compteurs réguliers donnent facilement une somme proche par hasard. */
export function proposeTree(meters, S, { tol = 0.06, maxKids = 20, minMonths = 6, minShare = 0.5 } = {}) {
  const C = new Map(meters.map((m) => [m.id, clean(S.get(m.id) || [])]));
  const mean = (id) => { const v = C.get(id).filter((x) => x >= 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const order = meters.filter((m) => mean(m.id) > 0).sort((a, b) => mean(a.id) - mean(b.id));
  const childOf = new Map(), props = [];
  const under = (id, top) => { for (let x = childOf.get(id); x; x = childOf.get(x)) if (x === top) return true; return false; };

  const judge = (p, ids, partial) => {
    let set = [...ids];
    while (set.length) {
      const ks = set.map((id) => C.get(id)), f = fit(p, ks.reduce((s, k) => s.map((v, i) => v + k[i])));
      if (!f || f.n < Math.max(partial ? 10 : minMonths, set.length + (partial ? 6 : 3))) return null;
      const W = weights(p, ks);
      const bad = set.map((id, i) => {
        const w = W && W[i], off = w ? Math.abs(w.w - f.slope) : Infinity;
        if (w && w.se <= (partial ? 0.15 : 0.2)) return off <= (partial ? 0.25 : 0.3) ? 0 : off;
        return !partial && f.err <= 0.005 ? 0 : 1 + (w ? w.se : 1);
      });
      const worst = Math.max(...bad);
      if (!worst) {
        if (f.err > 0.005 && (f.miss * f.n) / (f.n - set.length - 1) > 0.2) return null;
        const ok = partial ? set.length >= 2 && f.err > tol && f.share >= minShare && f.share <= 1 && f.disp <= 0.08 : f.err <= tol && (set.length >= 2 || f.err <= tol / 4);
        return ok ? { set, f } : null;
      }
      set = set.filter((_, i) => i !== bad.indexOf(worst));
    }
    return null;
  };

  [false, true].forEach((partial) => order.forEach((m) => {
    if (props.some((x) => x.parent === m.id)) return;
    const p = C.get(m.id);
    const cand = order.filter((c) => {
      if (c.id === m.id || childOf.has(c.id) || under(m.id, c.id) || (c.unit || '') !== (m.unit || '')) return false;
      const f = fit(p, C.get(c.id)); if (!f || f.n < minMonths || f.share > 1.02) return false;
      return C.get(c.id).filter((v, i) => p[i] > 0 && v > p[i] * 1.06).length <= f.n * 0.1;
    });
    if (!cand.length) return;
    const ks = cand.map((c) => C.get(c.id));
    const by = (k) => (s, n) => { const f = fit(p, s); return f && f.n >= Math.max(minMonths, n + 3) && f.share <= 1 + tol ? f[k] : Infinity; };
    const groups = [...searchGroups(p, ks, by('disp'), maxKids), ...(partial ? [] : searchGroups(p, ks, by('err'), maxKids))];
    const best = groups.map((g) => judge(p, g.map((i) => cand[i].id), partial)).filter(Boolean).sort((a, b) => a.f.disp - b.f.disp || a.f.err - b.f.err)[0];
    if (!best) return;
    props.push({ parent: m.id, kids: best.set, err: Math.round(best.f.err * 1000) / 10, months: best.f.n, partial, share: Math.round(best.f.share * 100) });
    best.set.forEach((id) => childOf.set(id, m.id));
  }));
  return props.sort((a, b) => a.partial - b.partial || a.err - b.err);
}

/* Trait d'équerre à coins arrondis passant par ces points */
export function elbow(pts, r = 8) {
  const P = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.5);
  const f = (v) => Math.round(v * 10) / 10;
  let d = `M${f(P[0][0])},${f(P[0][1])}`;
  for (let i = 1; i < P.length - 1; i++) {
    const [a, b, z] = [P[i - 1], P[i], P[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lz = Math.hypot(z[0] - b[0], z[1] - b[1]), k = Math.min(r, la / 2, lz / 2);
    d += ` L${f(b[0] + (a[0] - b[0]) * k / la)},${f(b[1] + (a[1] - b[1]) * k / la)} Q${f(b[0])},${f(b[1])} ${f(b[0] + (z[0] - b[0]) * k / lz)},${f(b[1] + (z[1] - b[1]) * k / lz)}`;
  }
  return d + ` L${f(P[P.length - 1][0])},${f(P[P.length - 1][1])}`;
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
      if (u.n) { links.push({ from: n.m.id, to: u.n.m.id, d: elbow([[mid, y1], [mid, my], [mids[i], my], [mids[i], next]]) }); return; }
      const cx = at.get(u.stack[0].m.id).x, tx = cx - IN + 4;
      u.stack.forEach((k) => { const ky = at.get(k.m.id).y + h(k) / 2; links.push({ from: n.m.id, to: k.m.id, d: elbow([[mid, y1], [mid, my], [tx, my], [tx, ky], [cx, ky]]) }); });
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

/* Disposition compacte, pour les grands arbres : le général en haut, dessous des colonnes d'au plus maxH de haut ;
   dans une colonne, chaque sous-général a ses propres compteurs juste sous lui, en retrait. Même résultat que layTree. */
export function hangTree(roots, { W, heightOf, maxH, gap = 16, rowGap = 30, stackGap = 8, rootGap = 24, maxW = Infinity }) {
  const at = new Map(), links = [], IN = 22;
  const h = (n) => heightOf(n.m.id);
  const tall = (n) => n.kids.reduce((t, k) => t + stackGap + tall(k), h(n));
  const deep = (n) => n.kids.reduce((t, k) => Math.max(t, 1 + deep(k)), 0);
  const hang = (n, x, y) => {
    at.set(n.m.id, { x, y });
    let cy = y + h(n) + stackGap;
    n.kids.forEach((k) => {
      const ky = cy + h(k) / 2;
      links.push({ from: n.m.id, to: k.m.id, d: elbow([[x + 10, y + h(n)], [x + 10, ky], [x + IN, ky]]) });
      cy = hang(k, x + IN, cy);
    });
    return cy;
  };
  let x = 0, y = 0, width = 0, bottom = 0;
  roots.forEach((n) => {
    const colsOf = []; let used = Infinity;
    n.kids.forEach((k) => { const t = tall(k); if (used + stackGap + t > maxH) { colsOf.push([]); used = -stackGap; } colsOf[colsOf.length - 1].push(k); used += stackGap + t; });
    const wide = colsOf.map((l) => IN + W + IN * Math.max(...l.map(deep)));
    const w = Math.max(W, wide.reduce((t, v) => t + v + gap, -gap));
    if (x && x + w > maxW) { x = 0; y = bottom + rootGap; }
    const rx = x + (w - W) / 2, mid = rx + W / 2, y1 = y + h(n), next = y1 + rowGap, my = (y1 + next) / 2;
    at.set(n.m.id, { x: rx, y });
    bottom = Math.max(bottom, y1);
    let cx = x;
    colsOf.forEach((l, i) => {
      let cy = next; const tx = cx + 4;
      l.forEach((k) => {
        const ky = cy + h(k) / 2;
        links.push({ from: n.m.id, to: k.m.id, d: elbow([[mid, y1], [mid, my], [tx, my], [tx, ky], [cx + IN, ky]]) });
        cy = hang(k, cx + IN, cy);
      });
      bottom = Math.max(bottom, cy - stackGap);
      cx += wide[i] + gap;
    });
    width = Math.max(width, x + w);
    x += w + rootGap;
  });
  return { at, links, width, height: bottom };
}
