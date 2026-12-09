/* État de l'app et chargement des listes (lecture seule au lot 1). */
import { LISTS } from '../config.js';
import { userFromSP, accessFromSP, clientsFromSP, entryFromSP, planningFromSP } from './lists.js';
import { roleOf, sitesFor } from './roles.js';

export function createStore(graph, email) {
  const st = {
    email: String(email || '').toLowerCase(),
    realRole: 'user',
    previewRs: false,
    users: [], access: {}, clients: [], sites: [], entries: [], planning: {}, planningSst: {},
    status: {}, // clé de liste -> { state: 'load' | 'ok' | 'err', n, ms, error }
  };
  const cache = new Map();

  const parsers = {
    users: (it) => it.map((i) => userFromSP(i.id, i.fields)),
    access: accessFromSP,
    clients: clientsFromSP,
    entries: (it) => it.map((i) => entryFromSP(i.id, i.fields))
      .sort((a, b) => (b.dateDebut || '').localeCompare(a.dateDebut || '')),
    planning: (it) => planningFromSP(it, () => ({ employees: [], cells: {} })),
    planningSst: (it) => planningFromSP(it, () => ({ ssts: [], cells: {} })),
  };

  function load(key, { force = false } = {}) {
    if (!force && cache.has(key)) return cache.get(key);
    const t0 = Date.now();
    st.status[key] = { state: 'load' };
    const p = graph.items(LISTS[key].name).then((items) => {
      st[key] = parsers[key](items);
      st.status[key] = { state: 'ok', n: items.length, ms: Date.now() - t0 };
      return st[key];
    }, (e) => {
      st.status[key] = { state: 'err', error: e.message };
      cache.delete(key);
      throw e;
    });
    cache.set(key, p);
    return p;
  }

  /* Socle : utilisateurs, accès, sites -> rôle + sites visibles */
  async function boot() {
    await Promise.all([load('users'), load('access'), load('clients')]);
    st.realRole = roleOf(st.email, st.users);
    st.sites = sitesFor(st.email, st.realRole, st.clients, st.access);
    st.known = st.users.some((u) => u.email === st.email);
    return st;
  }

  return {
    st, load, boot,
    get role() { return st.realRole === 'admin' && st.previewRs ? 'rs' : st.realRole; },
  };
}
