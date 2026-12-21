/* Faux Microsoft Graph (tests + mode démo ?demo=1). Aucune requête réseau.
   lists : { 'GS_Users': [ {Title, Role}, ... ], ... } */
export function createFakeGraphFetch({ lists = {}, columns = {}, pageSize = 2, throttle = 0, siteHost = 'se3m.sharepoint.com', sitePath = '/sites/GestionDeSite' } = {}) {
  const SID = 'site-1';
  const db = {};
  Object.entries(lists).forEach(([name, rows], li) => {
    db[name] = { id: 'list-' + li, rows: rows.map((f, i) => ({ id: String(i + 1), fields: { ...f } })), next: rows.length + 1 };
  });
  const calls = [];
  const files = [];
  let toThrottle = throttle;

  function res(status, body, headers = {}) {
    return {
      status, ok: status >= 200 && status < 300,
      headers: { get: (k) => headers[k] ?? null },
      json: async () => body,
    };
  }
  const byId = (lid) => Object.entries(db).find(([, l]) => l.id === lid);

  async function fetchImpl(url, { method = 'GET', body, headers = {} } = {}) {
    calls.push({ method, url, body: typeof body === 'string' ? JSON.parse(body) : body ? '[binaire]' : undefined });
    if (!/^Bearer \S+/.test(String(headers.Authorization || ''))) return res(401, { error: { message: 'Unauthorized' } });
    if (toThrottle > 0) { toThrottle--; return res(429, { error: { code: 'TooManyRequests', message: 'throttled' } }, { 'Retry-After': '1' }); }
    const u = new URL(url);
    const p = decodeURIComponent(u.pathname.replace(/^\/v1\.0/, ''));
    const q = Object.fromEntries(u.searchParams);

    let m;
    if (p === `/sites/${siteHost}:${sitePath}`) return res(200, { id: SID });
    if ((m = p.match(/^\/sites\/[^/]+\/drive\/root:\/(.+):\/content$/)) && method === 'PUT') {
      files.push({ path: m[1], size: body ? (body.size ?? body.length ?? 0) : 0 });
      const name = m[1].split('/').pop();
      return res(201, { id: 'file-' + files.length, name, webUrl: 'https://se3m.sharepoint.com/sites/GestionDeSite/Shared%20Documents/' + encodeURI(m[1]) });
    }
    if ((m = p.match(/^\/sites\/([^/]+)\/lists$/)) && method === 'POST') {
      const b = JSON.parse(body);
      if (db[b.displayName]) return res(409, { error: { code: 'nameAlreadyExists', message: 'exists' } });
      const id = 'list-' + Object.keys(db).length;
      db[b.displayName] = { id, rows: [], next: 1 };
      columns[b.displayName] = (b.columns || []).map((c) => ({ ...c, displayName: c.name }));
      return res(201, { id, displayName: b.displayName });
    }
    if ((m = p.match(/^\/sites\/([^/]+)\/lists$/))) {
      let all = Object.entries(db).map(([name, l]) => ({ id: l.id, displayName: name, lastModifiedDateTime: l.modified || '2026-12-01T08:00:00Z' }));
      const f = q.$filter && q.$filter.match(/displayName eq '(.+)'/);
      if (f) all = all.filter((l) => l.displayName === f[1].replace(/''/g, "'"));
      return res(200, { value: all });
    }
    if ((m = p.match(/^\/sites\/[^/]+\/lists\/([^/]+)\/columns$/))) {
      const e = byId(m[1]);
      return e ? res(200, { value: columns[e[0]] || [] }) : res(404, { error: { code: 'itemNotFound', message: 'list' } });
    }
    if ((m = p.match(/^\/sites\/[^/]+\/lists\/([^/]+)\/items$/))) {
      const e = byId(m[1]);
      if (!e) return res(404, { error: { code: 'itemNotFound', message: 'list' } });
      const l = e[1];
      if (method === 'POST') {
        const b = JSON.parse(body);
        const it = { id: String(l.next++), fields: b.fields };
        l.rows.push(it);
        return res(201, it);
      }
      // pagination et filtre comme SharePoint : jeton « Paged=TRUE&p_ID=<dernier id> » en base64, filtre d'égalité sur une colonne
      const after = q.$skiptoken ? Number((/^Paged=TRUE&p_ID=(\d+)$/.exec(atob(q.$skiptoken)) || [])[1]) : 0;
      if (Number.isNaN(after)) return res(400, { error: { code: 'invalidRequest', message: 'skiptoken' } });
      const eq = q.$filter && /^fields\/(\S+) eq '(.*)'$/.exec(q.$filter);
      if (q.$filter && !eq) return res(400, { error: { code: 'invalidRequest', message: 'filter' } });
      const found = l.rows.filter((r) => Number(r.id) > after && (!eq || String(r.fields[eq[1]] ?? '') === eq[2].replace(/''/g, "'")));
      const page = found.slice(0, pageSize);
      const sel = /^fields\(\$select=(.+)\)$/.exec(q.$expand || ''), only = sel && new Set(sel[1].split(','));
      const out = { value: page.map((r) => ({ id: r.id, fields: only ? Object.fromEntries(Object.entries(r.fields).filter(([k]) => only.has(k))) : { ...r.fields } })) };
      if (found.length > pageSize) {
        const n = new URL(url); n.searchParams.set('$skiptoken', btoa('Paged=TRUE&p_ID=' + page[page.length - 1].id));
        out['@odata.nextLink'] = n.toString();
      }
      return res(200, out);
    }
    if ((m = p.match(/^\/sites\/[^/]+\/lists\/([^/]+)\/items\/([^/]+)(\/fields)?$/))) {
      const e = byId(m[1]);
      const it = e && e[1].rows.find((r) => r.id === m[2]);
      if (!it) return res(404, { error: { code: 'itemNotFound', message: 'item' } });
      const eTag = `"${it.id},${it.v || 1}"`;
      if (method === 'PATCH') {
        if (headers['If-Match'] && headers['If-Match'] !== eTag) return res(412, { error: { code: 'preconditionFailed', message: 'eTag' } });
        Object.assign(it.fields, JSON.parse(body)); it.v = (it.v || 1) + 1; return res(200, it.fields);
      }
      if (method === 'DELETE') { e[1].rows = e[1].rows.filter((r) => r !== it); return res(204, null); }
      return res(200, { id: it.id, eTag, fields: { ...it.fields } });
    }
    return res(400, { error: { message: 'Route non simulée : ' + p } });
  }

  return { fetchImpl, calls, db, files };
}
