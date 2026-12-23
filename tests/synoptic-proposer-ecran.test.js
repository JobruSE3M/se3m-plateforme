// @vitest-environment jsdom
/* Bouton « Proposer l'arbre » : affichage des sommes partielles, liens déjà en place, enregistrement d'un général à conso saisie. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { addMonths, periodOf } from '../src/core/meters.js';

const N = 24, START = addMonths(periodOf(new Date()), -N);
let seed = 42; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const A = Array.from({ length: N }, () => Math.round(400 + rnd() * 300)), B = Array.from({ length: N }, () => Math.round(200 + rnd() * 200));
const M = (id, name, x = {}) => ({ Title: id, ClientId: 'A', Name: name, EnergyType: 'ELECTRICITE', Unit: 'kWh', IsGeneral: false, ...x });
const index = (id, conso) => { let v = 0; return [0, ...conso].map((c, i) => ({ Title: id + i, MeterId: id, Period: addMonths(START, i), IndexValue: (v += c) })); };
let store, el, synoptic;
beforeEach(async () => {
  vi.resetModules(); ({ synoptic } = await import('../src/views/synoptic.js'));
  document.body.innerHTML = '<div id="v"></div><div id="drawer"></div>'; el = document.querySelector('#v');
  if (!globalThis.CSS) globalThis.CSS = { escape: (s) => s };
});
async function open(meters, readings, gc = []) {
  const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }], GS_Meters: meters, GS_Readings: readings, GS_GeneralConsumptions: gc }, pageSize: 50 });
  store = createStore(createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: fake.fetchImpl }), 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await store.boot(); store.st.site = 'A';
  await synoptic({ store, st: store.st, el, setSp() {}, isCurrent: () => true, toast() {}, openDrawer() {} });
  el.querySelector('#yProp').click();
}
const props = () => el.querySelector('.sy-props').textContent;
const PART = A.map((v, i) => Math.round((v + B[i]) * 1.25));

describe('Proposer l\'arbre à l\'écran', () => {
  it('somme partielle : annoncée « À vérifier » avec la part expliquée, puis appliquée', async () => {
    await open([M('g', 'TGBT'), M('a', 'CTA'), M('b', 'Prises')], [...index('g', PART), ...index('a', A), ...index('b', B)]);
    expect(props()).toContain('À vérifier : 80 % du général expliqué');
    el.querySelector('[data-pa]').click();
    expect([...el.querySelectorAll('.sy-node')].map((n) => n.dataset.id).sort()).toEqual(['a', 'b', 'g']);
  });
  it('somme partielle : ne défait pas un lien déjà en place', async () => {
    await open([M('g', 'TGBT'), M('a', 'CTA'), M('b', 'Prises'), M('z', 'Autre', { IsGeneral: true, LinkedMeters: '["a"]' })], [...index('g', PART), ...index('a', A), ...index('b', B)]);
    expect(props()).toContain('Aucune somme cohérente');
  });
  it('général à conso saisie : enregistré comme relevé, pas comme calculé', async () => {
    const gc = A.map((v, i) => ({ Title: 'gc' + i, MeterId: 'g', ClientId: 'A', Period: addMonths(START, i + 1), ConsumptionValue: v + B[i] }));
    await open([M('g', 'TGBT', { IsGeneral: true, IsCalculated: false }), M('a', 'CTA'), M('b', 'Prises')], [...index('a', A), ...index('b', B)], gc);
    el.querySelector('[data-pa]').click();
    el.querySelector('#ySave').click();
    await vi.waitFor(() => expect(store.st.meters.find((m) => m.id === 'g').linkedMeters.sort()).toEqual(['a', 'b']));
    expect(store.st.meters.find((m) => m.id === 'g').isCalculated).toBe(false);
  });
});
