// @vitest-environment jsdom
/* Ronde compteurs sans réseau : les relevés sont gardés sur l'appareil, puis envoyés sans doublon ni écrasement. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { rondeQueue, brancher } from '../src/core/ronde-queue.js';
import { periodOf, prevPeriod } from '../src/core/meters.js';
import { ronde as ecranRonde } from '../src/views/ronde.js';

const P = periodOf(new Date()), PP = prevPeriod(P);
const wait = (fn) => vi.waitFor(fn, { timeout: 3000 });
const cpt = (id, plus = {}) => ({ Title: id, ClientId: 'A', Name: 'Cpt ' + id, EnergyType: 'EAU FROIDE', Unit: 'm³', ...plus });
const rel = (id, period, v) => ({ Title: id + period, MeterId: id, Period: period, IndexValue: v });
let mobile = true;
globalThis.CSS = globalThis.CSS || { escape: (x) => x };
/* le mois rechoisi remet la ronde au premier compteur, comme une app qui vient de s'ouvrir */
const ronde = async (c) => { await ecranRonde(c); const m = c.el.querySelector('#rM'); m.value = P.slice(0, 7); m.dispatchEvent(new Event('change')); };

async function app({ meters = [cpt('a'), cpt('b')], readings = [rel('a', PP, 100), rel('b', PP, 200)], gc = [] } = {}) {
  const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }], GS_Meters: meters, GS_Readings: readings, GS_GeneralConsumptions: gc }, pageSize: 200 });
  const net = { on: true, avant: null };
  const ouvrir = async () => {
    const graph = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, sleep: async () => {},
      fetchImpl: async (u, o = {}) => { if (!net.on) throw new TypeError('Failed to fetch'); if (net.avant) await net.avant(u, o); return fake.fetchImpl(u, o); } });
    const store = createStore(graph, 'a@demo.fr', { enabled: true, sites: [], gmao: true });
    await store.boot(); store.st.site = 'A';
    document.body.innerHTML = '<div id="v"></div>';
    const el = document.getElementById('v'), dits = [];
    const c = { store, st: store.st, el, route: 'site:ronde', setSp: () => {}, isCurrent: () => true, toast: (m) => dits.push(m) };
    return { store, el, dits, c, q: rondeQueue(store) };
  };
  const lus = (id) => fake.db.GS_Readings.rows.map((r) => r.fields).filter((f) => f.MeterId === id && f.Period === P);
  return { fake, net, ouvrir, lus };
}
const taper = (el, v) => { const i = el.querySelector('#rIn'); i.value = v; i.dispatchEvent(new Event('input')); };
const valider = (el) => el.querySelector('#rSave').click();
beforeEach(() => { localStorage.clear(); mobile = true; window.matchMedia = () => ({ matches: mobile }); });
afterEach(() => { vi.useRealTimers(); });

describe('Ronde sans réseau', () => {
  it('validé sans réseau : gardé, et on passe au compteur suivant', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    e.net.on = false; taper(a.el, '110'); valider(a.el);
    await wait(() => expect(a.el.querySelector('h2').textContent).toBe('Cpt b'));
    expect(a.el.textContent).toContain('1 relevé gardé');
    a.el.querySelector('#rPrev').click();
    expect(a.el.textContent).toContain("En attente d'envoi");
    expect(e.lus('a')).toHaveLength(0);
  });
  it('index tapé mais pas validé : retrouvé après fermeture de l\'app, jamais envoyé tout seul', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c); taper(a.el, '110');
    const b = await e.ouvrir(); await ronde(b.c);
    expect(b.el.querySelector('#rIn').value).toBe('110');
    await b.q.envoyer(); expect(e.lus('a')).toHaveLength(0);
  });
  it('app fermée puis rouverte avec du réseau : les relevés gardés partent', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    e.net.on = false; taper(a.el, '110'); valider(a.el);
    await wait(() => expect(a.dits.join()).toContain('Pas de réseau'));
    e.net.on = true;
    const b = await e.ouvrir(); const stop = brancher(b.q, b.c.toast);
    await wait(() => expect(e.lus('a').map((f) => f.IndexValue)).toEqual([110]));
    await wait(() => expect(b.dits).toContain('1 relevé en attente envoyé'));
    expect(b.q.attente()).toHaveLength(0); stop();
  });
  it('retour du réseau pendant que l\'app est ouverte : envoi automatique', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c); const stop = brancher(a.q, a.c.toast);
    e.net.on = false; taper(a.el, '110'); valider(a.el);
    await wait(() => expect(a.dits.join()).toContain('Pas de réseau'));
    e.net.on = true; window.dispatchEvent(new Event('online'));
    await wait(() => expect(e.lus('a')).toHaveLength(1));
    await wait(() => expect(a.el.textContent).not.toContain('gardé')); stop();
  });
  it('la ronde s\'ouvre sans réseau si les compteurs ont déjà été lus', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    e.net.on = false; await a.store.refresh(); await ronde(a.c);
    expect(a.el.querySelector('#rIn')).toBeTruthy();
  });
});

