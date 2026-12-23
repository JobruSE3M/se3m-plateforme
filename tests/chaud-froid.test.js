/* Chaud / Froid par compteur : totaux séparés sans double compte, total d'ensemble inchangé, écriture protégée. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { energyIndex, energyTotal, energiesOf, meterFromSP, meterToSP } from '../src/core/meters.js';
import { guessFluide } from '../src/core/meter-import.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { consoRows, consoChoices } from '../src/core/conso-block.js';

const SITE = 'Site - 1';
const now = new Date();
const per = (n) => { const d = new Date(now.getFullYear(), now.getMonth() + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
const flat = (id, v) => Array.from({ length: 27 }, (_, i) => ({ meterId: id, period: per(i - 26), indexValue: i * v }));
const cf = (id, name, fluide = '', o = {}) => ({ id, name, clientId: SITE, energyType: 'CHALEUR/FROID', unit: 'MWh', isGeneral: false, isCalculated: false, linkedMeters: [], fluide, ...o });
// général non précisé > chaud général > chaud sous-compteur ; froid sous le général ; un compteur seul non précisé
const data = () => ({
  meters: [cf('g', 'Général', '', { isGeneral: true, linkedMeters: ['c', 'f'] }), cf('c', 'Bat A – Chaud', 'Chaud', { isGeneral: true, linkedMeters: ['c1'] }), cf('c1', 'Bat A – Chaud étage', 'Chaud'), cf('f', 'Bat A – Froid', 'Froid'), cf('s', 'Échangeur')],
  readings: [...flat('g', 100), ...flat('c', 60), ...flat('c1', 20), ...flat('f', 30), ...flat('s', 7)],
  generalConsumptions: [],
});
const live = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
async function open(d) {
  const window = { parent: { SE3M_HOST: { site: SITE, synoptic: { load: async () => {}, rows: (s) => consoRows(d, s) } } }, StudioAPI: async () => [], render() {} };
  const document = { head: { insertAdjacentHTML() {} }, activeElement: null, addEventListener() {} };
  new Function('window', 'location', 'document', 'addEventListener', live)(window, { search: '' }, document, () => {});
  await window.LIVE.loadConso();
  return window.LIVE;
}

describe('chaud / froid', () => {
  it('totaux séparés, sans compter deux fois ; ensemble inchangé', () => {
    const X = energyIndex(data()), t = (e) => energyTotal(X, SITE, e, per(-1));
    expect([t('CHALEUR/FROID'), t('CHAUD'), t('FROID')]).toEqual([107, 60, 30]);
  });
  it('Chaud et Froid proposés seulement si des compteurs sont précisés', () => {
    expect(energiesOf(data().meters)).toEqual(['CHALEUR/FROID', 'CHAUD', 'FROID']);
    expect(energiesOf([cf('x', 'X')])).toEqual(['CHALEUR/FROID']);
    expect(consoChoices(data(), SITE, 'CHAUD').meters.map((m) => m.id)).toEqual(['c', 'c1']);
  });
  it('rapport : mêmes totaux, site et bâtiment', async () => {
    const L = await open(data());
    const v = (o) => { const b = { id: 'k', type: 'kpi', src: 'Consommations', agg: 'sum', col: 'Conso', ...o }; L.fill(b, 'prev', []); return b.value; };
    expect(['CHALEUR/FROID', 'CHAUD', 'FROID'].map((energy) => v({ energy }))).toEqual(['107 MWh', '60 MWh', '30 MWh']);
    expect(v({ energy: 'CHAUD', bat: 'Bat A' })).toBe('60 MWh');
    expect(v({ energy: 'CHAUD', meters: ['c1'] })).toBe('20 MWh');
    expect(L.colsOf('Consommations').some((c) => /luide|^id$/.test(c))).toBe(false);
  });
  it('proposition d’après le nom', () => {
    expect(['Chauffage RDC', 'CPCU', 'Eau glacée', 'Groupe froid', 'Clim serveur', 'Chaud et froid', 'Échangeur'].map(guessFluide)).toEqual(['Chaud', 'Chaud', 'Froid', 'Froid', 'Froid', '', '']);
  });
  it('SharePoint : colonne envoyée seulement pour un compteur chaud / froid précisé', () => {
    expect(meterToSP(cf('a', 'A', 'Chaud')).Fluide).toBe('Chaud');
    expect('Fluide' in meterToSP(cf('a', 'A'))).toBe(false);
    expect('Fluide' in meterToSP(cf('a', 'A', 'Chaud', { energyType: 'GAZ' }))).toBe(false);
    expect([meterFromSP(1, { Fluide: 'Froid' }).fluide, meterFromSP(1, { Fluide: 'autre' }).fluide, meterFromSP(1, {}).fluide]).toEqual(['Froid', '', '']);
  });
});

describe('enregistrement du choix', () => {
  const mk = async (col) => {
    const fake = createFakeGraphFetch({ columns: { GS_Meters: col ? [{ name: 'Fluide' }] : [] }, lists: { GS_Users: [{ Title: 'a@b.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'S' }], GS_Entries: [], GS_Meters: [{ Title: 'A', ClientId: 'S', Name: 'A', EnergyType: 'CHALEUR/FROID', Unit: 'MWh' }] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'a@b.fr', { enabled: true, sites: ['S'] });
    await s.boot(); await s.load('meters');
    const w = () => fake.calls.filter((c) => c.method !== 'GET').map((c) => (typeof c.body === 'string' ? JSON.parse(c.body) : c.body));
    return { s, m: s.st.meters[0], w };
  };
  it('colonne absente : refus sans écriture, le reste de la fiche marche', async () => {
    const { s, m, w } = await mk(false);
    await expect(s.saveMeter(m, { fluide: 'Chaud' })).rejects.toThrow('Fluide');
    await expect(s.saveMeter({ id: '', clientId: 'S', name: 'B' }, { id: 'b', name: 'B', energyType: 'CHALEUR/FROID', fluide: 'Froid' })).rejects.toThrow('Fluide');
    expect([w(), m.fluide]).toEqual([[], '']);
    await s.saveMeter(m, { unit: 'kWh', fluide: '' });
    expect(w()).toEqual([{ Unit: 'kWh' }]);
  });
  it('colonne présente : seule la colonne Fluide est écrite, puis vidée', async () => {
    const { s, m, w } = await mk(true);
    await s.saveMeter(m, { fluide: 'Chaud' });
    await s.saveMeter(m, { fluide: 'Chaud' });
    await s.saveMeter(m, { fluide: '' });
    expect(w()).toEqual([{ Fluide: 'Chaud' }, { Fluide: null }]);
  });
});
