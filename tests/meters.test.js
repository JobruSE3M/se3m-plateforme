import { describe, it, expect } from 'vitest';
import { energyIndex, meterConso, chartConso, coverage, energyTotal, checkIndex, normPeriod, prevPeriod, lastPeriods, readingId, meterFromSP } from '../src/core/meters.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';

const M = (id, o = {}) => ({ id, clientId: 'S', name: id, energyType: 'ELECTRICITE', unit: 'kWh', isGeneral: false, isDecreasing: false, isCalculated: null, linkedMeters: [], ...o });
const R = (meterId, period, indexValue) => ({ meterId, period, indexValue });
const meters = [M('G', { isGeneral: true, linkedMeters: ['A', 'B'], isCalculated: false }), M('A'), M('B'), M('C', { isGeneral: true, linkedMeters: ['A', 'B'], isCalculated: true }), M('D', { isDecreasing: true })];
const readings = [R('G', '2026-10-01', 1000), R('G', '2026-11-01', 1500), R('A', '2026-10-01', 100), R('A', '2026-11-01', 300), R('B', '2026-10-01', 50), R('B', '2026-11-01', 250), R('D', '2026-10-01', 90), R('D', '2026-11-01', 80)];
const X = energyIndex({ meters, readings });

describe('calculs compteurs (repris de GSite)', () => {
  it('périodes', () => {
    expect(prevPeriod('2026-01-01')).toBe('2025-12-01');
    expect(lastPeriods('2026-02-01', 3)).toEqual(['2025-12-01', '2026-01-01', '2026-02-01']);
    expect(normPeriod('2026-10-31T23:00:00Z')).toBe('2026-11-01');
    expect(normPeriod('2026-11-01T00:00:00Z')).toBe('2026-11-01');
    expect(readingId('meter_x-1', '2026-11-01')).toBe('reading_meter_x_1_20261101');
  });
  it('le relevé du 1/11 moins celui du 1/10 = conso d\'octobre, décroissant inversé', () => {
    expect(meterConso(X, meters[1], '2026-10-01')).toBe(200);
    expect(meterConso(X, meters[4], '2026-10-01')).toBe(10);
  });
  it('dernier relevé au 1/11 : rien en novembre tant que le relevé du 1/12 manque', () => {
    expect(meterConso(X, meters[1], '2026-11-01')).toBe(null);
    expect(energyTotal(X, 'S', 'ELECTRICITE', '2026-11-01')).toBe(null);
    const Y = energyIndex({ meters, readings: [...readings, R('A', '2026-12-01', 370)] });
    expect(meterConso(Y, meters[1], '2026-11-01')).toBe(70);
  });
  it('passage d\'année : le relevé du 1/01 donne la conso de décembre', () => {
    const Y = energyIndex({ meters, readings: [R('A', '2026-12-01', 10), R('A', '2027-01-01', 25)] });
    expect(meterConso(Y, meters[1], '2026-12-01')).toBe(15);
  });
  it('conso générale enregistrée au mois du relevé : affichée le mois d\'avant', () => {
    const Y = energyIndex({ meters, readings: [], generalConsumptions: [{ meterId: 'C', period: '2026-11-01', consumptionValue: 42 }] });
    expect(chartConso(Y, meters[3], '2026-10-01')).toBe(42);
    expect(chartConso(Y, meters[3], '2026-11-01')).toBe(null);
  });
  it('général relevé vs calculé, part non sous-comptée', () => {
    expect(chartConso(X, meters[0], '2026-10-01')).toBe(500);
    expect(chartConso(X, meters[3], '2026-10-01')).toBe(400);
    expect(coverage(X, meters[0], '2026-10-01')).toMatchObject({ general: 500, sub: 400, unknown: 100, pct: 80 });
  });
  it('total énergie = généraux + compteurs non rattachés', () => expect(energyTotal(X, 'S', 'ELECTRICITE', '2026-10-01')).toBe(910));
  it('général calculé : mois incomplet = vide', () => { const Y = energyIndex({ meters, readings: readings.filter((r) => !(r.meterId === 'B' && r.period === '2026-11-01')) }); expect(chartConso(Y, meters[3], '2026-10-01')).toBe(null); });
  it('général calculé de généraux calculés : Σ des sous-compteurs de chacun', () => {
    const N = [M('A'), M('B'), M('D', { isDecreasing: true }), M('C1', { isGeneral: true, linkedMeters: ['A', 'B'], isCalculated: true }), M('C2', { isGeneral: true, linkedMeters: ['D'], isCalculated: true }), M('T', { isGeneral: true, linkedMeters: ['C1', 'C2'], isCalculated: true })];
    expect(chartConso(energyIndex({ meters: N, readings }), N[5], '2026-10-01')).toBe(410);
    expect(energyTotal(energyIndex({ meters: N, readings }), 'S', 'ELECTRICITE', '2026-10-01')).toBe(410);
    // un sous-compteur sans relevé, même au 2e niveau : vide, jamais une somme partielle
    expect(chartConso(energyIndex({ meters: N, readings: readings.filter((r) => r.meterId !== 'B') }), N[5], '2026-10-01')).toBe(null);
  });
  it('généraux calculés qui se contiennent l\'un l\'autre : vide, sans planter', () => {
    const N = [M('C1', { isGeneral: true, linkedMeters: ['C2'], isCalculated: true }), M('C2', { isGeneral: true, linkedMeters: ['C1'], isCalculated: true })];
    expect(chartConso(energyIndex({ meters: N, readings }), N[0], '2026-10-01')).toBe(null);
  });
  it('contrôles : incohérent, dérive', () => {
    expect(checkIndex(X, meters[1], '2026-12-01', 250).state).toBe('incoherent');
    const rs = [100, 110, 120, 130, 140].map((v, i) => R('A', `2026-0${i + 1}-01`, v));
    const Y = energyIndex({ meters, readings: rs });
    expect(checkIndex(Y, meters[1], '2026-06-01', 150).state).toBe('ok');
    expect(checkIndex(Y, meters[1], '2026-06-01', 170).state).toBe('drift');
  });
  it('lecture GS_Meters', () => {
    const m = meterFromSP('1', { Title: 'm1', ClientId: 'S', IsGeneral: true, LinkedMeters: '["a"]' });
    expect(m.isGeneral).toBe(true);
    expect(m.linkedMeters).toEqual(['a']);
  });
});