describe('Envoi des relevés gardés', () => {
  const garde = async (e, v = '110') => { const a = await e.ouvrir(); await ronde(a.c); e.net.on = false; taper(a.el, v); valider(a.el); await wait(() => expect(a.dits.join()).toContain('Pas de réseau')); e.net.on = true; return a; };
  it('SharePoint avait bien reçu le relevé malgré la coupure : pas de doublon', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    e.net.avant = null; const vrai = e.fake.fetchImpl;
    e.net.avant = async (u, o) => { if (o.method === 'POST') { e.net.avant = null; await vrai(u, o); throw new TypeError('Failed to fetch'); } };
    taper(a.el, '110'); valider(a.el);
    await wait(() => expect(a.q.attente()).toHaveLength(1));
    await a.q.envoyer();
    expect(e.lus('a')).toHaveLength(1); expect(a.q.attente()).toHaveLength(0);
  });
  it('un collègue a saisi un autre index : rien n\'est écrasé, on choisit', async () => {
    const e = await app(), a = await garde(e);
    e.fake.db.GS_Readings.rows.push({ id: '99', fields: rel('a', P, 108) });
    await a.q.envoyer();
    expect(e.lus('a').map((f) => f.IndexValue)).toEqual([108]);
    await wait(() => expect(a.el.querySelector('[data-mien]')).toBeTruthy());
    expect(a.el.textContent).toContain('108'); expect(a.el.textContent).toContain('110');
    a.el.querySelector('[data-mien]').click();
    await wait(() => expect(e.lus('a').map((f) => f.IndexValue)).toEqual([110]));
  });
  it('garder l\'index de SharePoint : le mien est retiré', async () => {
    const e = await app(), a = await garde(e);
    e.fake.db.GS_Readings.rows.push({ id: '99', fields: rel('a', P, 108) });
    await a.q.envoyer();
    await wait(() => expect(a.el.querySelector('[data-leur]')).toBeTruthy());
    a.el.querySelector('[data-leur]').click();
    expect(a.q.attente()).toHaveLength(0); expect(e.lus('a').map((f) => f.IndexValue)).toEqual([108]);
  });
  it('deux envois lancés en même temps : un seul relevé créé', async () => {
    const e = await app(), a = await garde(e);
    await Promise.all([a.q.envoyer(), a.q.envoyer()]);
    expect(e.lus('a')).toHaveLength(1);
  });
  it('index corrigé pendant l\'envoi : la correction n\'est pas perdue', async () => {
    const e = await app(), a = await garde(e);
    e.net.avant = async (u, o) => { if (o.method === 'POST') { e.net.avant = null; a.q.saisir({ id: 'a', site: 'A', period: P }, '111', null); a.q.valider('a', P); } };
    await a.q.envoyer(); await a.q.envoyer();
    expect(e.lus('a').map((f) => f.IndexValue)).toEqual([111]);
  });
  it('réseau trop lent : on continue sans attendre, et l\'envoi en cours ne crée pas de doublon', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    let lacher; const porte = new Promise((r) => (lacher = r));
    e.net.avant = async (u, o) => { if (o.method === 'POST') await porte; };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    taper(a.el, '110'); valider(a.el);
    await vi.advanceTimersByTimeAsync(9000); vi.useRealTimers();
    expect(a.el.querySelector('h2').textContent).toBe('Cpt b');
    const p = a.q.envoyer(); lacher(); await p;
    expect(e.lus('a')).toHaveLength(1); expect(a.q.attente()).toHaveLength(0);
  });
  it('général calculé : enregistré à l\'envoi, une seule fois, même si le réseau coupe juste avant', async () => {
    const e = await app({ meters: [cpt('g', { IsGeneral: true, IsCalculated: true, LinkedMeters: '["a"]' }), cpt('a')], readings: [rel('a', PP, 100)] });
    const a = await garde(e);
    e.net.avant = async (u, o) => { if (o.method === 'POST' && /ConsumptionValue/.test(o.body)) { e.net.avant = null; throw new TypeError('Failed to fetch'); } };
    await a.q.envoyer(); expect(e.lus('a')).toHaveLength(1); expect(e.fake.db.GS_GeneralConsumptions.rows).toHaveLength(0);
    await a.q.envoyer(); await a.q.envoyer();
    expect(e.fake.db.GS_GeneralConsumptions.rows.map((r) => r.fields.ConsumptionValue)).toEqual([10]);
    expect(e.fake.db.GS_GeneralConsumptions.rows[0].fields.Period).toBe(P); // rangée au mois du relevé, comme GSite
  });
  it('général calculé de général calculé : les deux sont enregistrés', async () => {
    const e = await app({ meters: [cpt('t', { IsGeneral: true, IsCalculated: true, LinkedMeters: '["g"]' }), cpt('g', { IsGeneral: true, IsCalculated: true, LinkedMeters: '["a"]' }), cpt('a')], readings: [rel('a', PP, 100)] });
    const a = await garde(e); await a.q.envoyer();
    expect(e.fake.db.GS_GeneralConsumptions.rows.map((r) => [r.fields.MeterId, r.fields.ConsumptionValue]).sort()).toEqual([['g', 10], ['t', 10]]);
  });
  it('refus de SharePoint : le relevé reste gardé et l\'erreur est affichée', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    a.store.st.readings.push({ spId: '404', id: 'x', meterId: 'a', period: P, indexValue: 105 }); await ronde(a.c);
    taper(a.el, '110'); valider(a.el);
    await wait(() => expect(a.dits.join()).toContain('Non enregistré'));
    expect(a.el.querySelector('h2').textContent).toBe('Cpt a'); expect(a.el.querySelector('#rIn').value).toBe('110');
  });
  it('stockage du téléphone bloqué : gardé en mémoire et dit clairement', async () => {
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    const s = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('plein'); });
    e.net.on = false; taper(a.el, '110'); valider(a.el);
    await wait(() => expect(a.dits.join()).toContain('ne ferme pas'));
    expect(a.q.attente()).toHaveLength(1); s.mockRestore();
  });
});

describe('Ronde sur PC', () => {
  it('sans réseau : les lignes validées restent gardées, « Annuler » ne les efface pas', async () => {
    mobile = false;
    const e = await app(), a = await e.ouvrir(); await ronde(a.c);
    const mettre = (id, v) => { const i = a.el.querySelector(`[data-m="${id}"]`); i.value = v; i.dispatchEvent(new Event('change')); };
    e.net.on = false; mettre('a', '110'); a.el.querySelector('#rAll').click();
    await wait(() => expect(a.dits.join()).toContain('Pas de réseau'));
    mettre('b', '210'); a.el.querySelector('#rUndo').click();
    expect(a.q.attente()).toHaveLength(1); expect(a.el.querySelector('[data-m="b"]').value).toBe('');
    e.net.on = true; a.el.querySelector('#rSend').click();
    await wait(() => expect(e.lus('a')).toHaveLength(1));
  });
});
