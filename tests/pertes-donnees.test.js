import { describe, it, expect } from 'vitest';
import { createStore, WriteError } from '../src/core/store.js';
import { createCrStore } from '../src/cr/store-cr.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { taskLate } from '../src/core/lists.js';
import { siteSummary, raHome } from '../src/views/ra-home.js';

const conf = { siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, getToken: async () => 'tk' };
const base = () => ({ GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }, { Title: 'B' }] });
const mk = (lists) => { const fake = createFakeGraphFetch({ lists: { ...base(), ...lists }, pageSize: 50 }); return createGraph({ ...conf, fetchImpl: fake.fetchImpl }); };
const open = async (g, ...keys) => { const s = createStore(g, 'a@demo.fr', { enabled: true, sites: [], gmao: true }); await s.boot(); for (const k of keys) await s.load(k); return s; };

describe('Planning illisible', () => {
  it('refuse d\'enregistrer et laisse la ligne intacte', async () => {
    const abime = '{"employees":["Ana","Bob"],"cells":{';
    const g = mk({ GS_Planning: [{ Title: 'A', DataJSON: abime }] });
    const s = await open(g, 'planning');
    await expect(s.savePlanning('planning', 'A', { cells: [{ name: 'Zoé', key: '2026-1-6', code: '0' }] })).rejects.toBeInstanceOf(WriteError);
    expect((await g.items('GS_Planning'))[0].fields.DataJSON).toBe(abime);
  });
});

describe('Fiche stock ouverte pendant une sortie', () => {
  const lists = () => ({ GS_Stock: [{ Title: 'Filtre', Client: 'A', Quantite: 10, SeuilMini: 2 }] });
  it('modifier le commentaire garde la quantité du collègue', async () => {
    const g = mk(lists()), a = await open(g, 'stock'), b = await open(g, 'stock');
    const fiche = a.st.stock[0];
    await b.adjustStock(b.st.stock[0], -4);
    const r = await a.saveStock({ ...fiche, note: 'ok' }, fiche);
    const f = (await g.items('GS_Stock'))[0].fields;
    expect([f.Quantite, f.Commentaire, r.qty]).toEqual([6, 'ok', 6]);
  });
  it('changer la quantité est refusé si elle a bougé entre-temps', async () => {
    const g = mk(lists()), a = await open(g, 'stock'), b = await open(g, 'stock');
    const fiche = a.st.stock[0];
    await b.adjustStock(b.st.stock[0], -4);
    await expect(a.saveStock({ ...fiche, qty: 12 }, fiche)).rejects.toThrow(/quantité/i);
    expect((await g.items('GS_Stock'))[0].fields.Quantite).toBe(6);
  });
});

describe('Événement modifié par deux personnes', () => {
  it('garde le champ modifié par l\'autre', async () => {
    const g = mk({ GS_Entries: [{ Title: 'e1', Client: 'A', EntryType: 'Information', DateDebut: '2026-12-01', Operations: 'x', Commentaire: '' }] });
    const a = await open(g, 'entries'), b = await open(g, 'entries');
    const ea = a.st.entries[0], eb = b.st.entries[0];
    await b.saveEntry({ ...eb, operations: 'par B' }, eb);
    await a.saveEntry({ ...ea, commentaire: 'par A' }, ea);
    const f = (await g.items('GS_Entries'))[0].fields;
    expect([f.Operations, f.Commentaire]).toEqual(['par B', 'par A']);
  });
});

describe('Import CR coupé', () => {
  const rap = () => ({ org: 'BV', numRapport: 'R1', nomRapport: 'N', typeControle: 'Gaz', observations: [1, 2, 3].map((n) => ({ n, refObs: 'o' + n, constat: 'c' + n })) });
  const coupe = async () => {
    const g = mk({ GS_CR_Rapports: [], GS_CR_Observations: [], GS_CR_Sites: [] });
    const s = await open(g);
    let k = 0;
    const g2 = { ...g, createItem: async (l, f) => { if (l === 'GS_CR_Observations' && ++k === 2) throw new Error('coupure'); return g.createItem(l, f); } };
    await expect(createCrStore(g2, s).importReport(rap(), { client: 'A' })).rejects.toThrow('coupure');
    return { g, s };
  };
  it('la relance ajoute seulement les observations manquantes', async () => {
    const { g, s } = await coupe();
    const r = await createCrStore(g, s).importReport(rap(), { client: 'A' });
    expect(r.created).toEqual({ rapport: false, obs: 2 });
    expect((await g.items('GS_CR_Observations')).map((x) => x.fields.Title)).toEqual(['o1', 'o2', 'o3']);
    expect(await g.items('GS_CR_Rapports')).toHaveLength(1);
  });
  it('refuse de compléter un rapport rattaché à un autre site', async () => {
    const { g, s } = await coupe();
    await expect(createCrStore(g, s).importReport(rap(), { client: 'B' })).rejects.toBeInstanceOf(WriteError);
    expect(await g.items('GS_CR_Observations')).toHaveLength(1);
  });
});

describe('Réponse 504', () => {
  const mk504 = (status) => {
    const n = { POST: 0, PATCH: 0 };
    const g = createGraph({ ...conf, sleep: async () => {}, fetchImpl: async (u, o) => {
      if (n[o.method] !== undefined && ++n[o.method] === 1) return { status, ok: false, headers: { get: () => null }, json: async () => ({}) };
      return { status: 200, ok: true, json: async () => ({ id: '1', value: [{ id: 'l', displayName: 'L' }] }) };
    } });
    return { g, n };
  };
  it('une création n\'est pas renvoyée', async () => {
    const { g, n } = mk504(504);
    await expect(g.createItem('L', {})).rejects.toThrow(/vérifie/i);
    expect(n.POST).toBe(1);
  });
  it('une création refusée pour surcharge (429) et une mise à jour (504) sont renvoyées', async () => {
    const a = mk504(429); await a.g.createItem('L', {}); expect(a.n.POST).toBe(2);
    const b = mk504(504); await b.g.updateItem('L', '1', {}); expect(b.n.PATCH).toBe(2);
  });
});

describe('Date du jour à Paris juste après minuit', () => {
  const nuit = new Date(2027, 0, 1, 0, 30); // 1er janvier 00 h 30, heure locale
  it('un suivi à échéance la veille est en retard', () => {
    expect(taskLate({ due: '2026-12-31', rs: 'À faire', ra: 'Vu' }, nuit)).toBe(true);
  });
  it('les faits marquants du mois sont ceux du nouveau mois', () => {
    expect(siteSummary('A', { entries: [{ client: 'A', type: 'Fait marquant', dateDebut: '2027-01-01' }] }, nuit).fm).toBe(1);
  });
});

describe('Accueil RA quand une liste n\'est pas lue', () => {
  it('n\'affiche ni « RAS » ni « aucune saisie »', async () => {
    const el = { innerHTML: '', querySelectorAll: () => [] };
    const lu = { devis: [], gmaoCorr: [], stock: [], tasks: [] };
    const store = { role: 'ra', rights: null, load: async (k) => { if (!lu[k]) throw new Error('illisible'); return lu[k]; } };
    await raHome({ store, st: { email: 'ra@demo.fr', sites: ['A'] }, el, setSp: () => {}, isCurrent: () => true, go: () => {} });
    expect(el.innerHTML).not.toContain('RAS');
    expect(el.innerHTML).not.toContain('aucune saisie');
    expect(el.innerHTML).toContain('non lu');
  });
});
