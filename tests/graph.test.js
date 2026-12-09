import { describe, it, expect } from 'vitest';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';

const SP = { siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' };
const mk = (fake, o = {}) => createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, sleep: async () => {}, ...SP, ...o });

describe('graph', () => {
  it('lit toutes les pages (@odata.nextLink)', async () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ Title: 'c' + i }));
    const fake = createFakeGraphFetch({ lists: { GS_Clients: rows }, pageSize: 3 });
    const it_ = await mk(fake).items('GS_Clients');
    expect(it_.map((x) => x.fields.Title)).toEqual(rows.map((r) => r.Title));
    expect(fake.calls.filter((c) => c.url.includes('/items')).length).toBe(3);
  });

  it('réessaie après un 429', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@se3m.fr' }] }, throttle: 2 });
    const waits = [];
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, sleep: async (ms) => waits.push(ms), ...SP });
    expect((await g.items('GS_Users')).length).toBe(1);
    expect(waits).toEqual([1000, 1000]);
  });

  it('abandonne après le nombre maximal de réessais', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [] }, throttle: 99 });
    await expect(mk(fake, { maxRetries: 2 }).items('GS_Users')).rejects.toMatchObject({ status: 429 });
  });

  it('liste absente : erreur claire', async () => {
    const fake = createFakeGraphFetch({ lists: {} });
    await expect(mk(fake).items('GS_Devis')).rejects.toThrow(/GS_Devis.*introuvable/);
  });

  it('écritures bloquées par défaut (lot 1 en lecture seule)', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Entries: [{ Title: 'x' }] } });
    const g = mk(fake);
    await expect(g.createItem('GS_Entries', { Title: 'y' })).rejects.toMatchObject({ code: 'writesDisabled' });
    await expect(g.updateItem('GS_Entries', '1', { Title: 'y' })).rejects.toMatchObject({ code: 'writesDisabled' });
    await expect(g.deleteItem('GS_Entries', '1', { confirmed: true })).rejects.toMatchObject({ code: 'writesDisabled' });
    expect(fake.calls.some((c) => c.method !== 'GET')).toBe(false);
  });

  it('écritures ligne par ligne, suppression seulement avec accord', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Entries: [{ Title: 'a' }, { Title: 'b' }] } });
    const g = mk(fake, { writesEnabled: true });
    const c = await g.createItem('GS_Entries', { Title: 'c' });
    await g.updateItem('GS_Entries', c.id, { Operations: 'maj' });
    await expect(g.deleteItem('GS_Entries', '1')).rejects.toMatchObject({ code: 'deleteNotConfirmed' });
    expect(fake.db.GS_Entries.rows.map((r) => r.fields.Title)).toEqual(['a', 'b', 'c']);
    expect(fake.db.GS_Entries.rows[2].fields.Operations).toBe('maj');
    // aucune opération de masse : uniquement des appels ciblés
    expect(fake.calls.filter((c) => c.method === 'DELETE').length).toBe(0);
  });

  it('envoie le jeton Bearer', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [] } });
    const g = createGraph({ getToken: async () => '', fetchImpl: fake.fetchImpl, ...SP });
    await expect(g.items('GS_Users')).rejects.toMatchObject({ status: 401 });
  });
});
