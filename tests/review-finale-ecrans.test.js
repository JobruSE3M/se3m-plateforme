// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { readFileSync } from 'node:fs';
import { ronde } from '../src/views/ronde.js';
import { crImport } from '../src/views/cr-import.js';

vi.mock('../src/cr/pdf-text.js', () => ({ pdfToLines: async () => ({ lines: readFileSync('tests/fixtures/cr/socotec-msi.txt', 'utf8').split(/\r?\n/), hasText: true }) }));

async function ctx(lists = {}) {
  const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }], GS_CR_Rapports: [], GS_CR_Observations: [], GS_CR_Sites: [], GS_Meters: [], GS_Readings: [], GS_GeneralConsumptions: [], ...lists }, pageSize: 50 });
  const graph = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: fake.fetchImpl });
  const store = createStore(graph, 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await store.boot(); store.st.site = 'A';
  document.body.innerHTML = '<div id="toast"></div><div id="v"></div>';
  const el = document.getElementById('v');
  return { fake, el, c: { graph, store, st: store.st, el, setSp: () => {}, isCurrent: () => true, toast: () => {}, go: () => {}, openDrawer: () => {}, meta: {} } };
}
const wait = (fn) => vi.waitFor(fn, { timeout: 2000 });
beforeEach(() => { window.matchMedia = () => ({ matches: true }); });

describe('Écrans', () => {
  it('ronde sur téléphone : que des compteurs calculés = message, pas de plantage', async () => {
    const { c, el } = await ctx({ GS_Meters: [{ Title: 'g', MeterName: 'Général', Name: 'Général', ClientId: 'A', EnergyType: 'ELECTRICITE', Unit: 'kWh', IsGeneral: true, IsCalculated: true, LinkedMetersJSON: '["x"]' }] });
    await c.store.load('meters');
    Object.assign(c.st.meters[0], { isGeneral: true, isCalculated: true, linkedMeters: ['x'] });
    await ronde(c);
    expect(el.textContent).toContain('Aucun compteur à relever');
  });
  it('import CR : double clic = un rapport ; puis rapport incomplet = seules les observations manquantes', async () => {
    const { c, el, fake } = await ctx();
    const drop = async () => { const i = el.querySelector('#fFiles'); const f = new File(['x'], 'r.pdf'); f.arrayBuffer = async () => new ArrayBuffer(1); Object.defineProperty(i, 'files', { value: [f], configurable: true }); i.dispatchEvent(new Event('change')); await wait(() => expect(el.querySelector('[data-relu]')).toBeTruthy()); };
    await crImport(c);
    await drop();
    await drop();
    const relu = el.querySelector('[data-relu]'); relu.checked = true; relu.dispatchEvent(new Event('change'));
    const b = el.querySelector('[data-save]'); b.click(); b.click();
    await wait(() => expect(fake.db.GS_CR_Observations.rows).toHaveLength(2));
    expect(fake.db.GS_CR_Rapports.rows).toHaveLength(1);

    fake.db.GS_CR_Observations.rows.pop(); // import coupé en route
    const { crFor } = await import('../src/cr/session.js');
    await crFor(c.graph, c.store).loadCR();
    await wait(() => expect(el.querySelector('#clr')).toBeTruthy());
    el.querySelector('#clr').click();
    await drop();
    await drop();
    expect(el.textContent).toContain('1 observation sur 2 manque');
    const r2 = el.querySelector('[data-relu]'); r2.checked = true; r2.dispatchEvent(new Event('change'));
    el.querySelector('[data-save]').click();
    await wait(() => expect(fake.db.GS_CR_Observations.rows).toHaveLength(2));
    expect(fake.db.GS_CR_Rapports.rows).toHaveLength(1);
  });
});
