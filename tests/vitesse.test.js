// @vitest-environment jsdom
/* Vitesse : on ne lit que les colonnes utiles, on ne relit pas une grosse liste inchangée, les filtres se calculent à la demande. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { cfRow, cfBind } from '../src/ui/colfilter.js';

const DI = { Title: 'DI1', field_2: 'Site 1 - 1234', Etat: 'En cours', Priorite: 'Haute', Motif: 'Fuite', Description: 'texte', TempsSaisi: 'x', Commentaires: 'long texte inutile', Destinataires: 'inutile' };
const COLS = [{ name: 'Title' }, { name: 'field_2', displayName: 'EnsembleImmobilier' }, ...['Etat', 'Priorite', 'Motif', 'Description', 'TempsSaisi', 'Commentaires', 'Destinataires'].map((n) => ({ name: n, displayName: n }))];
async function mk(columns = { GS_Gmao_Corr: COLS }) {
  const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [], GS_Entries: [], GS_Gmao_Corr: [DI] }, columns, pageSize: 50 });
  const graph = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: fake.fetchImpl });
  const s = createStore(graph, 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await s.boot();
  const reads = () => fake.calls.filter((c) => c.url.includes(`/lists/${fake.db.GS_Gmao_Corr.id}/items`));
  return { s, fake, reads };
}

describe('Lecture des listes DI et préventif', () => {
  it('seules les colonnes affichées ou cherchées sont lues, sous leur nom habituel', async () => {
    const { s, reads } = await mk();
    const [row] = await s.load('gmaoCorr');
    expect(row).toEqual({ spId: '1', Title: 'DI1', EnsembleImmobilier: 'Site 1 - 1234', Etat: 'En cours', Priorite: 'Haute', Motif: 'Fuite', Description: 'texte', TempsSaisi: 'x' });
    expect(decodeURIComponent(reads()[0].url)).toContain('fields($select=Title,field_2,');
  });
  it('colonne du site introuvable : lecture complète, comme avant', async () => {
    const { s } = await mk({ GS_Gmao_Corr: [{ name: 'Etat', displayName: 'Etat' }] });
    expect((await s.load('gmaoCorr'))[0]).toMatchObject({ Etat: 'En cours', Commentaires: 'long texte inutile' });
  });
  it('actualisation : liste inchangée = pas relue ; liste modifiée = relue', async () => {
    const { s, fake, reads } = await mk();
    await s.load('gmaoCorr'); await s.refresh();
    const n = reads().length;
    await s.refresh();
    expect(reads()).toHaveLength(n);
    fake.db.GS_Gmao_Corr.modified = '2026-12-02T08:00:00Z'; fake.db.GS_Gmao_Corr.rows[0].fields.Etat = 'Terminé';
    expect(await s.refresh()).toBe(true);
    expect(s.st.gmaoCorr[0].Etat).toBe('Terminé');
  });
});

describe('Filtres de colonnes', () => {
  const rows = [{ a: 'b10' }, { a: 'b2' }, { a: 'b2' }, { a: '' }];
  it('les valeurs proposées ne sont calculées que quand on entre dans la case', () => {
    let n = 0; const getters = [(r) => { n++; return r.a; }], f = {};
    document.body.innerHTML = `<table><thead>${cfRow(rows, getters, f, 'k')}</thead></table>`;
    expect(n).toBe(0);
    cfBind(document.body, f, () => {});
    document.querySelector('[data-cf]').dispatchEvent(new Event('focus'));
    expect([...document.querySelectorAll('option')].map((o) => o.value)).toEqual(['b2', 'b10']);
  });
});

it('l\'outil PDF n\'est pas chargé au démarrage', () => {
  expect(readFileSync('src/views/cr-suivi.js', 'utf8')).not.toMatch(/^import .*attestation-pdf/m);
});

describe('Écran DI / Préventif', () => {
  const ctxOf = (s, el) => ({ store: s, st: s.st, el, setSp: () => {}, isCurrent: () => true, route: 'hist', openDrawer: () => {}, toast: () => {} });
  it('la liste DI se charge en même temps que les événements, pas après', async () => {
    const { history } = await import('../src/views/history.js');
    const el = document.createElement('div'); document.body.append(el);
    const first = await mk(); first.s.st.site = 'Site 1 - 1234';
    await history(ctxOf(first.s, el));
    el.querySelector('[data-c="di"]').click(); // l'onglet DI reste choisi au retour sur l'écran
    const { s } = await mk(); s.st.site = 'Site 1 - 1234';
    const order = [], load = s.load; let free;
    s.load = (k, o) => { order.push(k); return k === 'entries' ? new Promise((r) => { free = r; }).then(() => load(k, o)) : load(k, o); };
    const p = history(ctxOf(s, el));
    await new Promise((r) => setTimeout(r, 0));
    expect(order).toEqual(['entries', 'gmaoCorr']);
    free(); await p;
    await new Promise((r) => setTimeout(r, 20));
    expect(el.textContent).toContain('Fuite');
  });
});
