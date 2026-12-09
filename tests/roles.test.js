import { describe, it, expect } from 'vitest';
import { can, menuFor, roleOf, sitesFor, readOnly } from '../src/core/roles.js';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';

describe('droits par rôle', () => {
  it('admin voit tout', () => {
    expect(can('admin', 'data:gmao')).toBe(true);
    expect(menuFor('admin').map((a) => a.id)).toEqual(['home', 'site', 'rep', 'cr', 'data']);
  });
  it('RS : écrans masqués', () => {
    ['site:new', 'site:ronde', 'site:admin', 'data:gmao', 'data:import'].forEach((r) => expect(can('rs', r)).toBe(false));
    ['site:plan', 'site:sst', 'site:conso', 'rep:list', 'rep:edit', 'data:hist'].forEach((r) => expect(can('rs', r)).toBe(true));
    expect(menuFor('rs').find((a) => a.id === 'rep').views.map((v) => v.label)).toEqual(['Rapports', 'Consulter le rapport']);
    expect(readOnly('rs', 'site:plan')).toBe(false); // le RS modifie les plannings (Joe 09/12)
    expect(readOnly('rs', 'data:hist')).toBe(true);
  });
  it('user : Gestion de site, pas de Reporting ni d\'admin', () => {
    expect(can('user', 'site:new')).toBe(true);
    expect(can('user', 'site:admin')).toBe(false);
    expect(can('user', 'rep:edit')).toBe(false);
    expect(readOnly('user', 'data:hist')).toBe(true);
  });
  it('rôle inconnu = user', () => {
    expect(can('xyz', 'site:admin')).toBe(false);
    expect(roleOf('nobody@se3m.fr', [])).toBe('user');
  });
  it('sites : admin = tous, sinon GS_Access ∩ GS_Clients', () => {
    const clients = ['A', 'B', 'C'];
    expect(sitesFor('x@se3m.fr', 'admin', clients, {})).toEqual(clients);
    expect(sitesFor('X@se3m.fr', 'rs', clients, { 'x@se3m.fr': ['B', 'Z'] })).toEqual(['B']);
    expect(sitesFor('y@se3m.fr', 'user', clients, {})).toEqual([]);
  });
});

describe('store.boot sur faux Graph', () => {
  const lists = {
    GS_Users: [{ Title: 'Joe@se3m.fr', Role: 'admin' }, { Title: 'rs@se3m.fr', Role: 'RS' }],
    GS_Access: [{ Title: 'rs@se3m.fr', ClientsJSON: '["ESSEC"]' }],
    GS_Clients: [{ Title: 'ESSEC' }, { Title: 'Caudalie' }],
  };
  const g = () => createGraph({ getToken: async () => 'tk', fetchImpl: createFakeGraphFetch({ lists }).fetchImpl, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });

  it('admin : tous les sites, aperçu RS possible', async () => {
    const s = createStore(g(), 'joe@se3m.fr');
    await s.boot();
    expect(s.role).toBe('admin');
    expect(s.st.sites).toEqual(['Caudalie', 'ESSEC']);
    s.st.previewRs = true;
    expect(s.role).toBe('rs');
  });
  it('RS : ses sites seulement, ne peut pas se mettre admin', async () => {
    const s = createStore(g(), 'rs@se3m.fr');
    await s.boot();
    expect(s.role).toBe('rs');
    expect(s.st.sites).toEqual(['ESSEC']);
    s.st.previewRs = false;
    expect(s.role).toBe('rs');
  });
  it('compte absent de GS_Users = user, sans écriture', async () => {
    const fake = createFakeGraphFetch({ lists });
    const s = createStore(createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' }), 'new@se3m.fr');
    await s.boot();
    expect(s.role).toBe('user');
    expect(s.st.known).toBe(false);
    expect(fake.calls.every((c) => c.method === 'GET')).toBe(true);
  });
});
