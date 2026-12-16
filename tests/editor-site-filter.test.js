/* Éditeur de rapport : SharePoint ne renvoie que les lignes du site ; en cas de refus, toute la liste est relue. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/studio/webapi.js', import.meta.url), 'utf-8');

function open({ refuseFilter = false } = {}) {
  const calls = [];
  const reply = (status, body) => ({ status, ok: status < 400, headers: { get: () => null }, json: async () => body });
  const fetch = async (url, o) => {
    const u = decodeURIComponent(url);
    calls.push({ u, headers: o.headers });
    if (u.includes('/columns')) return reply(200, { value: [{ name: 'field_1', displayName: 'EnsembleImmobilier' }] });
    if (u.includes('/items')) {
      if (refuseFilter && u.includes('$filter=')) return reply(400, { error: { message: 'colonne non indexée' } });
      return reply(200, { value: [{ id: '1', fields: { field_1: 'SITE - 1' } }] });
    }
    if (u.includes('/lists?')) return reply(200, { value: [{ id: 'L1' }] });
    return reply(200, { id: 'S1' });
  };
  const window = { STUDIO_WEB_CONFIG: { graphBase: 'https://graph', siteHost: 'h', sitePath: '/p' }, parent: { SE3M_HOST: { account: { username: 'a@b' }, token: async () => 't' } } };
  new Function('window', 'location', 'document', 'fetch', src)(window, { search: '' }, { addEventListener() {} }, fetch);
  return { api: window.StudioAPI, calls };
}
const itemCalls = (calls) => calls.filter((c) => c.u.includes('/items'));
const rows = (site) => 'rows?list=GS_Gmao_Corr&col=EnsembleImmobilier&site=' + encodeURIComponent(site);

describe('lignes d\'un seul site', () => {
  it('filtre sur le nom interne de la colonne, apostrophes et « & » compris', async () => {
    const { api, calls } = open();
    const out = await api(rows("TOUR L'A & B - 1"));
    expect(out).toEqual([{ EnsembleImmobilier: 'SITE - 1' }]);
    const [c] = itemCalls(calls);
    expect(c.u).toContain("$filter=fields/field_1 eq 'TOUR L''A & B - 1'");
    expect(c.headers.Prefer).toBe('HonorNonIndexedQueriesWarningMayFailRandomly');
  });

  it('filtre refusé par SharePoint : la liste entière est relue', async () => {
    const { api, calls } = open({ refuseFilter: true });
    expect(await api(rows('SITE - 1'))).toEqual([{ EnsembleImmobilier: 'SITE - 1' }]);
    expect(itemCalls(calls).map((c) => c.u.includes('$filter='))).toEqual([true, false]);
  });

  it('sans site : pas de filtre', async () => {
    const { api, calls } = open();
    await api('rows?list=GS_Gmao_Corr');
    expect(itemCalls(calls)[0].u).not.toContain('$filter=');
  });
});
