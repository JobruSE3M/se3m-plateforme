// @vitest-environment jsdom
/* DI et préventif : le site ouvert d'abord, les autres sites ensuite par paquets lus en même temps. */
import { describe, it, expect, vi } from 'vitest';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { history } from '../src/views/history.js';

const A = "Site d'essai - 1234", B = 'Site B - 5678';
const COLS = [{ name: 'Title' }, { name: 'field_2', displayName: 'EnsembleImmobilier' }, ...['Motif', 'CreeLe', 'DureeInterventionEffective', 'TempsSaisi'].map((n) => ({ name: n, displayName: n }))];
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const rowsOf = (n) => Array.from({ length: n }, (_, i) => ({ Title: 'DI' + (i + 1), field_2: i % 5 ? B : A, Motif: 'Motif ' + (i + 1), CreeLe: '2026-01-02' }));

function mk({ rows = rowsOf(100), pageSize = 10, wrap = (f) => f } = {}) {
  const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [], GS_Entries: [], GS_Gmao_Corr: rows }, columns: { GS_Gmao_Corr: COLS }, pageSize });
  const live = { now: 0, max: 0 };
  const isItems = (u) => u.includes(`/lists/${fake.db.GS_Gmao_Corr.id}/items?`);
  const base = async (u, o) => {
    if (!isItems(u)) return fake.fetchImpl(u, o);
    live.now++; live.max = Math.max(live.max, live.now);
    await tick(2);
    try { return await fake.fetchImpl(u, o); } finally { live.now--; }
  };
  const graph = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: wrap(base, isItems), sleep: async () => {} });
  return { fake, graph, live, reads: () => fake.calls.filter((c) => c.method === 'GET' && isItems(c.url)), store: createStore(graph, 'a@demo.fr', { enabled: true, sites: [], gmao: true }) };
}
const ids = (it) => it.map((x) => Number(x.id));
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);

describe('Lecture d\'une longue liste', () => {
  it('les paquets sont lus en même temps (6 au plus), sans ligne perdue ni en double, dans l\'ordre', async () => {
    const { graph, live } = mk();
    expect(ids(await graph.items('GS_Gmao_Corr', { ahead: true }))).toEqual(upTo(100));
    expect(live.max).toBeGreaterThan(3);
    expect(live.max).toBeLessThanOrEqual(6);
  });
  it('deux longues listes lues ensemble : 6 paquets au plus en tout, les deux complètes', async () => {
    const { graph, live } = mk();
    const [a, b] = await Promise.all([graph.items('GS_Gmao_Corr', { ahead: true }), graph.items('GS_Gmao_Corr', { ahead: true })]);
    expect(ids(a)).toEqual(upTo(100)); expect(ids(b)).toEqual(upTo(100));
    expect(live.max).toBeLessThanOrEqual(6);
  });
  it('numéros de ligne avec des trous (lignes supprimées) : rien ne manque', async () => {
    const { graph, fake } = mk();
    const l = fake.db.GS_Gmao_Corr;
    l.rows = l.rows.filter((r) => Number(r.id) % 7 && !(Number(r.id) > 30 && Number(r.id) < 62));
    l.rows.slice(-5).forEach((r, i) => { r.id = String(900 + i * 40); });
    const want = l.rows.map((r) => Number(r.id));
    expect(ids(await graph.items('GS_Gmao_Corr', { ahead: true }))).toEqual(want);
  });
  it('un paquet refusé : la liste est relue à la suite, complète', async () => {
    let n = 0;
    const { graph } = mk({ wrap: (f, isItems) => async (u, o) => (isItems(u) && ++n === 4 ? { status: 400, ok: false, headers: { get: () => null }, json: async () => ({ error: { code: 'invalidRequest', message: 'refus' } }) } : f(u, o)) });
    expect(ids(await graph.items('GS_Gmao_Corr', { ahead: true }))).toEqual(upTo(100));
  });
  it('jeton d\'une autre forme : lecture à la suite, comme avant', async () => {
    const { graph, live } = mk({ wrap: (f) => async (u, o) => {
      const r = await f(u.replace(/AUTRE-/, ''), o), j = await r.json();
      if (j['@odata.nextLink']) j['@odata.nextLink'] = j['@odata.nextLink'].replace(/(skiptoken=)/, '$1AUTRE-');
      return { ...r, json: async () => j };
    } });
    expect(ids(await graph.items('GS_Gmao_Corr', { ahead: true }))).toEqual(upTo(100));
    expect(live.max).toBe(1);
  });
});

