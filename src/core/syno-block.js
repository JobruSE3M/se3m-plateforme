/* Bloc « Synoptique » de l'éditeur de rapport : dessin SVG de l'arbre des compteurs (lecture seule).
   Mêmes calculs que Gestion de site › Synoptique. Couleurs en dur : le fichier exporté n'a pas les variables CSS. */
import { ENERGY_TYPES, ENERGY_LABEL, ENERGY_COLOR, batsOf, inBat, energyIndex, chartConso, linkedOf, isCalculated } from './meters.js';
import { buildTree, balance, withLinks, stackTree } from './synoptic.js';
import { consoHtml, consoChoices } from './conso-block.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const STATE = { ok: '#639922', under: '#E08A00', over: '#C0392B' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
// SVG ne revient pas à la ligne tout seul : nom complet coupé en lignes, largeur estimée (police 12)
const wide = (s) => [...s].reduce((t, c) => t + (/[MW@]/.test(c) ? 11 : /[A-ZÀ-Þ–—]/.test(c) ? 8.6 : /[ .,;:'()|ilj]/.test(c) ? 4 : 6.8), 0);
const wrap = (name, max) => {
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

export function synoSvg(data, { site, energy, bat, root, period }) {
  const all = (data.meters || []).filter((m) => m.clientId === site);
  const links = linksOf(all);
  const picked = root ? all.find((m) => m.id === root) : null;
  const en = energy || (picked && picked.energyType) || ENERGY_TYPES.find((e) => all.some((m) => m.energyType === e && links.has(m.id)));
  const ms = all.filter((m) => m.energyType === en && inBat(m, bat));
  const readings = data.readings || [], gc = data.generalConsumptions || [];
  const hasOwn = (id) => readings.some((r) => r.meterId === id);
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

  const W = 200, GX = 50, TOP = 30, LH = 15;
  const flat = [], names = new Map();
  let maxD = 0;
  const walk = (n) => { flat.push(n); maxD = Math.max(maxD, n.depth); names.set(n.m.id, wrap(n.m.name, W - 32)); n.kids.forEach(walk); };
  roots.forEach(walk);
  const more = (id) => (names.get(id).length - 1) * LH, high = (id) => 82 + more(id);
  const { top, height: treeH } = stackTree(roots, high, 14, 29);
  const xy = (n) => [1 + n.depth * (W + GX), TOP + top.get(n.m.id)];
  const color = ENERGY_COLOR[en] || '#2E6FE8';
  const paths = flat.flatMap((n) => n.kids.map((k) => {
    const [ax, ay] = xy(n), [zx, zy] = xy(k), x1 = ax + W, y1 = ay + high(n.m.id) / 2, y2 = zy + high(k.m.id) / 2, mx = (x1 + zx) / 2;
    return `<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${zx},${y2}" fill="none" stroke="${color}" stroke-width="2"/>`;
  })).join('');
  const cards = flat.map((n) => {
    const m = n.m, [x, y0] = xy(n), y = y0 + more(m.id), kids = n.kids.map((k) => k.m);
    // les sous-compteurs d'un nœud comptent dans le bilan même quand l'affichage les masque
    const under = (links.get(m.id) || []).map((id) => view.find((v) => v.id === id)).filter(Boolean);
    const c = chartConso(X, m, period);
    const b = under.length ? balance(X, m, under, period, true) : null;
    let foot = '';
    if (b && b.pct != null) {
      const txt = b.state === 'ok' ? `Σ sous-compteurs = ${nf(b.pct)} %` : b.state === 'over' ? `Σ dépasse de ${nf(-b.gap)} ${m.unit}` : `Non sous-compté : ${nf(b.gap)} ${m.unit}`;
      foot = `<rect x="${x + 10}" y="${y + 56}" width="${W - 20}" height="4" rx="2" fill="#E6E9EF"/><rect x="${x + 10}" y="${y + 56}" width="${(W - 20) * Math.min(100, Math.max(0, b.pct)) / 100}" height="4" rx="2" fill="${STATE[b.state]}"/><text x="${x + 10}" y="${y + 74}" font-size="11" fill="${STATE[b.state]}">${esc(txt)}</text>`;
    } else if (kids.length && isCalculated(m)) foot = `<text x="${x + 10}" y="${y + 74}" font-size="11" fill="#6B7280">Calculé = Σ des sous-compteurs</text>`;
    return `<g><title>${esc(m.name)}</title><rect x="${x}" y="${y0}" width="${W}" height="${high(m.id)}" rx="9" fill="#FFFFFF" stroke="#D5DAE3"/><circle cx="${x + 14}" cy="${y0 + 18}" r="4" fill="${color}"/>${names.get(m.id).map((l, i) => `<text x="${x + 24}" y="${y0 + 22 + i * LH}" font-size="12" fill="#4B5563">${esc(l)}</text>`).join('')}<text x="${x + 10}" y="${y + 46}" font-size="17" font-weight="700" fill="#111827">${c == null ? '—' : `${esc(nf(c))} ${esc(m.unit)}`}</text>${foot}</g>`;
  }).join('');
  const width = (maxD + 1) * (W + GX) - GX + 2, height = TOP + treeH + 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" font-family="inherit"><text x="1" y="16" font-size="14" font-weight="700" fill="#111827">${esc(title)}</text>${paths}${cards}</svg>`;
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
  };
}
