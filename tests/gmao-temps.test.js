import { describe, it, expect } from 'vitest';
import { diffRows, parseHours } from '../src/core/gmao.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';

describe('Temps saisi (DI / Préventif)', () => {
  it("un envoi GMAO met à jour un temps importé, jamais un temps saisi à la main", () => {
    for (const [kind, field] of [['di', 'DureeInterventionEffective'], ['oep', 'TempsReel']]) {
      const internal = { Title: 'Title', [field]: field, TempsSaisi: 'TempsSaisi' };
      const existing = [
        { id: '1', fields: { Title: 'A', [field]: 1.5, TempsSaisi: 'joe@se3m.fr' } },
        { id: '2', fields: { Title: 'B', [field]: 2, TempsSaisi: 'joe@se3m.fr' } },
        { id: '3', fields: { Title: 'C', [field]: 2 } },
      ];
      const d = diffRows(kind, [{ Title: 'A', [field]: null }, { Title: 'B', [field]: 5 }, { Title: 'C', [field]: 3 }], existing, internal);
      expect(d.updates).toEqual([{ key: 'C', id: '3', fields: { [field]: 3 } }]);
      expect(d.same).toBe(2);
    }
  });
  it('lit 1:30, 1h30, 1,5 ; vide efface ; refuse le reste', () => {
    expect(['1:30', '1h30', '1,5', '1.5'].map(parseHours)).toEqual([1.5, 1.5, 1.5, 1.5]);
    expect(parseHours('2h')).toBe(2);
    expect(parseHours('  ')).toBe(null);
    for (const bad of ['abc', '-1', '1:75']) expect(parseHours(bad)).toBe(undefined);
  });
  it("écrit dans la colonne interne, pour un admin seulement", async () => {
    const lists = { GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }, { Title: 'rs@se3m.fr', Role: 'user' }], GS_Access: [], GS_Clients: [], GS_Entries: [], GS_Gmao_Corr: [{ Title: 'DI-1' }] };
    const fake = createFakeGraphFetch({ lists, columns: { GS_Gmao_Corr: [{ name: 'field_9', displayName: 'DureeInterventionEffective', number: {} }, { name: 'TempsSaisi', displayName: 'TempsSaisi', text: {} }] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const make = async (mail) => { const s = createStore(g, mail, { enabled: true, sites: [], gmao: true }); await s.boot(); return s; };
    const admin = await make('joe@se3m.fr');
    const row = (await admin.load('gmaoCorr'))[0];
    await expect((await make('rs@se3m.fr')).saveGmaoTime('di', row, 1, 'Site')).rejects.toThrow();
    expect(fake.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
    await admin.saveGmaoTime('di', row, 1.5, 'Site');
    expect(row.DureeInterventionEffective).toBe(1.5);
    const w = fake.calls.filter((c) => c.method !== 'GET');
    expect(w).toHaveLength(1);
    expect(w[0].body).toEqual({ field_9: 1.5, TempsSaisi: 'joe@se3m.fr' });
  });
  it("refuse la saisie si la colonne TempsSaisi n'existe pas", async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [], GS_Entries: [], GS_Gmao_Prev: [{ Title: 'O1' }] }, columns: { GS_Gmao_Prev: [{ name: 'TempsReel', number: {} }] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: [], gmao: true });
    await s.boot();
    await expect(s.saveGmaoTime('oep', (await s.load('gmaoPrev'))[0], 1, 'Site')).rejects.toThrow('TempsSaisi');
    expect(fake.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });
});
