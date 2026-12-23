// @vitest-environment jsdom
/* Fiche compteur (Données › Compteurs) : généraux proposés comme sous-compteurs, rattachement existant affiché,
   déplacement d'un général à l'autre, aucun lien effacé sans action de l'utilisateur. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { metersData } from '../src/views/meters-data.js';

const M = (id, x = {}) => ({ Title: id, ClientId: 'A', Name: 'N ' + id, EnergyType: 'ELECTRICITE', Unit: 'kWh', IsGeneral: false, ...x });
const G = (id, kids, x = {}) => M(id, { IsGeneral: true, IsCalculated: true, LinkedMeters: JSON.stringify(kids), ...x });
let store, writes, el, failOn;
beforeEach(async () => {
  document.body.innerHTML = '<div id="v"></div><div id="drawer"></div>';
  el = document.querySelector('#v'); writes = []; failOn = 0;
  const fake = createFakeGraphFetch({ lists: {
    GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }],
    GS_Meters: [G('top', ['g1', 'gaz']), G('g1', ['a', 'b']), G('g2', ['c']), M('a'), M('b'), M('c'), M('d'), M('gaz', { EnergyType: 'GAZ' })],
    GS_Readings: [], GS_GeneralConsumptions: [],
  }, pageSize: 50 });
  const fetchImpl = (u, o) => {
    if (o.method !== 'GET') { writes.push(o.method); if (failOn && writes.length >= failOn) return Promise.resolve(new Response('{"error":{"message":"refus"}}', { status: 400 })); }
    return fake.fetchImpl(u, o);
  };
  store = createStore(createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl }), 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await store.boot(); store.st.site = 'A';
  await metersData({ store, st: store.st, el, setSp() {}, isCurrent: () => true, toast() {}, openDrawer: (h) => { document.querySelector('#drawer').innerHTML = h; } });
});
const D = (s) => document.querySelector('#drawer ' + s);
const open = (id) => el.querySelector(`tr[data-k="${id}"]`).click();
const box = (id) => D(`[data-ln="${id}"]`);
const kids = (id) => store.st.meters.find((m) => m.id === id).linkedMeters;
const save = async () => { D('#kSave').click(); await vi.waitFor(() => expect(D('p.muted, p.ferr') && /enregistrée|Erreur/.test(document.querySelector('#drawer').textContent)).toBe(true)); };

describe('Fiche compteur : sous-compteurs', () => {
  it('réenregistrer un général garde ses généraux et les liens non affichés', async () => {
    open('top'); expect(box('g1').checked).toBe(true);
    await save();
    expect(kids('top')).toEqual(['g1', 'gaz']); expect(writes).toEqual([]);
  });
  it('un compteur au-dessus n\'est jamais proposé (boucle)', () => {
    open('g1'); expect(box('top')).toBe(null); expect(box('g2')).not.toBe(null);
  });
  it('affiche le général actuel d\'un compteur déjà rattaché', () => {
    open('g2');
    expect(box('a').closest('label').textContent).toContain('déjà rattaché à N g1');
    expect(box('d').closest('label').textContent).not.toContain('rattaché');
    expect(box('c').closest('label').textContent).not.toContain('rattaché');
  });
  it('cocher un compteur déjà pris le déplace', async () => {
    open('g2'); box('a').checked = true; await save();
    expect([kids('g2').sort(), kids('g1'), writes]).toEqual([['a', 'c'], ['b'], ['PATCH', 'PATCH']]);
    expect(document.querySelector('#drawer').textContent).toContain('N a retiré de N g1');
  });
  it('la recherche filtre la liste sans perdre les cases cochées masquées', async () => {
    open('g2'); const s = D('#k_lnq'); const vis = () => [...document.querySelectorAll('#drawer [data-ln]')].filter((i) => i.closest('label').style.display !== 'none').map((i) => i.dataset.ln);
    expect(D('#k_lnn').textContent).toBe('1 coché');
    s.value = 'D n'; s.dispatchEvent(new Event('input')); expect(vis()).toEqual(['d']);
    box('d').click(); expect(D('#k_lnn').textContent).toBe('2 cochés');
    s.value = 'zzz'; s.dispatchEvent(new Event('input')); expect(vis()).toEqual([]); expect(D('#k_ln0').style.display).toBe('');
    await save(); expect(kids('g2').sort()).toEqual(['c', 'd']);
  });
  it('décocher retire le lien', async () => {
    open('g1'); box('b').checked = false; await save();
    expect(kids('g1')).toEqual(['a']);
  });
  it('retrait refusé par SharePoint : le message le dit, l\'ancien lien reste', async () => {
    failOn = 2; open('g2'); box('a').checked = true; await save();
    expect(document.querySelector('#drawer .ferr').textContent).toContain('N g1');
    expect([kids('g2').sort(), kids('g1')]).toEqual([['a', 'c'], ['a', 'b']]);
  });
});
