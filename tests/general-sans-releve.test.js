/* Général « relevé » sans aucun relevé : somme de ses sous-compteurs, comme sur le synoptique ; il ne vide plus les totaux. */
import { describe, it, expect } from 'vitest';
import { energyIndex, energyTotal, chartConso, sumLinked } from '../src/core/meters.js';
import { consoRows } from '../src/core/conso-block.js';

const S = 'Site - 1', NOW = new Date(2026, 11, 28);
const m = (id, o = {}) => ({ id, name: 'BAT – ' + id, clientId: S, energyType: 'EAU FROIDE', unit: 'm³', isGeneral: false, linkedMeters: [], ...o });
const g = (id, linkedMeters, isCalculated) => m(id, { isGeneral: true, linkedMeters, isCalculated });
const rd = (id, vals) => { let t = 0; return [0, ...vals].map((v, i) => ({ meterId: id, period: `2026-0${i + 1}-01`, indexValue: (t += v) })); };
/* général calculé -> [général relevé, général « relevé » sans relevé -> [a, b]] */
const data = () => ({
  meters: [g('TOTAL', ['REL', 'VIDE'], true), g('REL', ['x'], false), g('VIDE', ['a', 'b'], false), m('x'), m('a'), m('b'), m('appoint')],
  readings: [...rd('REL', [50, 60]), ...rd('x', [10, 10]), ...rd('a', [20, 21]), ...rd('b', [30, 31]), ...rd('appoint', [0, 1])], generalConsumptions: [],
});

describe('général sans relevé', () => {
  it('conso = somme des sous-compteurs, à tous les niveaux', () => {
    const X = energyIndex(data()), c = (id, p) => chartConso(X, X.byId.get(id), p);
    expect([c('VIDE', '2026-01-01'), c('TOTAL', '2026-01-01'), c('TOTAL', '2026-02-01')]).toEqual([50, 100, 112]);
    expect(energyTotal(X, S, 'EAU FROIDE', '2026-02-01')).toBe(113);
  });
  it('un général qui a au moins un relevé garde ses relevés : mois manquant = vide, pas une somme', () => {
    const d = data(); d.readings.push({ meterId: 'VIDE', period: '2026-01-01', indexValue: 5 });
    const X = energyIndex(d);
    expect(chartConso(X, X.byId.get('VIDE'), '2026-01-01')).toBeNull();
    expect(chartConso(X, X.byId.get('REL'), '2026-01-01')).toBe(50);
  });
  it('conso générale saisie : elle prime ; sans la liste des consos générales, rien n’est supposé', () => {
    const d = data(); d.generalConsumptions = [{ meterId: 'VIDE', period: '2026-02-01', consumptionValue: 70 }];
    expect(chartConso(energyIndex(d), d.meters[2], '2026-01-01')).toBe(70);
    const X = energyIndex({ meters: d.meters, readings: d.readings }); // ronde : ce calcul est écrit dans SharePoint
    expect(sumLinked(X, d.meters[0], '2026-01-01')).toBeNull();
  });
  it('rapport : le total du site n’est plus réduit au compteur d’appoint', () => {
    const r = consoRows(data(), S, NOW).filter((x) => x.mois === '2026-02-01' && x.total === 'Oui');
    expect(Object.fromEntries(r.map((x) => [x.compteur, x.conso]))).toEqual({ 'BAT – TOTAL': 112, 'BAT – appoint': 1 });
  });
});

describe('compteurs ajoutés en cours de route (rapports)', () => {
  /* TOTAL = REL + VIDE(a, b) ; b posé en février */
  const late = () => { const d = data(); d.readings = d.readings.filter((r) => !(r.meterId === 'b' && r.period === '2026-01-01')); return d; };
  const mois = (d, q) => Object.fromEntries(consoRows(d, S, NOW).filter((x) => x.mois === q).map((x) => [x.compteur.slice(6), x.conso]));
  it('avant la pose : somme des compteurs présents ; après : tous', () => {
    expect(mois(late(), '2026-01-01').TOTAL).toBe(70);
    expect(mois(late(), '2026-02-01').TOTAL).toBe(112);
  });
  it('tout un sous-arbre posé plus tard', () => {
    const d = data(); d.readings = d.readings.filter((r) => !(['a', 'b'].includes(r.meterId) && r.period === '2026-01-01'));
    expect(mois(d, '2026-01-01')).toMatchObject({ TOTAL: 50 });
    expect(mois(d, '2026-01-01').VIDE).toBeUndefined();
  });
  it('relevé oublié après la pose, ou compteur jamais relevé : le mois reste vide', () => {
    const d = data(); d.readings = d.readings.filter((r) => !(r.meterId === 'b' && r.period === '2026-03-01'));
    expect(mois(d, '2026-02-01').TOTAL).toBeUndefined();
    const e = data(); e.readings = e.readings.filter((r) => r.meterId !== 'b');
    expect(mois(e, '2026-01-01').TOTAL).toBeUndefined();
  });
  it('hors rapports, rien ne change', () => {
    const X = energyIndex(late());
    expect(chartConso(X, X.byId.get('TOTAL'), '2026-01-01')).toBeNull();
  });
});
