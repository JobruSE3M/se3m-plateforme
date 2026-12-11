import { describe, it, expect } from 'vitest';
import { suggestDevisType, devisState, devisFromSP } from '../src/core/lists.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';

describe('Type devis : règles de Joe', () => {
  const t = (o) => suggestDevisType(o).type;
  it('Sécurité prioritaire, même sur un remplacement', () => {
    expect(t('Remplacement de 12 BAES')).toBe('Sécurité');
    expect(t('Levée de réserves bureau de contrôle')).toBe('Sécurité');
    expect(t('Remplacement porte coupe-feu')).toBe('Sécurité');
  });
  it('remplacement = Fonctionnement', () => expect(t('Remplacement pompe double ECS')).toBe('Fonctionnement'));
  it('économie d\'énergie = Amélioration, sinon Confort', () => {
    expect(t('Relamping LED parking')).toBe('Amélioration');
    expect(t('Pose de pics anti-pigeons')).toBe('Confort');
  });
  it('P2 sans type, reste = Fonctionnement', () => {
    expect(t('Contrat de maintenance P2 2027')).toBe('');
    expect(t('Réparation fuite réseau EF')).toBe('Fonctionnement');
  });
  it('statuts Sellsy', () => {
    expect(devisState('Facturé')).toBe('fac');
    expect(devisState('Accepté')).toBe('acc');
    expect(devisState('Refusé')).toBe('ref');
    expect(devisState('Envoyé')).toBe('att');
  });
});

describe('Type devis : écriture', () => {
  it('un PATCH Typedevis par devis modifié, site ouvert seulement', async () => {
    const fake = createFakeGraphFetch({ lists: {
      GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: 'ESSEC' }, { Title: 'Autre' }], GS_Entries: [],
      GS_Devis: [{ Title: 'a', Objet: 'x', Site: 'ESSEC', MontantHT: '1 200,5' }, { Title: 'b', Objet: 'y', Site: 'Autre' }],
    } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: ['ESSEC'] });
    await s.boot();
    const dv = await s.load('devis');
    const a = dv.find((d) => d.id === 'a'), b = dv.find((d) => d.id === 'b');
    expect(a.ht).toBe(1200.5);
    await s.saveDevisTypes([{ devis: a, type: 'Confort' }]);
    const w = fake.calls.filter((c) => c.method !== 'GET');
    expect(w).toHaveLength(1);
    expect(w[0].body).toEqual({ Typedevis: 'Confort' });
    await expect(s.saveDevisTypes([{ devis: b, type: 'Confort' }])).rejects.toThrow();
    expect(fake.calls.filter((c) => c.method !== 'GET')).toHaveLength(1);
  });
});

describe('devisFromSP : liste GS_Devis créée depuis Excel (champs relus par nom affiché)', () => {
  it('lit Numéro, Client/Prospect, Date, Montant HT, Site', () => {
    const d = devisFromSP('7', { Title: '38792900', 'Numéro': 'DEV-1', 'Client/Prospect': 'AFUL', Date: '2023-04-02T22:00:00Z', 'Montant HT': 400, 'Montant TTC': 480, Site: 'CPG - BELAIR - 7929 ', Statut: 'Facturé' });
    expect(d).toMatchObject({ numero: 'DEV-1', client: 'AFUL', date: '2023-04-03', ht: 400, ttc: 480, site: 'CPG - BELAIR - 7929' });
  });
});

describe('store.refresh : relit les listes chargées et signale un changement', () => {
  it('rend false sans changement', async () => {
    const fake = createFakeGraphFetch();
    const graph = createGraph({ getToken: async () => 't', fetchImpl: fake.fetchImpl, siteHost: 'x', sitePath: '/sites/x', base: 'https://graph.microsoft.com/v1.0', writesEnabled: true });
    const store = createStore(graph, 'a@b.fr', { enabled: true, sites: [] });
    await store.load('devis').catch(() => null);
    expect(await store.refresh()).toBe(false);
  });
});