describe('écriture relevés', () => {
  it('création puis mise à jour du même mois (pas de doublon)', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'S' }], GS_Entries: [], GS_Meters: [{ Title: 'A', ClientId: 'S' }], GS_Readings: [] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: ['S'] });
    await s.boot();
    const [m] = await s.load('meters');
    await s.load('readings');
    await s.upsertReading(m, '2026-11-01', 120);
    await s.upsertReading(m, '2026-11-01', 125);
    const w = fake.calls.filter((c) => c.method !== 'GET');
    expect(w.map((c) => c.method)).toEqual(['POST', 'PATCH']);
    expect(s.st.readings).toHaveLength(1);
    expect(s.st.readings[0].indexValue).toBe(125);
    await expect(s.upsertReading({ ...m, clientId: 'Autre' }, '2026-11-01', 1)).rejects.toThrow();
  });
});

import { delta, series, lastFilled } from '../src/views/conso.js';
describe('conso (4f)', () => {
  const meters = [{ id: 'g', clientId: 'S', energyType: 'EAU FROIDE', isGeneral: true, linkedMeters: [] }];
  const readings = ['2025-01-01', '2025-02-01', '2026-01-01', '2026-02-01'].map((p, i) => ({ meterId: 'g', period: p, indexValue: [100, 150, 400, 480][i] }));
  const X = energyIndex({ meters, readings });
  it('delta', () => { expect(delta(110, 100)).toBe(10); expect(delta(5, 0)).toBe(null); expect(delta(null, 3)).toBe(null); });
  it('série N / N-1', () => {
    const S = series(X, 'S', 'EAU FROIDE', '2026-01-01');
    expect(S).toHaveLength(12);
    expect(S[11]).toEqual({ p: '2026-01-01', n: 80, n1: 50 });
  });
  it('dernier mois rempli', () => { expect(lastFilled(X, 'S', 'EAU FROIDE', '2026-12-01')).toBe('2026-01-01'); });
});

describe('fiche compteur (4d) et import (4b) côté store', () => {
  const mk = async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'S' }], GS_Entries: [], GS_Meters: [{ Title: 'A', ClientId: 'S', Name: 'Cpt A', EnergyType: 'EAU FROIDE', Unit: 'm³' }], GS_Readings: [] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: ['S'] });
    await s.boot(); await s.load('meters'); await s.load('readings');
    return { s, fake };
  };
  it('PATCH seulement des champs modifiés, création d\'un compteur', async () => {
    const { s, fake } = await mk();
    const m = s.st.meters[0];
    await s.saveMeter(m, { unit: 'Litres' });
    await s.saveMeter({ id: '', clientId: 'S', name: 'B' }, { id: 'meter_s_b', name: 'B', energyType: 'GAZ', unit: 'm³' });
    const w = fake.calls.filter((c) => c.method !== 'GET');
    expect(w.map((c) => c.method)).toEqual(['PATCH', 'POST']);
    expect(typeof w[0].body === 'string' ? JSON.parse(w[0].body) : w[0].body).toEqual({ Unit: 'Litres' });
    expect(s.st.meters).toHaveLength(2);
  });
  it('importMeters : compteurs puis relevés, aucune suppression', async () => {
    const { s, fake } = await mk();
    const plan = { newMeters: [{ id: 'meter_s_c', clientId: 'S', name: 'C', energyType: 'GAZ', unit: 'm³' }], creates: [{ meterId: 'meter_s_c', period: '2026-01-01', indexValue: 5, id: 'r1' }, { meterId: 'A', period: '2026-01-01', indexValue: 7, id: 'r2' }], updates: [] };
    const r = await s.importMeters('S', plan);
    expect([r.meters, r.readings, r.ko.length]).toEqual([1, 2, 0]);
    expect(fake.calls.some((c) => c.method === 'DELETE')).toBe(false);
    await expect(s.importMeters('Autre', plan)).rejects.toThrow();
  });
});

import { anomalies } from '../src/core/meters.js';
describe('anomalies de conso', () => {
  it('écarte un index qui recule et un saut', () => {
    const meters = [{ id: 'a', clientId: 'S', energyType: 'EAU FROIDE', unit: 'm³', isGeneral: false, isCalculated: false, linkedMeters: [] }];
    const idx = { '2026-01-01': 100, '2026-02-01': 110, '2026-03-01': 120, '2026-04-01': 2000, '2026-05-01': 2010, '2026-06-01': 1500, '2026-07-01': 1510 };
    const readings = Object.entries(idx).map(([period, indexValue]) => ({ meterId: 'a', period, indexValue }));
    const X = energyIndex({ meters, readings, generalConsumptions: [] });
    const P = Object.keys(idx);
    const AN = anomalies(X, meters, P);
    expect([...AN.keys()].sort()).toEqual(['a|2026-03-01', 'a|2026-05-01']);
    expect(energyTotal(X, 'S', 'EAU FROIDE', '2026-03-01', AN)).toBe(null);
    expect(energyTotal(X, 'S', 'EAU FROIDE', '2026-04-01', AN)).toBe(10);
  });
});
