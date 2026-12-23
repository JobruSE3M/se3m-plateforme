/* Bloc « Synoptique » de l'éditeur de rapport : dessin SVG de l'arbre des compteurs (lecture seule).
   Mêmes calculs que Gestion de site › Synoptique. Couleurs en dur : le fichier exporté n'a pas les variables CSS. */
import { ENERGY_TYPES, ENERGY_LABEL, ENERGY_COLOR, batsOf, inBat, energyIndex, chartConso, linkedOf, isCalculated } from './meters.js';
import { buildTree, ownIds, balance, withLinks, layTree, hangTree } from './synoptic.js';
import { consoHtml, consoChoices, consoRows } from './conso-block.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const STATE = { ok: '#639922', under: '#E08A00', over: '#C0392B' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
// SVG ne revient pas à la ligne tout seul : nom complet coupé en lignes, largeur estimée (police 12 ; k = taille / 12)
const wide = (s) => [...s].reduce((t, c) => t + (/[MW@]/.test(c) ? 11 : /[A-ZÀ-Þ–—]/.test(c) ? 8.6 : /[ .,;:'()|ilj]/.test(c) ? 4 : 6.8), 0);
const wrap = (name, room, k = 1) => {
  const max = room / k;
  const out = []; let line = '';
  for (let w of String(name ?? '').split(/\s+/).filter(Boolean)) {
    if (line && wide(line + ' ' + w) <= max) { line += ' ' + w; continue; }
    if (line) out.push(line);
    while (wide(w) > max) { let n = w.length - 1; while (n > 1 && wide(w.slice(0, n)) > max) n--; out.push(w.slice(0, n)); w = w.slice(n); }
    line = w;
  }
  if (line || !out.length) out.push(line);
  return out;
};
const linksOf = (meters) => new Map(meters.map((m) => [m.id, linkedOf(m)]).filter(([, k]) => k.length));

export function synoOptions(data, site) {
  const ms = (data.meters || []).filter((m) => m.clientId === site);
  const { roots, childOf } = buildTree(ms, linksOf(ms));
  const parents = [];
  const walk = (n) => { if (n.kids.length) parents.push({ id: n.m.id, name: n.m.name, energy: n.m.energyType }); n.kids.forEach(walk); };
  roots.forEach(walk);
  return { energies: ENERGY_TYPES.filter((e) => ms.some((m) => m.energyType === e)), bats: batsOf(ms), roots: parents, linked: childOf.size };
}

export function synoSvg(data, { site, energy, bat, root, period, w = 880, h = 380 }) {
  const all = (data.meters || []).filter((m) => m.clientId === site);
  const links = linksOf(all);
  const picked = root ? all.find((m) => m.id === root) : null;
  const en = energy || (picked && picked.energyType) || ENERGY_TYPES.find((e) => all.some((m) => m.energyType === e && links.has(m.id)));
  const ms = all.filter((m) => m.energyType === en && inBat(m, bat));
  const readings = data.readings || [], gc = data.generalConsumptions || [];
  const own = ownIds(readings, gc), hasOwn = (id) => own.has(id);
  const view = withLinks(ms, links, hasOwn);
  const X = energyIndex({ meters: view, readings, generalConsumptions: gc });
  let { roots } = buildTree(view, links);
  // un compteur choisi d'une autre énergie que celle demandée est ignoré ; un compteur disparu donne le message
  if (root && !(picked && picked.energyType !== en)) {
    const find = (list) => list.reduce((f, n) => f || (n.m.id === root ? n : find(n.kids)), null);
    const n = find(roots);
    roots = n && n.kids.length ? [{ ...n, depth: 0, kids: n.kids.map((k) => ({ ...k, depth: 1, kids: [] })) }] : [];
  }
  const title = `${ENERGY_LABEL[en] || 'Synoptique'} · ${MOIS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
  if (!roots.length) return '<div class="hint">Aucun lien entre compteurs : réglez-les dans Gestion de site › Synoptique.</div>';

  const TOP = 30, F = 15, LH = 18, MAX = 1.2;
  const color = ENERGY_COLOR[en] || '#2E6FE8';
  const flat = [], info = new Map();
  const walk = (n) => {
    const m = n.m; flat.push(n);
    // les sous-compteurs d'un nœud comptent dans le bilan même quand l'affichage les masque
    const under = (links.get(m.id) || []).map((id) => view.find((v) => v.id === id)).filter(Boolean);
    const b = under.length ? balance(X, m, under, period, true) : null;
    const foot = b && b.pct != null ? (b.state === 'ok' ? `Σ sous-compteurs = ${nf(b.pct)} %` : b.state === 'over' ? `Σ dépasse de ${nf(-b.gap)} ${m.unit}` : `Non sous-compté : ${nf(b.gap)} ${m.unit}`)
      : n.kids.length && isCalculated(m) ? 'Calculé = Σ des sous-compteurs' : '';
    info.set(m.id, { c: chartConso(X, m, period), foot, bar: b && b.pct != null ? b : null });
    n.kids.forEach(walk);
  };
  roots.forEach(walk);
  // plusieurs dispositions essayées : on garde celle qui donne le texte le plus grand dans la place du bloc (w × h)
  let best = null;
  for (const W of [200, 175, 160, 185, 215, 230, 250, 265]) {
    const box = new Map(flat.map((n) => {
      const t = info.get(n.m.id), name = wrap(n.m.name, W - 32, F / 12), foot = t.foot ? wrap(t.foot, W - 20, 13 / 12) : [];
      const val = 25 + name.length * LH, bar = t.bar ? 10 : 0;
      return [n.m.id, { name, foot, val, bar, h: val + 10 + bar + foot.length * 16 + (foot.length ? 2 : 0) }];
    }));
    const heightOf = (id) => box.get(id).h, tries = [];
    for (const per of [0, 2, 3, 4, 5, 6, 8]) {
      const maxW = per * (W + 32);
      for (const cols of [4, 3, 5, 2, 6, 1, 8]) tries.push(layTree(roots, { W, heightOf, cols, gap: 12, rowGap: 24, stackGap: 6, rootGap: 20, maxW }));
      for (let maxH = 100; maxH <= 1500; maxH += 50) tries.push(hangTree(roots, { W, heightOf, maxH, maxW, gap: 10, rowGap: 24, stackGap: 6, rootGap: 20 }));
    }
    for (const l of tries) {
      const k = Math.min(w / (l.width + 2), h / (TOP + l.height + 2), MAX);
      if (!best || k > best.k + 0.01) best = { ...l, W, box, k };
    }
  }
  const { W, box, at, k } = best;
  const width = Math.max(best.width + 2, w / k), height = TOP + best.height + 2, X0 = (width - best.width) / 2;
  const paths = `<g transform="translate(${X0} ${TOP})" opacity="0.6">${best.links.map((l) => `<path d="${l.d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/>`).join('')}</g>`;
  const cards = flat.map(({ m }) => {
    const p = at.get(m.id), x = X0 + p.x, y = TOP + p.y, t = info.get(m.id), q = box.get(m.id), ink = t.bar ? STATE[t.bar.state] : '#6B7280';
    const by = y + q.val + 9;
    const bar = t.bar ? `<rect x="${x + 10}" y="${by}" width="${W - 20}" height="5" rx="2" fill="#E6E9EF"/><rect x="${x + 10}" y="${by}" width="${(W - 20) * Math.min(100, Math.max(0, t.bar.pct)) / 100}" height="5" rx="2" fill="${ink}"/>` : '';
    return `<g><title>${esc(m.name)}</title><rect x="${x}" y="${y}" width="${W}" height="${q.h}" rx="9" fill="#FFFFFF" stroke="#C3CAD6"/><circle cx="${x + 14}" cy="${y + 16}" r="4" fill="${color}"/>${q.name.map((l, i) => `<text x="${x + 24}" y="${y + 21 + i * LH}" font-size="${F}" fill="#1F2937">${esc(l)}</text>`).join('')}<text x="${x + 10}" y="${y + q.val}" font-size="19" font-weight="700" fill="#111827">${t.c == null ? '—' : `${esc(nf(t.c))} ${esc(m.unit)}`}</text>${bar}${q.foot.map((l, i) => `<text x="${x + 10}" y="${y + q.val + q.bar + 17 + i * 16}" font-size="13" fill="${ink}">${esc(l)}</text>`).join('')}</g>`;
  }).join('');
  // data-txt : taille des noms dans la page (repère 1280 × 720), sert à prévenir quand c'est trop petit
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" data-txt="${(F * k).toFixed(1)}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" font-family="inherit"><text x="1" y="16" font-size="17" font-weight="700" fill="#111827">${esc(title)}</text>${paths}${cards}</svg>`;
}

/* Exposé à l'iframe de l'éditeur (window.SE3M_HOST.synoptic) */
export function synoHost(store, st) {
  return {
    // comme l'écran Synoptique : les consommations générales sont facultatives
    load: async () => { await Promise.all([store.load('meters'), store.load('readings'), Promise.resolve(store.load('generalConsumptions')).catch(() => [])]); },
    options: (site) => synoOptions(st, site),
    svg: (opts) => synoSvg(st, opts),
    // bloc « Consommations » : mêmes listes
    meters: (site, energy) => consoChoices(st, site, energy),
    conso: (opts) => consoHtml(st, opts),
    // source « Consommations » des KPI, graphiques et tableaux
    rows: (site) => consoRows(st, site),
  };
}
