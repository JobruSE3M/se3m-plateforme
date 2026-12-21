// @vitest-environment jsdom
/* Règle : une ligne déjà dans SharePoint et sans modification ne déclenche aucune écriture. */
import { describe, it, expect } from 'vitest';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { convertHist } from '../src/core/import-hist.js';
import { adminEdit } from '../src/views/admin-edit.js';

const DATA = () => ({
  GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }],
  GS_Stock: [{ Title: 'Filtre', Client: 'A', Quantite: 3, MajPar: 'autre@demo.fr' }],
  GS_Entries: [{ Title: 'e1', Client: 'A', EntryType: 'Information', DateDebut: '2026-12-01', Operations: 'x' }],
  GS_Taches: [{ Title: 'T', Client: 'A', AssigneA: 'RS@demo.fr', Priorite: 'Normale', StatutRS: 'En cours', StatutRA: 'Vu', Suivi: 'journal' }],
  GS_Readings: [{ Title: 'r1', MeterId: 'm1', Period: '2026-11-01', IndexValue: 12, UserId: 'autre@demo.fr' }],
  GS_GeneralConsumptions: [{ Title: 'g1', MeterId: 'm1', ClientId: 'A', Period: '2026-11-01', ConsumptionValue: 7 }],
  GS_Planning: [{ Title: 'A', DataJSON: '{"employees":["Ana"],"cells":{"0_2026-12-1":"0"}}' }],
});
async function setup(...keys) {
  const fake = createFakeGraphFetch({ lists: DATA(), pageSize: 50 }), writes = [];
  const g = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: (u, o) => { if (o.method !== 'GET') writes.push(o.method); return fake.fetchImpl(u, o); } });
  const s = createStore(g, 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await s.boot(); for (const k of keys) await s.load(k);
  return { s, writes };
}
const M = { id: 'm1', clientId: 'A' };

describe('Ligne inchangée = aucune écriture', () => {
  it('fiche stock', async () => {
    const { s, writes } = await setup('stock'); const b = s.st.stock[0];
    const r = await s.saveStock({ ...b }, b);
    expect([writes, r.qty, r.by]).toEqual([[], 3, 'autre@demo.fr']);
  });
  it('événement', async () => {
    const { s, writes } = await setup('entries'); const e = s.st.entries[0];
    await s.saveEntry({ ...e, dateFin: e.dateFin || e.dateDebut }, e);
    expect(writes).toEqual([]);
  });
  it('suivi : fiche, statut RS et statut RA identiques', async () => {
    const { s, writes } = await setup('tasks'); const t = s.st.tasks[0];
    await s.saveTask({ ...t }); await s.rsUpdate(t, { status: 'En cours' }); await s.raUpdate(t, { status: 'Vu' });
    expect(writes).toEqual([]);
    expect(s.st.tasks[0].log).toBe('journal');
  });
  it('suivi : un commentaire ou un vrai changement est toujours écrit', async () => {
    const { s, writes } = await setup('tasks'); const t = s.st.tasks[0];
    await s.rsUpdate(t, { note: 'relancé' }); await s.rsUpdate(t, { status: 'Fait' }); await s.saveTask({ ...s.st.tasks[0], title: 'T2' });
    expect(writes).toHaveLength(3);
    expect(s.st.tasks[0]).toMatchObject({ title: 'T2', rs: 'Fait', ra: 'À voir' });
  });
  it('index et consommation d\'un général', async () => {
    const { s, writes } = await setup('readings', 'generalConsumptions');
    await s.upsertReading(M, '2026-11-01', 12); await s.upsertGeneralConsumption(M, '2026-11-01', 7);
    expect(writes).toEqual([]);
    await s.upsertReading(M, '2026-11-01', 13);
    expect(writes).toEqual(['PATCH']);
  });
  it('planning', async () => {
    const { s, writes } = await setup('planning');
    await s.savePlanning('planning', 'A', { cells: [{ name: 'Ana', key: '2026-12-1', code: '0' }] });
    expect(writes).toEqual([]);
  });
  it('import d\'historique : une ligne identique ne propose ni ajout ni modification', () => {
    const S = { cols: ['d', 'o', 'l'], rows: [['2026-12-01', 'Texte', 'RDC']], hdr: 0, map: { d: 'DateDebut', o: 'Operations', l: 'Localisation' }, defType: 'Information', defClient: 'A', copyEnd: true, valType: {}, valClient: {}, valBat: {} };
    const [deja] = convertHist(S, { clients: ['A'], existing: [] }).ok;
    const r = convertHist(S, { clients: ['A'], existing: [{ ...deja, spId: '1' }] });
    expect([r.ok, r.upd, r.near, r.dupSp]).toEqual([[], [], [], 1]);
  });
  it('accès d\'un compte', async () => {
    document.body.innerHTML = '<div id="toast"></div><div id="b"></div>';
    const box = document.getElementById('b'), upd = [];
    const st = { email: 'a@demo.fr', realRole: 'admin', users: [{ email: 'rs@demo.fr', role: 'rs', spId: '1' }], clients: ['A', 'B'], access: { 'rs@demo.fr': ['B', 'A'] }, modules: {} };
    const graph = { items: async (n) => (n === 'GS_Access' ? [{ id: '1', fields: { Title: 'rs@demo.fr', ClientsJSON: '["B","A"]' } }] : []), columns: async () => [{ name: 'ModulesJSON' }], updateItem: async (n, id, f) => { upd.push(f); } };
    await adminEdit({ store: { load: async () => {} }, st, graph, box, isCurrent: () => true });
    const save = async (fn) => { box.querySelector('[data-a="edit"]').click(); fn(); box.querySelector('[data-a="saveAcc"]').click(); await new Promise((ok) => setTimeout(ok, 0)); };
    await save(() => {});
    expect(upd).toEqual([]);
    await save(() => { box.querySelector('[data-site="A"]').checked = false; });
    expect(upd).toHaveLength(1);
  });
});
