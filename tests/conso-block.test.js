import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { consoHtml, consoChoices } from '../src/core/conso-block.js';
import { synoHost } from '../src/core/syno-block.js';

const meter = (id, name, o = {}) => ({ id, name, clientId: 'S', energyType: 'EAU FROIDE', unit: 'm³', isGeneral: false, linkedMeters: [], ...o });
// index mensuels : conso = step chaque mois, relevés de sept. 2024 à déc. 2026 (le relevé de déc. donne la conso de nov.)
const months = Array.from({ length: 28 }, (_, i) => { const d = new Date(2024, 8 + i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; });
const series = (meterId, step) => months.map((period, i) => ({ meterId, period, indexValue: i * step(period) }));
const flat = (id, v) => months.map((period, i) => ({ meterId: id, period, indexValue: i * v }));
const data = {
  meters: [meter('a', 'Cuisine'), meter('b', 'Sanitaires'), meter('e', 'TGBT', { energyType: 'ELECTRICITE', unit: 'kWh' }), meter('x', 'Autre site', { clientId: 'T' })],
  readings: [...flat('a', 10), ...flat('b', 7)],
  generalConsumptions: [],
};
const o = { site: 'S', energy: 'EAU FROIDE', meters: ['a'], view: 'courbe', period: '2026-11-01' };
const cells = (html) => [...html.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map((m) => m[1]);

describe('bloc consommations : choix', () => {
  it('énergies du site et compteurs de l’énergie (la première par défaut)', () => {
    const c = consoChoices(data, 'S', '');
    expect(c.energies).toEqual(['ELECTRICITE', 'EAU FROIDE']);
    expect(c.meters).toEqual([{ id: 'e', name: 'TGBT' }]);
    expect(consoChoices(data, 'S', 'EAU FROIDE').meters.map((m) => m.id)).toEqual(['a', 'b']);
  });
});

describe('bloc consommations : dessin', () => {
  it('rien de coché : message', () => {
    expect(consoHtml(data, { ...o, meters: [] })).toContain('Coche les compteurs');
    expect(consoHtml(data, { ...o, meters: ['x', 'e'] })).toContain('Coche les compteurs');
  });
  it('courbe : seulement les compteurs cochés, N et N-1', () => {
    const h = consoHtml(data, o);
    expect(h).toContain('<svg');
    expect(h).toContain('Cuisine');
    expect(h).not.toContain('Sanitaires');
    expect(h).toContain('stroke-dasharray');
    expect(h).toContain('déc. 2025 → nov. 2026');
    expect(h).not.toContain('NaN');
  });
  it('tableau : une ligne N et une ligne N-1 par compteur, totaux et écart', () => {
    const h = consoHtml(data, { ...o, view: 'table', meters: ['b', 'a'] });
    expect(cells(h)).toContain('120'); // 12 × 10
    expect(cells(h)).toContain('84'); // 12 × 7
    expect(cells(h).filter((c) => c === '0 %')).toHaveLength(2);
    expect(h.indexOf('Cuisine')).toBeLessThan(h.indexOf('Sanitaires'));
  });
  it('mois manquant : tiret, total marqué partiel, pas d’écart', () => {
    const d = { ...data, readings: data.readings.filter((r) => r.period !== '2026-10-01') };
    const h = consoHtml(d, { ...o, view: 'table' });
    expect(cells(h)).toContain('—');
    expect(cells(h)).toContain('100 *'); // sept. et oct. non calculables
    expect(cells(h)).not.toContain('0 %');
    expect(h).toContain('* total partiel');
  });
  it('compteur sans aucun relevé : total vide, jamais 0', () => {
    const h = consoHtml({ ...data, readings: [] }, { ...o, view: 'table' });
    expect(cells(h)).not.toContain('0');
    expect(consoHtml({ ...data, readings: [] }, o)).not.toContain('NaN');
  });
  it('compteur général calculé : Σ des sous-compteurs', () => {
    const d = { ...data, meters: [...data.meters, meter('g', 'Général', { isGeneral: true, isCalculated: true, linkedMeters: ['a', 'b'] })] };
    expect(cells(consoHtml(d, { ...o, view: 'table', meters: ['g'] }))).toContain('204');
  });
  it('les noms sont échappés', () => {
    const d = { ...data, meters: [meter('a', 'A<&"')] };
    expect(consoHtml(d, o)).toContain('A&lt;&amp;&quot;');
  });
  it('hôte de l’éditeur', () => {
    const host = synoHost({}, data);
    expect(host.conso(o)).toBe(consoHtml(data, o));
    expect(host.meters('S', 'EAU FROIDE').meters).toHaveLength(2);
  });
});

/* ---------- côté éditeur (live.js) ---------- */
const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
function open(synoptic) {
  const window = { parent: { SE3M_HOST: { site: 'S', synoptic } }, StudioAPI: async () => [], render() {} };
  const document = { head: { insertAdjacentHTML() {} }, activeElement: null, getElementById: () => ({}) };
  new Function('window', 'location', 'document', src)(window, { search: '' }, document);
  window.LIVE.setOptions({ refDate: '2026-12-15' });
  return window.LIVE;
}
const block = { type: 'conso', energy: 'EAU FROIDE', meters: ['a'], view: 'table' };
const R = { pages: [{ blocks: [block] }] };
const fake = { load: async () => {}, conso: (x) => `<i>${x.period}|${x.site}|${x.meters}|${x.view}</i>`, meters: () => ({ energies: ['EAU FROIDE'], meters: [{ id: '"1"', name: '<img>' }] }) };

describe('bloc consommations : éditeur', () => {
  it('lit les compteurs puis dessine avec les compteurs cochés et la fin de période', async () => {
    const L = open(fake);
    expect(L.conso(block, 'prev')).toContain('Lecture des compteurs');
    await L.synoReady(R);
    expect(L.conso(block, 'prev')).toBe('<i>2026-11-01|S|a|table</i>');
  });
  it('sans la plateforme : message', () => {
    expect(open(undefined).conso(block, 'prev')).toContain('Compteurs indisponibles');
  });
  it('liste des compteurs du panneau : échappée', async () => {
    const L = open(fake);
    await L.synoReady(R);
    expect(L.consoChoices(block).meters).toEqual([['&quot;1&quot;', '&lt;img&gt;']]);
  });
  it('l’export présentation garde le bloc pour chaque période', async () => {
    const L = open(fake);
    await L.synoReady(R);
    expect(Object.values(L.snapshot(R).SYNO).join()).toContain('<i>2026-11-01|S|a|table</i>');
  });
});