describe('Lignes du site ouvert', () => {
  it('SharePoint ne renvoie que ce site, une seule fois, apostrophe comprise', async () => {
    const { store, reads } = mk();
    const rows = await store.loadSite('gmaoCorr', A);
    expect(rows).toHaveLength(20);
    expect(rows.every((r) => r.EnsembleImmobilier === A)).toBe(true);
    const n = reads().length;
    await store.loadSite('gmaoCorr', A);
    expect(reads()).toHaveLength(n);
  });
  it('filtre refusé : aucune ligne, pas d\'erreur (la liste entière prend le relais)', async () => {
    const { store } = mk({ wrap: (f) => async (u, o) => (/filter=fields/.test(u) ? { status: 400, ok: false, headers: { get: () => null }, json: async () => ({ error: { message: 'non' } }) } : f(u, o)) });
    expect(await store.loadSite('gmaoCorr', A)).toEqual([]);
    expect(await store.load('gmaoCorr')).toHaveLength(100);
  });
  it('un temps saisi pendant la lecture de tous les sites n\'est pas effacé par elle', async () => {
    let free; const gate = new Promise((r) => { free = r; });
    const { store } = mk({ wrap: (f, isItems) => async (u, o) => { const r = await f(u, o); if (isItems(u) && !/filter=/.test(u)) await gate; return r; } });
    await store.boot();
    const [row] = await store.loadSite('gmaoCorr', A);
    const full = store.load('gmaoCorr');
    await tick(20); // réponse déjà partie de SharePoint, avec l'ancienne valeur
    await store.saveGmaoTime('di', row, 2.5, A);
    free();
    expect((await full).find((r) => r.spId === row.spId).DureeInterventionEffective).toBe(2.5);
  });
});

describe('Écran DI', () => {
  const ctxOf = (s, el) => ({ store: s, st: s.st, el, setSp: () => {}, isCurrent: () => true, route: 'hist', openDrawer: () => {}, toast: () => {} });
  async function open(opt, site = A) {
    let free; const gate = new Promise((r) => { free = r; });
    const m = mk({ ...opt, wrap: (f, isItems) => async (u, o) => { if (isItems(u) && !/filter=/.test(u)) await gate; return f(u, o); } });
    await m.store.boot(); m.store.st.site = site;
    const el = document.createElement('div'); document.body.append(el);
    await history(ctxOf(m.store, el));
    if (!el.querySelector('table [data-time]')) el.querySelector('[data-c="di"]')?.click();
    await tick(60);
    return { ...m, el, free };
  }
  it('les lignes du site s\'affichent sans attendre les autres sites', async () => {
    const { el, store, free } = await open();
    expect(store.st.gmaoCorr).toBeUndefined();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(20);
    const table = el.querySelector('table');
    free(); await vi.waitFor(() => expect(store.st.gmaoCorr).toHaveLength(100)); await tick(20);
    expect(el.querySelector('table')).toBe(table); // mêmes lignes : l'écran n'est pas redessiné
  });
  it('nom du site différent, même code : la liste entière prend le relais', async () => {
    const { el, free } = await open({}, 'Autre nom - 5678');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(0);
    free(); await vi.waitFor(() => expect(el.querySelectorAll('tbody tr')).toHaveLength(80));
  });
});
