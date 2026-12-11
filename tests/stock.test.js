import { describe, it, expect } from 'vitest';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { can, readOnly, canWriteKind } from '../src/core/roles.js';
import { lowStock, splitCat, joinCat, stockFromSP } from '../src/core/lists.js';
import { STOCK_COLUMNS } from '../src/config.js';

const mk = (lists) => {
  const fake = createFakeGraphFetch({ lists, pageSize: 50 });
  const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true });
  return { g, fake };
};
const base = () => ({
  GS_Users: [{ Title: 'rs@se3m.fr', Role: 'RS' }, { Title: 'tech@se3m.fr', Role: 'user' }, { Title: 'lect@se3m.fr', Role: 'user' }],
  GS_Access: [{ Title: 'rs@se3m.fr', ClientsJSON: '["A"]' }, { Title: 'tech@se3m.fr', ClientsJSON: '["A"]' }, { Title: 'lect@se3m.fr', ClientsJSON: '["A"]', ModulesJSON: '{"site:stock":"r"}' }],
  GS_Clients: [{ Title: 'A' }, { Title: 'B' }],
  GS_Stock: [{ Title: 'Filtre', Client: 'A', Quantite: 3, SeuilMini: 4 }],
});

describe('Stock', () => {
  it('droits : tous les rôles voient et modifient par défaut', () => {
    ['user', 'rs', 'ra'].forEach((r) => { expect(can(r, 'site:stock')).toBe(true); expect(readOnly(r, 'site:stock')).toBe(false); expect(canWriteKind(r, 'stock')).toBe(true); });
    expect(canWriteKind('rs', 'entry')).toBe(false); // le RS ne gagne pas les événements
    expect(canWriteKind('user', 'stock', { 'site:stock': 'r' })).toBe(false);
  });
  it('catégories : liste + Autre à préciser', () => {
    expect(splitCat('CVC – Filtres')).toEqual({ choice: 'CVC – Filtres', other: '' });
    expect(splitCat('Autre : Portail')).toEqual({ choice: 'Autre', other: 'Portail' });
    expect(splitCat('Truc libre')).toEqual({ choice: 'Autre', other: 'Truc libre' });
    expect(joinCat('Autre', ' Portail ')).toBe('Autre : Portail');
    expect(joinCat('EPI', 'x')).toBe('EPI');
  });
  it('seuil', () => {
    expect(lowStock(stockFromSP('1', { Quantite: 3, SeuilMini: 4 }))).toBe(true);
    expect(lowStock(stockFromSP('1', { Quantite: 4, SeuilMini: 4 }))).toBe(true);
    expect(lowStock(stockFromSP('1', { Quantite: 5, SeuilMini: 4 }))).toBe(false);
    expect(lowStock(stockFromSP('1', { Quantite: 0 }))).toBe(false);
  });
  it('RS : crée, ajuste (relit SharePoint), supprime avec confirmation', async () => {
    const { g, fake } = mk(base());
    const s = createStore(g, 'rs@se3m.fr', { enabled: true, sites: [] });
    await s.boot(); await s.load('stock');
    const r = await s.saveStock({ article: 'Courroie', site: 'A', qty: 2, min: 1, cat: 'CVC – Courroies et poulies' });
    expect(fake.db.GS_Stock.rows.find((x) => x.id === r.spId).fields).toMatchObject({ Title: 'Courroie', Client: 'A', Quantite: 2, SeuilMini: 1, MajPar: 'rs@se3m.fr' });
    fake.db.GS_Stock.rows[0].fields.Quantite = 10; // un collègue a modifié entre-temps
    const a = await s.adjustStock(s.st.stock.find((x) => x.article === 'Filtre'), -1);
    expect(a.qty).toBe(9);
    await expect(s.adjustStock({ ...a, spId: a.spId }, -50)).resolves.toMatchObject({ qty: 0 });
    await expect(s.deleteStock(a)).rejects.toThrow(/accord/);
    await s.deleteStock(a, { confirmed: true });
    expect(fake.db.GS_Stock.rows.some((x) => x.id === a.spId)).toBe(false);
  });
  it('refusé en lecture seule et sans article', async () => {
    const { g } = mk(base());
    const s = createStore(g, 'lect@se3m.fr', { enabled: true, sites: [] });
    await s.boot();
    await expect(s.saveStock({ article: 'X', site: 'A', qty: 1 })).rejects.toThrow(/lecture seule/);
    const t = createStore(g, 'tech@se3m.fr', { enabled: true, sites: [] });
    await t.boot();
    await expect(t.saveStock({ article: ' ', site: 'A' })).rejects.toThrow(/article/);
  });
  it('création de la liste GS_Stock', async () => {
    const L = base(); delete L.GS_Stock;
    const { g, fake } = mk(L);
    await g.createList('GS_Stock', STOCK_COLUMNS);
    expect(fake.db.GS_Stock).toBeTruthy();
    expect((await g.columns('GS_Stock')).map((c) => c.name)).toContain('Quantite');
  });
});
