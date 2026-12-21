/* Défauts confirmés de la review finale : écritures simultanées, contrôles réglementaires, liens, import large. */
import { describe, it, expect } from 'vitest';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { createCrStore } from '../src/cr/store-cr.js';
import { sheetColumns } from '../src/core/import-hist.js';
import { safeUrl } from '../src/ui/dom.js';

const LISTS = () => ({
  GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'A' }],
  GS_Stock: [{ Title: 'Filtre', Client: 'A', Quantite: 10 }, { Title: 'Vide', Client: 'A', Quantite: 0 }],
  GS_Taches: [{ Title: 'T', Client: 'A', AssigneA: 'a@demo.fr', StatutRS: 'À faire', StatutRA: 'Vu', Suivi: 'début' }],
  GS_Planning: [{ Title: 'A', DataJSON: '{"employees":["Ana","Bob"],"cells":{}}' }],
  GS_CR_Rapports: [], GS_CR_Observations: [], GS_CR_Sites: [],
});
/* hook(fake) est appelé une fois, juste avant la première modification : c'est « le collègue » qui enregistre au même moment */
async function mk(...keys) {
  const fake = createFakeGraphFetch({ lists: LISTS(), pageSize: 50 }), t = { hook: null, always: null };
  const g = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, sleep: async () => {},
    fetchImpl: async (u, o) => { if (o.method === 'PATCH') { const h = t.always || t.hook; t.hook = null; if (h) await h(u); } return fake.fetchImpl(u, o); } });
  const s = createStore(g, 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await s.boot(); for (const k of keys) await s.load(k);
  const other = (list, id, fields) => async () => { const u = `https://graph.microsoft.com/v1.0/sites/x/lists/${fake.db[list].id}/items/${id}/fields`; await fake.fetchImpl(u, { method: 'PATCH', body: JSON.stringify(fields), headers: { Authorization: 'Bearer x' } }); };
  const writes = () => fake.calls.filter((c) => c.method !== 'GET').length;
  return { s, fake, t, other, writes, c: createCrStore(g, s) };
}

describe('Deux personnes enregistrent au même instant', () => {
  it('stock : les deux mouvements comptent', async () => {
    const { s, fake, t, other } = await mk('stock');
    t.hook = other('GS_Stock', '1', { Quantite: 7 });
    const r = await s.adjustStock(s.st.stock.find((x) => x.article === 'Filtre'), -2);
    expect([r.qty, fake.db.GS_Stock.rows[0].fields.Quantite]).toEqual([5, 5]);
  });
  it('fiche stock : une quantité corrigée au même moment n\'est pas écrasée', async () => {
    const { s, fake, t, other } = await mk('stock'); const b = s.st.stock.find((x) => x.article === 'Filtre');
    t.hook = other('GS_Stock', '1', { Quantite: 7 });
    await expect(s.saveStock({ ...b, qty: 20 }, b)).rejects.toThrow(/quantité a changé/);
    expect(fake.db.GS_Stock.rows[0].fields.Quantite).toBe(7);
  });
  it('suivi : les deux commentaires sont gardés', async () => {
    const { s, fake, t, other } = await mk('tasks');
    t.hook = other('GS_Taches', '1', { Suivi: 'début\ncollègue' });
    await s.rsUpdate(s.st.tasks[0], { note: 'moi' });
    expect(fake.db.GS_Taches.rows[0].fields.Suivi).toMatch(/début\ncollègue\n.*moi/);
  });
  it('planning : les deux cases sont gardées', async () => {
    const { s, fake, t, other } = await mk('planning');
    t.hook = other('GS_Planning', '1', { DataJSON: '{"employees":["Ana","Bob"],"cells":{"1_2026-12-1":"CP"}}' });
    await s.savePlanning('planning', 'A', { cells: [{ name: 'Ana', key: '2026-12-1', code: '0' }] });
    expect(JSON.parse(fake.db.GS_Planning.rows[0].fields.DataJSON).cells).toEqual({ '1_2026-12-1': 'CP', '0_2026-12-1': '0' });
  });
  it('conflit permanent : message clair, pas de boucle sans fin', async () => {
    const { s, t, other } = await mk('tasks'); let n = 0;
    t.always = (u) => other('GS_Taches', '1', { Suivi: 'x' + n++ })(u);
    await expect(s.rsUpdate(s.st.tasks[0], { note: 'moi' })).rejects.toThrow(/en même temps/);
    expect(n).toBeLessThan(6);
  });
  it('stock déjà à zéro : une sortie n\'écrit rien', async () => {
    const { s, writes } = await mk('stock');
    await s.adjustStock(s.st.stock.find((x) => x.article === 'Vide'), -1);
    expect(writes()).toBe(0);
  });
});

