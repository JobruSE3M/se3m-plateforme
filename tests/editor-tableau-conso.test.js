/* Tableaux du RE : mois / N / N-1 / évolution, et mois × compteurs (source Consommations). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { consoRows } from '../src/core/conso-block.js';

const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
const SITE = 'Site - 1';
const meter = (id, name, o = {}) => ({ id, name, clientId: SITE, energyType: 'EAU FROIDE', unit: 'm³', isGeneral: false, linkedMeters: [], ...o });
const now = new Date();
const REF = `${now.getFullYear() - 1}-07-15`, Y = now.getFullYear() - 1; // période = juin, cumul = janvier à juin
// index relevé le mois m = conso du mois précédent ajoutée ; vals = consos de janvier Y-1 à juin Y (18 mois)
const readings = (id, vals) => { let t = 0; const at = (i) => { const d = new Date(Y - 1, i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; }; return [{ meterId: id, period: at(0), indexValue: 0 }, ...vals.map((v, i) => { t += v; return { meterId: id, period: at(i + 1), indexValue: t }; })]; };
const flat = (v, w = v) => Array.from({ length: 18 }, (_, i) => (i < 12 ? v : w));
async function open(data) {
  const window = { parent: { SE3M_HOST: { site: SITE, synoptic: { load: async () => {}, rows: (s) => consoRows(data, s) } } }, StudioAPI: async () => [], render() {} };
  const document = { head: { insertAdjacentHTML() {} }, activeElement: null, addEventListener() {} };
  new Function('window', 'location', 'document', 'addEventListener', src)(window, { search: '' }, document, () => {});
  await window.LIVE.loadConso(); window.LIVE.setOptions({ refDate: REF });
  return window.LIVE;
}
const base = () => ({ meters: [meter('g', 'Général', { isGeneral: true, isCalculated: false, linkedMeters: ['a', 'b'] }), meter('a', 'Eau – Cuisine'), meter('b', 'Eau – Cuisine')], readings: [...readings('g', flat(20, 25)), ...readings('a', flat(10)), ...readings('b', flat(7))], generalConsumptions: [] });
const T = (o) => ({ id: 't', type: 'table', src: 'Consommations', energy: 'EAU FROIDE', range: 'cumul', cols: [], ...o });

describe('mois / N / N-1 / évolution', () => {
  it('une ligne par mois et le total', async () => {
    const L = await open(base()), t = T({ vue: 'evo' }); L.fill(t, 'prev', []);
    expect(t.outCols).toEqual(['Mois', 'N', 'N-1', 'Évolution']);
    expect(t.rows).toHaveLength(6);
    expect(t.rows[0]).toEqual(['janvier', '25', '20', '+25,00 %']);
    expect(t.total).toEqual(['Total (m³)', '150', '120', '+25,00 %']);
    expect(t.note).toBe('');
  });
  it('mois sans relevé : tiret, total partiel, évolution sur les mois communs', async () => {
    const d = base(); d.readings = d.readings.filter((r) => !(r.meterId === 'g' && r.period === `${Y}-07-01`));
    const L = await open(d), t = T({ vue: 'evo' }); L.fill(t, 'prev', []);
    expect(t.rows[5]).toEqual(['juin', '—', '20', '—']);
    expect(t.total).toEqual(['Total (m³)', '125 *', '120', '+25,00 %']);
    expect(t.note).toContain('partiel');
  });
  it('compteurs ajoutés depuis : N-1 et évolution affichés, avec une note', async () => {
    // général calculé = ancien + neuf ; « neuf » n'est relevé que depuis janvier de l'année N
    const d = { meters: [meter('g', 'Général', { isGeneral: true, isCalculated: true, linkedMeters: ['a', 'b'] }), meter('a', 'Ancien'), meter('b', 'Neuf')], readings: [...readings('a', flat(20)), ...readings('b', flat(30)).filter((r) => r.period >= `${Y}-01-01`)], generalConsumptions: [] };
    const L = await open(d), t = T({ vue: 'evo' }); L.fill(t, 'prev', []);
    expect(t.rows[0]).toEqual(['janvier', '50', '20', '+150,00 %']);
    expect(t.total).toEqual(['Total (m³)', '300', '120', '+150,00 %']);
    expect(t.note).toContain('ajoutés depuis');
    expect(L.colsOf('Consommations')).not.toContain('ajout');
  });
  it('pas de N-1 : tirets', async () => {
    const d = base(); d.readings = d.readings.filter((r) => r.period >= `${Y}-01-01`);
    const L = await open(d), t = T({ vue: 'evo' }); L.fill(t, 'prev', []);
    expect(t.rows[0]).toEqual(['janvier', '25', '—', '—']);
    expect(t.total).toEqual(['Total (m³)', '150', '—', '—']);
  });
});

describe('mois × compteurs', () => {
  it('rien de coché : tous les compteurs, même nom = deux colonnes, sans total entre compteurs', async () => {
    const L = await open(base()), t = T({ vue: 'compteurs' }); L.fill(t, 'prev', []);
    expect(t.outCols).toEqual(['Mois', 'Eau – Cuisine', 'Eau – Cuisine (2)', 'Général']);
    expect(t.rows[0]).toEqual(['janvier', '10', '7', '25']);
    expect(t.total).toEqual(['Total (m³)', '60', '42', '150']);
  });
  it('compteurs cochés : préfixe commun retiré des titres', async () => {
    const L = await open(base()), t = T({ vue: 'compteurs', meters: ['a', 'b'] }); L.fill(t, 'prev', []);
    expect(t.outCols.map((c) => t.heads[c] || c)).toEqual(['Mois', 'Cuisine', 'Cuisine (2)']);
  });
});

describe('mois × compteurs avec évolution de l’ensemble', () => {
  const E = (o) => T({ vue: 'compteurs', evol: true, meters: ['a', 'b'], ...o });
  it('total, N-1 et évolution après les compteurs', async () => {
    const d = base(); d.readings = [...readings('a', flat(10, 15)), ...readings('b', flat(8, 12))];
    const L = await open(d), t = E(); L.fill(t, 'prev', []);
    expect(t.outCols.map((c) => t.heads[c] || c)).toEqual(['Mois', 'Cuisine', 'Cuisine (2)', 'Total', 'Total N-1', 'Évolution']);
    expect(t.rows[0]).toEqual(['janvier', '15', '12', '27', '18', '+50,00 %']);
    expect(t.total).toEqual(['Total (m³)', '90', '72', '162', '108', '+50,00 %']);
    expect(t.note).toBe('');
    expect(L.strip({ pages: [{ blocks: [t] }] }).pages[0].blocks[0].evol).toBe(true);
    expect(L.colsOf('Consommations')).not.toContain('sur');
  });
  it('général affiché avec ses sous-compteurs : compté une seule fois', async () => {
    const L = await open(base()), t = E({ meters: ['g', 'a', 'b'] }); L.fill(t, 'prev', []);
    expect(t.rows[0].slice(-3)).toEqual(['25', '20', '+25,00 %']);
    expect(t.note).toContain('déjà comptés');
  });
  it('colonne masquée : hors du total', async () => {
    const L = await open(base()), t = E({ hide: ['Eau – Cuisine (2)'] }); L.fill(t, 'prev', []);
    expect(t.rows[0].slice(-3)).toEqual(['10', '10', '0,00 %']);
  });
  it('N-1 absent : tirets ; compteur manquant un mois : étoile et note', async () => {
    const d = base(); d.readings = d.readings.filter((r) => r.period >= `${Y}-01-01`);
    const L = await open(d), t = E(); L.fill(t, 'prev', []);
    expect(t.rows[0].slice(-3)).toEqual(['17', '—', '—']);
    expect(t.total.slice(-3)).toEqual(['102', '—', '—']);
    const e = base(); e.readings = e.readings.filter((r) => r.meterId !== 'b' || r.period >= `${Y}-01-01`);
    const M = await open(e), u = E(); M.fill(u, 'prev', []);
    expect(u.rows[0].slice(-3)).toEqual(['17', '10 *', '+70,00 %']);
    expect(u.total.slice(-3)).toEqual(['102', '60 *', '+70,00 %']);
    expect(u.note).toContain('sans relevé ce mois-là');
  });
});

describe('graphique et enregistrement', () => {
  it('le cumul s’arrête au dernier mois relevé', async () => {
    const d = base(); d.readings = d.readings.filter((r) => r.period < `${Y}-06-01`);
    const L = await open(d), g = { id: 'g', type: 'chart', kind: 'bar', src: 'Consommations', energy: 'EAU FROIDE', range: 'cumul', xcol: 'Mois (mois)', series: [{ name: 'Cumul', agg: 'sum', col: 'Conso', cum: true, vide: true }] };
    L.fill(g, 'prev', []);
    expect(g.series[0].data).toEqual([25, 50, 75, 100, null, null]);
  });
  it('DJU : colonnes et séries depuis le rapport, mois absent = tiret', async () => {
    const L = await open(base()), mois = { [`${Y}-01`]: { v: 401.6 }, [`${Y - 1}-01`]: { v: 380 }, [`${Y}-02`]: { v: 300, manque: 2 } };
    L.setOptions({ refDate: REF, dju: { id: '1', nom: 'VILLE', base: 18, mois } });
    const t = T({ vue: 'evo', dju: true }); L.fill(t, 'prev', []);
    expect(t.outCols.slice(4)).toEqual(['DJU N', 'DJU N-1']);
    expect([t.rows[0].slice(4), t.rows[1].slice(4)]).toEqual([['402', '380'], ['300 *', '—']]);
    expect(t.total.slice(4)).toEqual(['702 *', '380 *']);
    expect(t.note).toContain('DJU base 18 · Météo-France, station VILLE');
    const g = { id: 'g', type: 'chart', kind: 'bar', src: 'Consommations', energy: 'EAU FROIDE', range: 'cumul', xcol: 'Mois (mois)', series: [{ name: 'N', agg: 'sum', col: 'Conso' }, { name: 'DJU N-1', dju: 'n1', type: 'line', axis: 1 }] };
    L.fill(g, 'prev', []);
    expect(g.series[1].data.slice(0, 2)).toEqual([380, null]);
    L.setOptions({ refDate: REF }); const u = T({ vue: 'evo', dju: true }); L.fill(u, 'prev', []);
    expect(u.outCols).toHaveLength(4);
  });
  it('rien de calculé dans le rapport enregistré', async () => {
    const L = await open(base()), t = T({ vue: 'evo' }); L.fill(t, 'prev', []);
    const s = L.strip({ pages: [{ blocks: [t] }] }).pages[0].blocks[0];
    expect(s.vue).toBe('evo');
    ['rows', 'outCols', 'total', 'heads', 'note'].forEach((k) => expect(k in s).toBe(false));
  });
});

describe('répartition du RE', () => {
  const P = (o) => ({ id: 'p', type: 'chart', kind: 'pie', src: 'Consommations', energy: 'EAU FROIDE', range: 'cumul', cat: 'Compteur', val: 'Conso', agg: 'sum', sous: true, ...o });
  it('rien de coché : les sous-compteurs ; compteurs cochés : ceux-là ; aucun sous-compteur : les compteurs du total', async () => {
    const d = base(); d.meters[2].name = 'Eau – Bar';
    const L = await open(d), p = P(), q = P({ meters: ['g'] }); L.fill(p, 'prev', []); L.fill(q, 'prev', []);
    expect(p.data).toEqual([['Eau – Bar', 42], ['Eau – Cuisine', 60]]);
    expect(q.data).toEqual([['Général', 150]]);
    d.meters[0].linkedMeters = [];
    const M = await open(d), r = P(); M.fill(r, 'prev', []);
    expect(r.data).toHaveLength(3);
  });
});
