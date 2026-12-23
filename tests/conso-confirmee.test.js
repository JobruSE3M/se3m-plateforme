import { describe, it, expect } from 'vitest';
import { energyIndex, energyTotal, anomalies, splitConfirmed, closingReading, readingFromSP } from '../src/core/meters.js';
import { canWriteKind } from '../src/core/roles.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';

const idx = { '2026-01-01': 100, '2026-02-01': 110, '2026-03-01': 120, '2026-04-01': 2000, '2026-05-01': 2010, '2026-06-01': 2020 };
const P = Object.keys(idx);
const m = { id: 'a', clientId: 'S', energyType: 'GAZ', unit: 'm³', isGeneral: false, isCalculated: false, linkedMeters: [] };
const rows = (over = {}) => Object.entries(idx).map(([p, v], i) => readingFromSP(String(i + 1), { MeterId: 'a', Period: p, IndexValue: v, ...(over[p] || {}) }));
const calc = (readings, meters = [m]) => { const X = energyIndex({ meters, readings }); return { X, ...splitConfirmed(X, anomalies(X, meters, P)) }; };

describe('conso signalée puis confirmée', () => {
  it('sans confirmation : écartée du total', () => {
    const { X, bad, ok } = calc(rows());
    expect([[...bad.keys()], ok.size]).toEqual([['a|2026-03-01'], 0]);
    expect(energyTotal(X, 'S', 'GAZ', '2026-03-01', bad)).toBe(null);
  });
  it('confirmée sur le relevé suivant : comptée dans le total', () => {
    const { X, bad, ok } = calc(rows({ '2026-04-01': { ConsoValidee: 1880 } }));
    expect([bad.size, [...ok.keys()]]).toEqual([0, ['a|2026-03-01']]);
    expect(energyTotal(X, 'S', 'GAZ', '2026-03-01', bad)).toBe(1880);
  });
  it("un des deux index change : l'alerte revient", () => {
    expect(calc(rows({ '2026-04-01': { ConsoValidee: 1880, IndexValue: 1990 } })).bad.has('a|2026-03-01')).toBe(true);
    expect(calc(rows({ '2026-04-01': { ConsoValidee: 1880 }, '2026-03-01': { IndexValue: 121 } })).bad.has('a|2026-03-01')).toBe(true);
  });
  it('général calculé : rien à confirmer', () => {
    const { X } = calc(rows());
    expect(closingReading(X, { ...m, isGeneral: true, isCalculated: true }, '2026-03-01')).toBe(null);
  });
  it('droits : ronde en écriture (technicien oui, RS et RA non)', () => {
    expect(['admin', 'user', 'rs', 'ra'].map((r) => canWriteKind(r, 'reading'))).toEqual([true, true, false, false]);
  });
});

describe('confirmConso côté store', () => {
  const mk = async ({ col = true, role = 'admin' } = {}) => {
    const fake = createFakeGraphFetch({
      lists: { GS_Users: [{ Title: 'x@se3m.fr', Role: role }], GS_Access: [{ Title: 'x@se3m.fr', ClientsJSON: '["S"]' }], GS_Clients: [{ Title: 'S' }], GS_Entries: [], GS_Readings: [{ Title: 'r', MeterId: 'a', Period: '2026-04-01', IndexValue: 2000 }] },
      columns: { GS_Readings: col ? [{ name: 'ConsoValidee' }] : [] },
    });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'x@se3m.fr', { enabled: true, sites: [] });
    await s.boot(); await s.load('readings');
    const writes = () => fake.calls.filter((c) => c.method !== 'GET').map((c) => [c.method, typeof c.body === 'string' ? JSON.parse(c.body) : c.body]);
    return { s, g, writes };
  };
  it("n'écrit que ConsoValidee, puis l'efface à l'annulation", async () => {
    const { s, writes } = await mk();
    await s.confirmConso(m, s.st.readings[0], 1880);
    expect(s.st.readings[0].consoOk).toBe(1880);
    await s.confirmConso(m, s.st.readings[0], null);
    expect(s.st.readings[0].consoOk).toBe(null);
    expect(writes()).toEqual([['PATCH', { ConsoValidee: 1880 }], ['PATCH', { ConsoValidee: null }]]);
  });
  it('colonne absente ou RS : refus clair, aucune écriture', async () => {
    const a = await mk({ col: false });
    await expect(a.s.confirmConso(m, a.s.st.readings[0], 1880)).rejects.toThrow(/ConsoValidee/);
    const b = await mk({ role: 'rs' });
    await expect(b.s.confirmConso(m, b.s.st.readings[0], 1880)).rejects.toThrow(/lecture seule/);
    expect([a.writes(), b.writes()]).toEqual([[], []]);
  });
  it("index changé entre-temps par quelqu'un d'autre : refus", async () => {
    const { s, g } = await mk();
    await g.updateItem('GS_Readings', '1', { IndexValue: 1500 });
    await expect(s.confirmConso(m, s.st.readings[0], 1880)).rejects.toThrow(/a changé/);
  });
});
