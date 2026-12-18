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
const o = { site: 'S', energy: 'EAU FROIDE', bat: 'all', root: '', period: '2026-11-01' };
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
  const window = { parent: { SE3M_HOST: { site: 'S', synoptic } }, StudioAPI: async () => [] };
  new Function('window', 'location', 'document', src)(window, { search: '' }, { head: { insertAdjacentHTML() {} } });
  window.LIVE.setOptions({ refDate: '2026-12-15' });
  return window.LIVE;
}
const fake = { load: async () => {}, options: () => ({ energies: [], bats: [], roots: [] }), svg: (x) => `<svg>${x.period}|${x.site}</svg>` };
const block = { type: 'syno', energy: '', bat: 'all', root: '' };

describe('bloc synoptique : éditeur', () => {
  it('sans la plateforme ou si la lecture échoue : message', async () => {
    expect(open(undefined).syno(block, 'prev')).toContain('Compteurs indisponibles');
    const L = open({ ...fake, load: async () => { throw new Error('403'); } });
    await L.load();
    expect(L.syno(block, 'prev')).toContain('Compteurs indisponibles');
  });
  it('dessine le dernier mois de la période', async () => {
    const L = open(fake);
    await L.load();
    expect(L.syno(block, 'prev')).toBe('<svg>2026-11-01|S</svg>');
    expect(L.syno(block, 'q')).toBe('<svg>2026-09-01|S</svg>');
  });
  it('l’export fige un dessin par bloc et par période', async () => {
    const L = open(fake);
    await L.load();
    const snap = L.snapshot({ pages: [{ blocks: [block] }] });
    expect(Object.values(snap.SYNO)).toContain('<svg>2026-11-01|S</svg>');
    expect(Object.values(snap.SYNO)).toContain('<svg>2026-09-01|S</svg>');
  });
});
