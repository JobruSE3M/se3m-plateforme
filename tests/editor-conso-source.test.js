/* Source « Consommations » des blocs de rapport : lignes calculées, totaux sans double compte, mois partiels, pages masquées. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { consoRows } from '../src/core/conso-block.js';

const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
const SITE = 'Site - 1';
const meter = (id, name, o = {}) => ({ id, name, clientId: SITE, energyType: 'EAU FROIDE', unit: 'm³', isGeneral: false, linkedMeters: [], ...o });
const now = new Date();
const per = (n) => { const d = new Date(now.getFullYear(), now.getMonth() + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
// relevés de M-26 à M : la dernière conso est celle du mois précédent
const flat = (id, v) => Array.from({ length: 27 }, (_, i) => ({ meterId: id, period: per(i - 26), indexValue: i * v }));
const base = () => ({
  meters: [meter('g', 'Général', { isGeneral: true, isCalculated: false, linkedMeters: ['a', 'b'] }), meter('a', 'Cuisine'), meter('b', 'Sanitaires'), meter('s', 'Seul'), meter('e', 'TGBT', { energyType: 'ELECTRICITE', unit: 'kWh' }), meter('x', 'Autre site', { clientId: 'T' })],
  readings: [...flat('g', 20), ...flat('a', 10), ...flat('b', 7), ...flat('s', 5), ...flat('e', 100), ...flat('x', 999)],
  generalConsumptions: [],
});
async function open(data) {
  const synoptic = { load: async () => {}, rows: (site) => consoRows(data, site) };
  const window = { parent: { SE3M_HOST: { site: SITE, synoptic } }, StudioAPI: async () => [], render() {} };
  const document = { head: { insertAdjacentHTML() {} }, activeElement: null, addEventListener() {} };
  new Function('window', 'location', 'document', 'addEventListener', src)(window, { search: '' }, document, () => {});
  await window.LIVE.loadConso();
  return window.LIVE;
}
const kpi = (o) => ({ id: 'k', type: 'kpi', src: 'Consommations', agg: 'sum', col: 'Conso', energy: 'EAU FROIDE', ...o });

describe('lignes de consommation', () => {
  it('site du rapport seulement, mois consommé, rattachement', () => {
    const last = consoRows(base(), SITE).filter((r) => r.mois === per(-1));
    expect(last.map((r) => [r.compteur, r.type, r.total, r.conso])).toEqual([
      ['TGBT', 'Compteur', 'Oui', 100], ['Cuisine', 'Sous-compteur', 'Non', 10], ['Général', 'Général', 'Oui', 20], ['Sanitaires', 'Sous-compteur', 'Non', 7], ['Seul', 'Compteur', 'Oui', 5]]);
    expect(consoRows({ meters: [], readings: [] }, SITE)).toEqual([]);
  });
});

describe('blocs branchés sur les consommations', () => {
  it('total = compteurs de tête d’une seule énergie ; compteurs cochés à la place', async () => {
    const L = await open(base());
    const k = kpi(); L.fill(k, 'prev', []);
    expect([k.value, k.note, k.unit]).toEqual(['25 m³', '', undefined]);
    const c = kpi({ meters: ['a'] }); L.fill(c, 'prev', []);
    expect(c.value).toBe('10 m³');
    const g = { id: 'g', type: 'chart', kind: 'bar', src: 'Consommations', energy: 'EAU FROIDE', xcol: 'Compteur', series: [{ name: 'Conso', agg: 'sum', col: 'Conso' }] };
    L.fill(g, 'prev', []);
    expect(Object.fromEntries(g.x.map((x, i) => [x, g.series[0].data[i]]))).toEqual({ Général: 20, Seul: 5 });
  });
  it('compteur sans relevé : total annoncé comme partiel', async () => {
    const d = base(); d.readings = d.readings.filter((r) => !(r.meterId === 's' && r.period === per(0)));
    const L = await open(d), k = kpi(); L.fill(k, 'prev', []);
    expect([k.value, k.note]).toEqual(['20 m³', 'Total partiel : 1 compteur sans relevé']);
  });
  it('conso incohérente écartée du total', async () => {
    const d = base(); d.readings.find((r) => r.meterId === 's' && r.period === per(0)).indexValue = 1;
    const L = await open(d), k = kpi(); L.fill(k, 'prev', []);
    expect(k.value).toBe('20 m³');
  });
  it('noms clairs, identifiant du compteur absent des colonnes', async () => {
    const L = await open(base());
    expect(['GS_Devis', 'GS_Entries', 'GS_Gmao_Corr', 'GS_Gmao_Prev', 'Consommations'].map(L.srcName)).toEqual(['Devis', 'Événements', 'DI (correctif)', 'Préventif', 'Consommations']);
    expect(L.colsOf('Consommations')).not.toContain('id');
  });
  it('pages masquées gardées à l’enregistrement, sans données calculées', async () => {
    const L = await open(base()), k = kpi(); L.fill(k, 'prev', []);
    const out = L.strip({ pages: [], off: { Consommations: [{ at: 3, page: { title: 'C', blocks: [k] } }] } });
    const saved = out.off.Consommations[0];
    expect([saved.at, saved.page.title, saved.page.blocks[0].energy, 'value' in saved.page.blocks[0]]).toEqual([3, 'C', 'EAU FROIDE', false]);
  });
  it('KPI : valeur N-1 et évolution en %, rien de calculé à l’enregistrement', async () => {
    const d = base(); d.readings = d.readings.map((r) => (r.meterId === 's' && r.period === per(0) ? { ...r, indexValue: r.indexValue + 5 } : r));
    const L = await open(d), n1 = kpi({ show: 'n1' }), evo = kpi({ show: 'evo', cmp: 'n1', sub: 'N-1 : vieux' });
    L.fill(n1, 'prev', []); L.fill(evo, 'prev', []);
    expect([n1.value, n1.note, evo.value, evo.evo, evo.note, evo.sub]).toEqual(['25 m³', '', '+20,00 %', 20, '', undefined]);
    const out = L.strip({ pages: [{ blocks: [evo] }] }).pages[0].blocks[0];
    expect([out.show, 'evo' in out, 'value' in out]).toEqual(['evo', false, false]);
  });
  it('évolution : relevé manquant une des deux années annoncé, pas de N-1 = tiret', async () => {
    const d = base(); d.readings = d.readings.filter((r) => !(r.meterId === 's' && r.period === per(-12)));
    let L = await open(d); const a = kpi({ show: 'evo' }); L.fill(a, 'prev', []);
    expect([a.value, a.note]).toEqual(['+25,00 %', 'Comparaison partielle : 1 compteur sans relevé une des deux années']);
    const e = base(); e.readings = e.readings.filter((r) => r.period >= per(-6));
    L = await open(e); const b = kpi({ show: 'evo' }), n = kpi({ show: 'n1' }); L.fill(b, 'prev', []); L.fill(n, 'prev', []);
    expect([b.value, n.value]).toEqual(['—', '—']);
  });
  it('filtre bâtiment : total du bâtiment sans double compte, même sous un général du site ; les bâtiments font le total', async () => {
    const d = base();
    d.meters = [meter('g', 'Général site', { isGeneral: true, isCalculated: false, linkedMeters: ['a', 'b'] }), meter('a', 'Tour – Général', { isGeneral: true, isCalculated: false, linkedMeters: ['s'] }), meter('s', 'Tour – Cuisine'), meter('b', 'Annexe – Eau')];
    d.readings = [...flat('g', 17), ...flat('a', 10), ...flat('s', 5), ...flat('b', 7)];
    const L = await open(d), val = (o) => { const k = kpi(o); L.fill(k, 'prev', []); return k.value; };
    expect([val({}), val({ bat: 'Tour' }), val({ bat: 'Annexe' }), val({ bat: 'Tour', energy: undefined }), val({ bat: 'Tour', meters: ['s'] }), val({ bat: 'Absent' })])
      .toEqual(['17 m³', '10 m³', '7 m³', '10 m³', '5 m³', '—']);
    expect(L.colsOf('Consommations')).toContain('Bâtiment');
    expect(L.colsOf('Consommations')).not.toContain('totalBat');
  });
});
