/* Enregistrement des rapports (public/studio/webapi.js) : lecture légère avant d'écrire, et l'automatique n'écrase pas une version plus récente. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/studio/webapi.js', import.meta.url), 'utf-8');

/* fausse liste GS_StudioConfigs : chaque écriture avance l'horloge */
function open() {
  const db = [], calls = [];
  let clock = 0;
  const stamp = () => `2026-12-23T10:00:${String(++clock).padStart(2, '0')}Z`;
  const reply = (status, body) => ({ status, ok: status < 400, headers: { get: () => null }, json: async () => body });
  const fetch = async (url, o) => {
    const u = decodeURIComponent(url), body = o.body && JSON.parse(o.body);
    calls.push(o.method + ' ' + u);
    if (u.includes('/columns')) return reply(200, { value: [{ name: 'Title' }, { name: 'Json' }] });
    if (u.includes('GS_Users')) return reply(200, { value: [{ id: 'LU' }] });
    if (u.includes('/lists?')) return reply(200, { value: [{ id: 'LC' }] });
    if (u.includes('/lists/LU/')) return reply(200, { value: [{ id: '1', fields: { Title: 'a@b', Email: 'a@b', Role: 'admin' } }] });
    const one = /items\/(\d+)/.exec(u);
    if (o.method === 'PATCH') { const it = db.find((x) => x.id === one[1]); Object.assign(it.fields, body, { Modified: stamp() }); return reply(200, it.fields); }
    if (o.method === 'POST') { const it = { id: String(db.length + 1), fields: { ...body.fields, Modified: stamp() } }; db.push(it); return reply(201, it); }
    if (one) return reply(200, db.find((x) => x.id === one[1]));
    if (u.includes('/items')) return reply(200, { value: db.map((x) => ({ id: x.id, fields: { ...x.fields } })) });
    return reply(200, { id: 'S1' });
  };
  const window = { STUDIO_WEB_CONFIG: { graphBase: 'https://graph', siteHost: 'h', sitePath: '/p' }, parent: { SE3M_HOST: { account: { username: 'a@b' }, token: async () => 't', role: 'admin' } } };
  new Function('window', 'location', 'document', 'fetch', src)(window, { search: '' }, { addEventListener() {} }, fetch);
  const put = (R, auto) => window.StudioAPI('configs/R1', { method: 'PUT', body: JSON.stringify(R), auto });
  return { api: window.StudioAPI, put, db, calls, stamp };
}

describe('enregistrement d’un rapport', () => {
  it('plusieurs enregistrements automatiques de suite, contenu relu à l’identique', async () => {
    const { api, put, db } = open();
    await put({ v: 1 }, false); await put({ v: 2 }, true); await put({ v: 3 }, true);
    expect(db.length).toBe(1);
    expect(await api('configs/R1')).toEqual({ v: 3 });
  });
  it('avant d’écrire, seuls titres et dates sont lus (pas le contenu de tous les rapports)', async () => {
    const { put, calls } = open();
    await put({ v: 1 }, false); calls.length = 0; await put({ v: 2 }, true);
    const lists = calls.filter((c) => c.startsWith('GET') && /\/lists\/LC\/items\?/.test(c));
    expect(lists.length).toBe(1);
    expect(lists[0]).toContain('$select=Title,Modified');
  });
  it('modifié ailleurs : l’automatique refuse, Enregistrer remplace, puis l’automatique reprend', async () => {
    const { api, put, db, stamp } = open();
    await put({ v: 1 }, false); await api('configs/R1');
    db[0].fields.Modified = stamp();
    await expect(put({ v: 2 }, true)).rejects.toThrow('modifié ailleurs');
    expect(await open().api('configs')).toEqual([]);
    await put({ v: 2 }, false); await put({ v: 3 }, true);
    expect(await api('configs/R1')).toEqual({ v: 3 });
  });
});
