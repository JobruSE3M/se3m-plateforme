import { test, expect, beforeEach } from 'vitest';
import { createGraph } from '../src/core/graph.js';

let mem;
beforeEach(() => { mem = {}; globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } }; });
const ok = (body) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body });
function fake(lists, calls) {
  return async (url) => {
    calls.push(url);
    if (/\/sites\/[^/]+:/.test(url)) return ok({ id: 'sid' });
    if (/\/lists\?/.test(url)) return ok({ value: Object.entries(lists).map(([d, id]) => ({ id, displayName: d })) });
    const m = url.match(/lists\/([^/]+)\/items/);
    if (m && !Object.values(lists).includes(m[1])) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({ error: { message: 'not found' } }) };
    return ok({ value: [{ id: '1', fields: { Title: 'x' } }] });
  };
}
const mk = (lists, calls) => createGraph({ getToken: async () => 't', fetchImpl: fake(lists, calls), base: 'https://g', siteHost: 'h', sitePath: '/p' });

test('un seul appel pour les identifiants de toutes les listes, puis mémorisés', async () => {
  const calls = [];
  const g = mk({ A: 'la', B: 'lb' }, calls);
  await Promise.all([g.items('A'), g.items('B')]);
  expect(calls.filter((u) => /\/lists\?/.test(u))).toHaveLength(1);
  const calls2 = [];
  await mk({ A: 'la', B: 'lb' }, calls2).items('A');
  expect(calls2).toHaveLength(1); // directement les éléments
});

test('liste recréée : identifiants oubliés puis relus', async () => {
  await mk({ A: 'old' }, []).items('A');
  const calls = [];
  const r = await mk({ A: 'new' }, calls).items('A');
  expect(r).toHaveLength(1);
  expect(calls.some((u) => u.includes('lists/new/items'))).toBe(true);
});
