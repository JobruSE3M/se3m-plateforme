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

describe('droits par compte (GS_Access.ModulesJSON)', () => {
  it('défauts identiques aux anciens droits', async () => {
    const { defaultRights, canWriteKind } = await import('../src/core/roles.js');
    expect(defaultRights('rs')['site:plan']).toBe('w');
    expect(defaultRights('rs')['data:hist']).toBe('r');
    expect(defaultRights('user')['site:new']).toBe('w');
    expect(canWriteKind('rs', 'entry')).toBe(false);
    expect(canWriteKind('rs', 'planning')).toBe(true);
    expect(canWriteKind('user', 'entry')).toBe(true);
  });
  it('personnalisé : écrans et écriture par compte, Administration jamais', async () => {
    const { parseModules, canWriteKind } = await import('../src/core/roles.js');
    const c = parseModules('{"site:new":"w","data:gmao":"w","site:admin":"w","x:y":"w","site:plan":"z"}');
    expect(c).toEqual({ 'site:new': 'w', 'data:gmao': 'r' });
    expect(can('ra', 'data:gmao', c)).toBe(true);
    expect(can('ra', 'site:admin', c)).toBe(false);
    expect(can('ra', 'home:dash', c)).toBe(true);
    expect(can('ra', 'rep:list', c)).toBe(false);
    expect(readOnly('ra', 'data:gmao', c)).toBe(true);
    expect(readOnly('ra', 'site:new', c)).toBe(false);
    expect(canWriteKind('ra', 'entry', c)).toBe(true);
    expect(canWriteKind('ra', 'planning', c)).toBe(false);
    expect(menuFor('ra', c).map((a) => a.id)).toEqual(['home', 'site', 'data']);
    expect(parseModules('')).toBe(null);
    expect(parseModules('pas du json')).toBe(null);
  });
  it('store : droits du compte lus dans GS_Access, aperçu RS de l\'admin non affecté', async () => {
    const lists = {
      GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }, { Title: 'ra@se3m.fr', Role: 'RA' }],
      GS_Access: [{ Title: 'ra@se3m.fr', ClientsJSON: '["ESSEC"]', ModulesJSON: '{"site:new":"w","home:dash":"r"}' }, { Title: 'joe@se3m.fr', ClientsJSON: '[]', ModulesJSON: '{"site:new":"r"}' }],
      GS_Clients: [{ Title: 'ESSEC' }],
    };
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: createFakeGraphFetch({ lists }).fetchImpl, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true });
    const s = createStore(g, 'ra@se3m.fr', { enabled: true, sites: [] });
    await s.boot();
    expect(s.rights).toEqual({ 'site:new': 'w', 'home:dash': 'r' });
    expect(s.canWrite('ESSEC').ok).toBe(true);
    expect(s.canWrite('ESSEC', 'planning').ok).toBe(false);
    const a = createStore(g, 'joe@se3m.fr', { enabled: true, sites: [] });
    await a.boot();
    expect(a.canWrite('ESSEC').ok).toBe(true); // admin : tout, ModulesJSON ignoré
    a.st.previewRs = true;
    expect(a.rights).toBe(null);
    expect(a.canWrite('ESSEC').ok).toBe(false);
  });
});

describe('Accueil RA', () => {
  it('résumé par site : DI ouvertes par code, devis en attente, stock', async () => {
    const { siteSummary } = await import('../src/views/ra-home.js');
    const d = {
      di: [{ EnsembleImmobilier: 'CPG - BELAIR - 7929', Etat: 'En cours', Priorite: 'Haute' }, { EnsembleImmobilier: 'BELAIR 7929', Etat: 'Clôturée' }, { EnsembleImmobilier: 'CPG - BELAIR - 7929', Etat: 'Archivé' }, { EnsembleImmobilier: 'CPG - BELAIR - 7929', Etat: 'Terminé' }, { EnsembleImmobilier: 'Autre - 1111', Etat: 'Nouvelle' }],
      devis: [{ site: 'CPG - BELAIR - 7929', statut: 'Envoyé', ht: 100 }, { site: 'CPG - BELAIR - 7929', statut: 'Accepté', ht: 50 }],
      stock: [{ site: 'CPG - BELAIR - 7929', qty: 1, min: 2 }], entries: [], sst: {},
    };
    const r = siteSummary('CPG - BELAIR - 7929', d, new Date('2026-12-11'));
    expect(r).toMatchObject({ di: 1, urg: 1, devis: 1, devisHt: 100, low: 1, late: 0, alerts: 2 });
  });
});
