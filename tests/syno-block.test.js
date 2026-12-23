import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { synoSvg, synoOptions, synoHost } from '../src/core/syno-block.js';

const meter = (id, name, kids = []) => ({ id, name, clientId: 'S', energyType: 'EAU FROIDE', unit: 'm³', isGeneral: kids.length > 0, isCalculated: false, linkedMeters: kids });
const readings = Object.entries({ g: 1000, a: 320, b: 660, c: 400, d: 180, z: 7 })
  .flatMap(([id, v]) => [{ meterId: id, period: '2026-10-01', indexValue: 0 }, { meterId: id, period: '2026-11-01', indexValue: v }]);
const data = {
  meters: [meter('g', 'G', ['a', 'b']), meter('a', 'A'), meter('b', 'B', ['c', 'd']), meter('c', 'C'), meter('d', 'D'), meter('z', 'Z')],
  readings, generalConsumptions: [],
};
const o = { site: 'S', energy: 'EAU FROIDE', bat: 'all', root: '', period: '2026-10-01' };
const EMPTY = 'Aucun lien entre compteurs';

describe('bloc synoptique : dessin', () => {
  it('arbre complet : valeurs, bilan, sans les compteurs non rattachés', () => {
    const svg = synoSvg(data, o);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('98 %');
    expect(svg).toContain('Non sous-compté');
    expect(svg).toContain('>D<');
    expect(svg).not.toContain('>Z<');
  });
  it('un compteur et ses sous-compteurs directs', () => {
    const svg = synoSvg(data, { ...o, root: 'g' });
    expect(svg).toContain('>B<');
    expect(svg).not.toContain('>C<');
  });
  it('mois sans relevé : tiret, jamais NaN', () => {
    const svg = synoSvg(data, { ...o, period: '2027-05-01' });
    expect(svg).toContain('—');
    expect(svg).not.toContain('NaN');
  });
  it('compteur absent ou aucun lien : message', () => {
    expect(synoSvg(data, { ...o, root: 'absent' })).toContain(EMPTY);
    expect(synoSvg({ ...data, meters: data.meters.map((m) => ({ ...m, linkedMeters: [] })) }, o)).toContain(EMPTY);
  });
  it('filtre bâtiment : mêmes chiffres que l’écran (sous-compteurs du bâtiment seulement)', () => {
    const meters = [meter('p', 'B1 – P', ['a', 'b']), meter('a', 'B1 – A'), meter('b', 'B2 – B')];
    const d = { meters: meters.map((m) => (m.id === 'p' ? { ...m, isCalculated: true } : m)), readings: readings.filter((r) => r.meterId === 'a' || r.meterId === 'b'), generalConsumptions: [] };
    const svg = synoSvg(d, { ...o, bat: 'B1' });
    expect(svg).not.toContain('980');
  });
  it('liste des consommations générales absente : le bloc fonctionne quand même', async () => {
    const host = synoHost({ load: async (k) => { if (k === 'generalConsumptions') throw new Error('404'); } }, data);
    await expect(host.load()).resolves.toBeUndefined();
  });
  it('nom long : affiché en entier sur plusieurs lignes, cartes sans chevauchement', () => {
    const name = 'ESSEC – COMPTEUR EAU GENERALE RECUPERATION PIERRE NANTERME (CCL)';
    const svg = synoSvg({ ...data, meters: data.meters.map((m) => (['a', 'c'].includes(m.id) ? { ...m, name } : m)) }, o);
    const texts = [...svg.matchAll(/fill="#1F2937">([^<]*)</g)].map((x) => x[1]);
    expect(texts.join(' ')).toContain(name); expect(svg).not.toContain('…');
    const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="9"/g)].map((r) => r.slice(1).map(Number));
    expect(rects).toHaveLength(5);
    rects.forEach((r, i) => rects.slice(i + 1).forEach((q) => expect(r[0] + r[2] <= q[0] || q[0] + q[2] <= r[0] || r[1] + r[3] <= q[1] || q[1] + q[3] <= r[1]).toBe(true)));
  });
  it('rapport : une dizaine de compteurs lisibles dans un bloc pleine page, un bloc plus grand donne un texte plus grand', () => {
    const ids = Array.from({ length: 9 }, (_, i) => 'k' + i);
    const meters = [meter('g', 'ESSEC – COMPTEUR EAU GENERALE', ['b', ...ids]), meter('b', 'ESSEC – COMPTEUR EAU GENERALE RGT', ['c', 'd']), meter('c', 'ESSEC – COMPTEUR RGT (TOUR)'), meter('d', 'ESSEC – COMPTEUR SG RGT'), ...ids.map((i) => meter(i, 'ESSEC – COMPTEUR RECUPERATION EP ' + i))];
    const txt = (w, h) => Number(/data-txt="([\d.]+)"/.exec(synoSvg({ ...data, meters }, { ...o, w, h }))[1]);
    expect(txt(1182, 558)).toBeGreaterThanOrEqual(12); expect(txt(1182, 558)).toBeGreaterThan(txt(600, 300));
  });
  it('les noms sont échappés', () => {
    const meters = data.meters.map((m) => (m.id === 'a' ? { ...m, name: 'A<&"' } : m));
    expect(synoSvg({ ...data, meters }, o)).toContain('A&lt;&amp;&quot;');
  });
  it('options du site et hôte pour l’éditeur', async () => {
    expect(synoOptions(data, 'S').energies).toEqual(['EAU FROIDE']);
    expect(synoOptions(data, 'S').roots.map((r) => r.id)).toEqual(['g', 'b']);
    const asked = [];
    const host = synoHost({ load: async (k) => { asked.push(k); } }, data);
    await host.load();
    expect(asked).toEqual(['meters', 'readings', 'generalConsumptions']);
    expect(host.svg(o)).toBe(synoSvg(data, o));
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
const block = { type: 'syno', energy: '', bat: 'all', root: '' };
const R = { pages: [{ blocks: [block] }] };
const lists = { energies: ['EAU FROIDE'], bats: ['B "1"'], roots: [{ id: 'g', name: '<img src=x>', energy: 'EAU FROIDE' }] };
let loads = 0;
const fake = { load: async () => { loads++; }, options: () => lists, svg: (x) => `<svg>${x.period}|${x.site}</svg>` };

describe('bloc synoptique : éditeur', () => {
  it('sans la plateforme ou si la lecture échoue : message', async () => {
    expect(open(undefined).syno(block, 'prev')).toContain('Compteurs indisponibles');
    const L = open({ ...fake, load: async () => { throw new Error('403'); } });
    await L.synoReady(R);
    expect(L.syno(block, 'prev')).toContain('Compteurs indisponibles');
  });
  it('les compteurs ne sont lus que si un bloc synoptique existe', async () => {
    loads = 0;
    const L = open(fake);
    await L.load();
    await L.synoReady({ pages: [{ blocks: [] }] });
    expect(loads).toBe(0);
    expect(L.syno(block, 'prev')).toContain('Lecture des compteurs');
    await L.synoReady(R);
    expect(loads).toBe(1);
  });
  it('dessine le dernier mois de la période', async () => {
    const L = open(fake);
    await L.synoReady(R);
    expect(L.syno(block, 'prev')).toBe('<svg>2026-11-01|S</svg>');
    expect(L.syno(block, 'q')).toBe('<svg>2026-09-01|S</svg>');
  });
  it('l’export fige un dessin par période, retrouvé quelle que soit la date d’ouverture', async () => {
    const L = open(fake);
    await L.synoReady(R);
    const snap = L.snapshot(R);
    expect(snap.SYNO[JSON.stringify(['', 'all', '', 'prev'])]).toBe('<svg>2026-11-01|S</svg>');
    expect(snap.SYNO[JSON.stringify(['', 'all', '', 'q'])]).toBe('<svg>2026-09-01|S</svg>');
  });
  it('listes du panneau : noms échappés, choix « Sans bâtiment »', async () => {
    const L = open(fake);
    await L.synoReady(R);
    const fields = L.synoFields({ ...block, bat: 'B "1"' });
    expect(JSON.stringify(fields)).not.toContain('<img');
    const bat = fields.find((x) => x[1] === 'bat');
    expect(bat[2]).toBe('B &quot;1&quot;');
    expect(bat[3].map((o) => o[0])).toEqual(['all', 'B &quot;1&quot;', '__none__']);
  });
});
