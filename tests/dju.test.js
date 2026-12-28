/* DJU Météo-France : calcul, fichiers par années, stations complètes, station mémorisée par site. */
import { describe, it, expect } from 'vitest';
import { djuMonths, djuReader, stationToText, stationFromText, depCode } from '../src/core/dju.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';

const month = (k, n, TN, TX) => Array.from({ length: n }, (_, i) => ({ AAAAMMJJ: `${k}-${String(i + 1).padStart(2, '0')}`, TN, TX }));

describe('calcul', () => {
  it('base − moyenne, jamais négatif, base modifiable', () => {
    expect(djuMonths(month('2026-01', 31, 2, 8))).toEqual({ '2026-01': { v: 403 } });
    expect(djuMonths(month('2026-07', 31, 15, 30))).toEqual({ '2026-07': { v: 0 } });
    expect(djuMonths(month('2026-01', 31, 2, 8), 17)['2026-01'].v).toBe(372);
  });
  it('jours manquants comptés, doublons ignorés, mois vide absent', () => {
    const d = month('2026-02', 26, 0, 10);
    expect(djuMonths([...d, d[0], { AAAAMMJJ: '2026-02-27', TN: null, TX: 5 }])).toEqual({ '2026-02': { v: 338, manque: 2 } });
    expect(djuMonths([])).toEqual({});
  });
  it('département et choix de station', () => {
    expect(['1', '75', '2a', '974', 'x', ''].map(depCode)).toEqual(['01', '75', '20', '974', '', '']);
    const c = { dep: '01', id: '01089001', base: 17.5, nom: 'VILLE - AERO' };
    expect(stationFromText(stationToText(c))).toEqual(c);
    expect([stationFromText(''), stationFromText('n’importe quoi'), stationFromText(undefined)]).toEqual([null, null, null]);
  });
});

describe('lecture data.gouv.fr', () => {
  const mk = (fail) => {
    const calls = [], data = { neuf: [...month('2025-01', 31, 2, 8), ...month('2026-01', 31, 0, 10)], vieux: month('2024-12', 31, 4, 8) };
    const f = async (url) => {
      calls.push(url);
      if (fail) return { ok: false, status: 503 };
      let body;
      if (url.includes('/datasets/')) body = { data: [['avant-1949', 'a'], ['1950-2024', 'vieux'], ['2025-2026', 'neuf']].map(([p, id]) => ({ title: `QUOT_departement_75_periode_${p}_RR-T-Vent`, id })) };
      else if (url.includes('AAAAMMJJ__exact')) body = { data: [{ NUM_POSTE: 75000001, NOM_USUEL: 'B', ALTI: 5, TN: 1, TX: 2 }, { NUM_POSTE: 75000002, NOM_USUEL: 'A', ALTI: 9, TN: 1, TX: url.includes('-11-15') ? null : 2 }], links: {} };
      else { const id = /resources\/(\w+)\//.exec(url)[1], p = +/&page=(\d+)/.exec(url)[1], l = data[id]; body = { data: l.slice((p - 1) * 20, p * 20), links: { next: l.length > p * 20 ? 'oui' : null } }; }
      return { ok: true, json: async () => body };
    };
    return { calls, r: djuReader(f, () => new Date(2026, 11, 28)) };
  };
  it('toutes les pages, fichier ancien lu pour un N-1 plus vieux', async () => {
    const { r } = mk(), s = { dep: '75', id: '75000001', base: 18 };
    expect(await r.mois(s, '2024-12', '2026-01')).toEqual({ '2024-12': { v: 372 }, '2025-01': { v: 403 }, '2026-01': { v: 403 } });
  });
  it('station incomplète écartée', async () => {
    expect(await mk().r.stations('75')).toEqual([{ id: '75000001', nom: 'B', alti: 5 }]);
  });
  it('service en panne : erreur claire', async () => {
    await expect(mk(true).r.stations('75')).rejects.toThrow('ne répond pas');
  });
});

describe('station mémorisée pour le site', () => {
  const mk = async (col, role = 'admin') => {
    const fake = createFakeGraphFetch({ columns: { GS_Clients: col ? [{ name: 'StationMeteo' }] : [] }, lists: { GS_Users: [{ Title: 'a@b.fr', Role: role }], GS_Access: [{ Title: 'a@b.fr', ClientsJSON: '["S"]' }], GS_Clients: [{ Title: 'S' }, { Title: 'T', StationMeteo: '75|75000001|18|VILLE' }], GS_Entries: [] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'a@b.fr', { enabled: true, sites: [] });
    await s.boot();
    return { s, w: () => fake.calls.filter((c) => c.method !== 'GET').map((c) => (typeof c.body === 'string' ? JSON.parse(c.body) : c.body)) };
  };
  const C = { dep: '75', id: '75000001', base: 18, nom: 'VILLE' };
  it('lue à l’ouverture, une seule colonne écrite', async () => {
    const { s, w } = await mk(true);
    expect([s.st.stations.T.choix, s.st.stations.S.choix]).toEqual([C, null]);
    await s.saveStation('S', C);
    expect([w(), s.st.stations.S.choix]).toEqual([[{ StationMeteo: '75|75000001|18|VILLE' }], C]);
  });
  it('colonne absente ou non administrateur : refus sans écriture', async () => {
    const a = await mk(false); await expect(a.s.saveStation('S', C)).rejects.toThrow('StationMeteo'); expect(a.w()).toEqual([]);
    const b = await mk(true, 'rs'); await expect(b.s.saveStation('S', C)).rejects.toThrow('administrateur'); expect(b.w()).toEqual([]);
  });
});
