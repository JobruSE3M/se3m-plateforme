// @vitest-environment jsdom
/* Les liens saisis dans Données › Compteurs arrivent dans le synoptique, même s'il a déjà été ouvert sur ce site. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';

const M = (id, name, x = {}) => ({ Title: id, ClientId: 'A', Name: name, EnergyType: 'ELECTRICITE', Unit: 'kWh', IsGeneral: false, ...x });
let store, synoptic, metersData, el;
beforeEach(async () => {
  vi.resetModules();
  ({ synoptic } = await import('../src/views/synoptic.js'));
  ({ metersData } = await import('../src/views/meters-data.js'));
  document.body.innerHTML = '<div id="v"></div><div id="drawer"></div>';
  el = document.querySelector('#v');
  if (!globalThis.CSS) globalThis.CSS = { escape: (s) => s };
  const fake = createFakeGraphFetch({ lists: {
    GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }],
    GS_Meters: [M('m1', 'Eclairage'), M('m2', 'CTA'), M('m3', 'Prises')], GS_Readings: [], GS_GeneralConsumptions: [],
  }, pageSize: 50 });
  store = createStore(createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: fake.fetchImpl }), 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await store.boot(); store.st.site = 'A';
});
const ctx = () => ({ store, st: store.st, el, setSp() {}, isCurrent: () => true, toast() {}, openDrawer: (h) => { document.querySelector('#drawer').innerHTML = h; } });
const D = (s) => document.querySelector('#drawer ' + s);
const nodes = () => [...el.querySelectorAll('.sy-node')].map((n) => n.dataset.id);
const loose = () => [...el.querySelectorAll('.sy-chip')].map((n) => n.dataset.id);
async function createGeneral(name, kids) {
  await metersData(ctx());
  el.querySelector('#kAdd').click();
  D('#k_name').value = name; D('#k_gen').checked = true; D('#k_calc').checked = true;
  kids.forEach((k) => { D(`[data-ln="${k}"]`).checked = true; });
  D('#kSave').click();
  await vi.waitFor(() => expect(store.st.meters.some((m) => m.name === name)).toBe(true));
  return store.st.meters.find((m) => m.name === name).id;
}

describe('Synoptique : liens venus de Données › Compteurs', () => {
  it('général calculé créé après une première ouverture du synoptique', async () => {
    await synoptic(ctx());
    expect(nodes()).toEqual([]);
    const g = await createGeneral('TGBT', ['m1', 'm2']);
    await synoptic(ctx());
    expect(nodes().sort()).toEqual([g, 'm1', 'm2'].sort());
    expect(loose()).toEqual(['m3']);
  });
  it('modifications non enregistrées du synoptique gardées, nouveaux liens ajoutés', async () => {
    await synoptic(ctx());
    el.querySelector('.sy-chip[data-id="m3"]').click();
    D('#y_par').value = 'm2'; D('#y_par').onchange();
    expect(nodes()).toEqual(['m2', 'm3']);
    const g = await createGeneral('TGBT', ['m1']);
    await synoptic(ctx());
    expect(nodes().sort()).toEqual([g, 'm1', 'm2', 'm3'].sort());
    expect(el.querySelector('.savebar').textContent).toContain('1 compteur parent modifié');
  });
});
