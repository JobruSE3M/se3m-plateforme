import { describe, it, expect } from 'vitest';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore, WriteError } from '../src/core/store.js';
import { createCrStore } from '../src/cr/store-cr.js';
import { parseReport } from '../src/cr/parse.js';
import { loadFixture } from './helpers/cr.js';

const SP = { siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' };
const lists = () => ({
  GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }, { Title: 'tech@se3m.fr', Role: 'user' }],
  GS_Access: [{ Title: 'tech@se3m.fr', ClientsJSON: '["Votre site"]' }],
  GS_Clients: [{ Title: 'Votre site' }, { Title: 'ESSEC' }],
  GS_CR_Rapports: [], GS_CR_Observations: [], GS_CR_Sites: [],
});
async function mk(email = 'joe@se3m.fr') {
  const fake = createFakeGraphFetch({ lists: lists(), pageSize: 50 });
  const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, ...SP });
  const s = createStore(g, email, { enabled: true, sites: ['Votre site'] });
  await s.boot();
  return { c: createCrStore(g, s), fake };
}
const writes = (fake) => fake.calls.filter((x) => x.method !== 'GET');
const soc = () => parseReport(loadFixture('socotec-msi'));

describe('Écritures CR', () => {
  it('import Socotec : 1 rapport + 2 observations + 1 nom de site', async () => {
    const { c, fake } = await mk();
    const r = await c.importReport(soc(), { client: 'Votre site' });
    expect(r).toEqual({ created: { rapport: true, obs: 2 }, skipped: [] });
    const w = writes(fake);
    expect(w.map((x) => x.method)).toEqual(['POST', 'POST', 'POST', 'POST']);
    expect(w[1].body.fields).toMatchObject({ Title: 'Socotec|38840/26/9376', Client: 'Votre site', NbObs: 2, ProchaineVisite: '2027-09-01' });
    expect(w[2].body.fields).toMatchObject({ Title: 'Socotec-38840/26/9376-01', RapportKey: 'Socotec|38840/26/9376', Statut: 'Ouvert', Recurrente: 'Non' });
    expect(c.cr.sites['sci beta']).toBe('Votre site');
  });
  it('réimport du même PDF : aucune écriture', async () => {
    const { c, fake } = await mk();
    await c.importReport(soc(), { client: 'Votre site' });
    const n = writes(fake).length;
    const r = await c.importReport(soc(), { client: 'Votre site' });
    expect(r.created).toEqual({ rapport: false, obs: 0 });
    expect(writes(fake).length).toBe(n);
  });
  it('site hors liste blanche, site vide, non-admin : refus sans écriture', async () => {
    const { c, fake } = await mk();
    await expect(c.importReport(soc(), { client: 'ESSEC' })).rejects.toBeInstanceOf(WriteError);
    await expect(c.importReport(soc(), { client: '' })).rejects.toBeInstanceOf(WriteError);
    const t = await mk('tech@se3m.fr');
    await expect(t.c.importReport(soc(), { client: 'Votre site' })).rejects.toThrow(/admins/);
    expect(writes(fake).length + writes(t.fake).length).toBe(0);
  });
  it('rapport sans observation : 1 ligne, NbObs 0', async () => {
    const { c, fake } = await mk();
    await c.importReport(parseReport(loadFixture('qc-levage')), { client: 'Votre site' });
    const rows = writes(fake).filter((x) => /list-1\b|GS_CR_Rapports/.test(x.url) || x.body.fields.NbObs !== undefined);
    expect(rows).toHaveLength(1);
    expect(rows[0].body.fields.NbObs).toBe(0);
  });
  it('lien de récurrence décidé à l’écran', async () => {
    const { c, fake } = await mk();
    await c.importReport(soc(), { client: 'Votre site', links: { 1: { refOrigine: 'Socotec-OLD-03', datePremierSignalement: '2025-09-01' } } });
    const o = writes(fake).find((x) => x.body.fields.Title === 'Socotec-38840/26/9376-01');
    expect(o.body.fields).toMatchObject({ Recurrente: 'Oui', RefOrigine: 'Socotec-OLD-03', DatePremierSignalement: '2025-09-01' });
  });
  it('mise à jour du statut : 1 PATCH, date de levée auto ; jamais de DELETE', async () => {
    const { c, fake } = await mk();
    await c.importReport(soc(), { client: 'Votre site' });
    const o = c.cr.observations[0];
    await c.updateObs(o.id, { statut: 'Levé' });
    const p = writes(fake).filter((x) => x.method === 'PATCH');
    expect(p).toHaveLength(1);
    expect(p[0].body.Statut).toBe('Levé');
    expect(p[0].body.DateLevee).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fake.calls.some((x) => x.method === 'DELETE')).toBe(false);
  });
});