const obs = (n, constat = 'c' + n) => ({ n, codeObs: null, refObs: null, constat, localisation: 'L', datePremierSignalement: null });
const rap = (...observations) => ({ org: 'Qualiconsult', numRapport: '9', nomRapport: 'Z', typeControle: 'RVRE CH', dateVisite: '2026-01-05', observations });

describe('Contrôles réglementaires', () => {
  it('observations sans référence (RVRE CH, aération) : toutes enregistrées, chacune avec sa référence', async () => {
    const { c, fake } = await mk();
    const r = await c.importReport(rap(obs(1), obs(2), obs(3)), { client: 'A' });
    expect(r.created.obs).toBe(3);
    expect(fake.db.GS_CR_Observations.rows.map((x) => x.fields.Title)).toEqual(['Qualiconsult-9-01', 'Qualiconsult-9-02', 'Qualiconsult-9-03']);
  });
  it('rapport déjà importé avec une seule observation : les manquantes sont vues puis ajoutées, sans doublon', async () => {
    const { c, fake } = await mk();
    await c.importReport(rap(obs(1)), { client: 'A' });
    fake.db.GS_CR_Observations.rows[0].fields.Title = null; // ligne laissée par l'ancienne version
    await c.loadCR();
    expect(c.missingObs(rap(obs(1), obs(2), obs(3)))).toHaveLength(2);
    await c.importReport(rap(obs(1), obs(2), obs(3)), { client: 'A' });
    expect(fake.db.GS_CR_Observations.rows.map((x) => x.fields.Constat)).toEqual(['c1', 'c2', 'c3']);
    expect(c.missingObs(rap(obs(1), obs(2), obs(3)))).toEqual([]);
  });
  it('ancienne ligne sans référence : une autre observation au même texte n\'est pas prise pour elle', async () => {
    const { c, fake } = await mk();
    await c.importReport(rap(obs(1, 'idem')), { client: 'A' });
    fake.db.GS_CR_Observations.rows[0].fields.Title = null;
    await c.loadCR();
    await c.importReport(rap(obs(1, 'idem'), obs(2, 'idem')), { client: 'A' });
    expect(fake.db.GS_CR_Observations.rows.map((x) => x.fields.Title)).toEqual([null, 'Qualiconsult-9-02']);
  });
  it('réserve : même valeur = aucune écriture, et seul le champ changé part', async () => {
    const { c, fake, writes } = await mk();
    await c.importReport(rap(obs(1)), { client: 'A' });
    const o = c.cr.observations[0], n = writes();
    await c.updateObs(o.id, { statut: o.statut });
    expect(writes()).toBe(n);
    await c.updateObs(o.id, { commentaire: 'vu' });
    expect(fake.calls.at(-1).body).toEqual({ Commentaire: 'vu' });
  });
});

describe('Liens et import', () => {
  it('un lien qui n\'est pas http(s) n\'est jamais cliquable', () => {
    expect(['javascript:alert(1)', ' JavaScript:x', 'data:text/html,x', '', null].map(safeUrl)).toEqual(['', '', '', '', '']);
    expect(safeUrl(' https://www.dropbox.com/a?b=1 ')).toBe('https://www.dropbox.com/a?b=1');
  });
  it('historique : une colonne remplie seulement après la 50e ligne est vue', () => {
    const rows = [['Date', 'Texte'], ...Array.from({ length: 80 }, () => ['1', 'x']), ['1', 'x', 'tardif']];
    expect(sheetColumns(rows, 0)).toEqual(['Date', 'Texte', 'Colonne 3']);
  });
});
