/* Client Microsoft Graph pour SharePoint.
   - réessai avec attente sur 429 / 503 / 504 (Retry-After), sauf création après un 504
   - pagination @odata.nextLink
   - écritures ligne par ligne uniquement (create / update / delete explicites), jamais de « tout réécrire »
   - écritures bloquées tant que `writesEnabled` est faux ; suppression seulement avec { confirmed: true } */

export class GraphError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createGraph(opts) {
  const {
    getToken,
    fetchImpl = (...a) => fetch(...a),
    base = 'https://graph.microsoft.com/v1.0',
    siteHost,
    sitePath,
    writesEnabled = false,
    maxRetries = 5,
    sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  } = opts;

  let siteIdP = null;
  const listIds = new Map();
  /* Identifiants du site et des listes mémorisés dans le navigateur (ils ne changent pas) :
     au rechargement, les listes sont lues dès la 1re requête au lieu de 3 allers-retours. */
  const ID_KEY = `se3m-graph-ids:${siteHost}${sitePath}`;
  const mem = (() => { try { return globalThis.localStorage || null; } catch (e) { return null; } })();
  let saved = null;
  try { saved = mem && JSON.parse(mem.getItem(ID_KEY) || 'null'); } catch (e) { saved = null; }
  if (saved && saved.siteId) { siteIdP = Promise.resolve(saved.siteId); Object.entries(saved.lists || {}).forEach(([k, v]) => listIds.set(k, v)); }
  function saveIds(sid) { try { if (mem) mem.setItem(ID_KEY, JSON.stringify({ siteId: sid, lists: Object.fromEntries(listIds) })); } catch (e) { /* stockage plein ou bloqué */ } }
  function forgetIds() { try { if (mem) mem.removeItem(ID_KEY); } catch (e) { /* rien */ } siteIdP = null; listIds.clear(); overviewP = null; }
  let overviewP = null;

  async function req(method, url, body, tries = 0, raw = null, etag = '') {
    const tk = await getToken();
    const full = url.startsWith('http') ? url : base + url;
    const r = await fetchImpl(full, {
      method,
      headers: raw
        ? { Authorization: 'Bearer ' + tk, 'Content-Type': raw.type || 'application/octet-stream' }
        : { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json', Accept: 'application/json', ...(etag ? { 'If-Match': etag } : {}) },
      body: raw ? raw.data : body ? JSON.stringify(body) : undefined,
    });
    // 504 sur une création : SharePoint l'a peut-être faite, la renvoyer créerait un doublon
    if (r.status === 504 && method === 'POST') throw new GraphError('SharePoint n\'a pas répondu à temps : la ligne a peut-être été créée. Vérifie avant de recommencer.', 504, 'createTimeout');
    if ([429, 503, 504].includes(r.status) && tries < maxRetries) {
      const ra = Number(r.headers && r.headers.get && r.headers.get('Retry-After'));
      await sleep((ra > 0 ? ra : Math.min(2 ** tries, 16)) * 1000);
      return req(method, url, body, tries + 1, raw, etag);
    }
    if (r.status === 204) return {};
    let j = {};
    try { j = await r.json(); } catch (e) { j = {}; }
    if (!r.ok) {
      const err = (j && j.error) || {};
      throw new GraphError(err.message || 'Graph ' + r.status, r.status, err.code);
    }
    return j;
  }

  function siteId() {
    if (!siteIdP) {
      siteIdP = req('GET', `/sites/${siteHost}:${sitePath}`).then((s) => { saveIds(s.id); return s.id; });
      siteIdP.catch(() => { siteIdP = null; });
    }
    return siteIdP;
  }

  /* Toutes les listes du site : existence + date de dernière modification, en un appel. */
  async function listsOverview() {
    const sid = await siteId();
    let url = `/sites/${sid}/lists?$select=id,displayName,lastModifiedDateTime&$top=200`;
    let out = [];
    while (url) {
      const r = await req('GET', url);
      out = out.concat(r.value || []);
      url = r['@odata.nextLink'];
    }
    out.forEach((l) => listIds.set(l.displayName, l.id));
    saveIds(sid);
    return out;
  }

  async function listId(name) {
    /* un seul appel pour toutes les listes (au lieu d'un appel par liste) */
    if (!listIds.has(name)) {
      if (!overviewP) { overviewP = listsOverview(); overviewP.catch(() => { overviewP = null; }); }
      try { await overviewP; } catch (e) { /* repli : recherche par nom ci-dessous */ }
    }
    if (!listIds.has(name)) {
      const sid = await siteId();
      const f = encodeURIComponent(`displayName eq '${name.replace(/'/g, "''")}'`);
      const r = await req('GET', `/sites/${sid}/lists?$filter=${f}&$select=id,displayName`);
      const id = (r.value && r.value[0] && r.value[0].id) || null;
      if (!id) throw new GraphError(`Liste « ${name} » introuvable sur le site SharePoint`, 404, 'listNotFound');
      listIds.set(name, id);
      saveIds(sid);
    }
    return listIds.get(name);
  }

  /* Tous les éléments d'une liste : [{ id, fields }] */
  async function items(name, opts = {}, retried = false) {
    const fromCache = !!saved && !retried;
    try { return await itemsOnce(name, opts); } catch (e) {
      // liste recréée ou site déplacé : on oublie les identifiants mémorisés et on recommence une fois
      if (fromCache && (e.status === 404 || e.status === 400)) { saved = null; forgetIds(); return items(name, opts, true); }
      throw e;
    }
  }
  async function itemsOnce(name, { select } = {}) {
    const [sid, lid] = await Promise.all([siteId(), listId(name)]);
    const exp = select && select.length ? `fields($select=${select.join(',')})` : 'fields';
    let url = `/sites/${sid}/lists/${lid}/items?$expand=${exp}&$top=999`;
    let out = [];
    while (url) {
      const r = await req('GET', url);
      out = out.concat((r.value || []).map((i) => ({ id: i.id, fields: i.fields || {} })));
      url = r['@odata.nextLink'];
    }
    return out;
  }

  async function getItem(name, itemId) {
    const [sid, lid] = await Promise.all([siteId(), listId(name)]);
    const r = await req('GET', `/sites/${sid}/lists/${lid}/items/${itemId}?$expand=fields`);
    return { id: r.id, fields: r.fields || {}, etag: r.eTag || r['@odata.etag'] || '' };
  }

  async function columns(name) {
    const [sid, lid] = await Promise.all([siteId(), listId(name)]);
    return (await req('GET', `/sites/${sid}/lists/${lid}/columns?$top=500`)).value || [];
  }

  function guardWrite(what) {
    if (!writesEnabled) throw new GraphError(`Écriture désactivée dans cette version (${what})`, 0, 'writesDisabled');
  }

  async function createItem(name, fields) {
    guardWrite('création');
    const [sid, lid] = await Promise.all([siteId(), listId(name)]);
    const r = await req('POST', `/sites/${sid}/lists/${lid}/items`, { fields });
    return { id: r.id, fields: r.fields || fields };
  }

  /* etag (lu par getItem) : SharePoint refuse l'écriture (412) si la ligne a changé depuis cette lecture */
  async function updateItem(name, itemId, fields, etag = '') {
    guardWrite('mise à jour');
    if (!itemId) throw new GraphError('Mise à jour sans identifiant de ligne', 0, 'noItemId');
    const [sid, lid] = await Promise.all([siteId(), listId(name)]);
    return req('PATCH', `/sites/${sid}/lists/${lid}/items/${itemId}/fields`, fields, 0, null, etag);
  }

  async function deleteItem(name, itemId, { confirmed = false } = {}) {
    guardWrite('suppression');
    if (!confirmed) throw new GraphError('Suppression refusée : accord explicite requis', 0, 'deleteNotConfirmed');
    const [sid, lid] = await Promise.all([siteId(), listId(name)]);
    return req('DELETE', `/sites/${sid}/lists/${lid}/items/${itemId}`);
  }

  /* Création d'une liste (bouton admin) : Title = premier champ, colonnes données */
  async function createList(name, columns) {
    guardWrite('création de liste');
    const sid = await siteId();
    const r = await req('POST', `/sites/${sid}/lists`, { displayName: name, columns, list: { template: 'genericList' } });
    if (r && r.id) listIds.set(name, r.id);
    return r;
  }

  /* Dépôt d'un fichier (≤ 250 Mo) dans la bibliothèque « Documents » du site ; jamais d'écrasement */
  async function uploadFile(path, data, type) {
    guardWrite('dépôt de fichier');
    const sid = await siteId();
    const enc = path.split('/').map(encodeURIComponent).join('/');
    const r = await req('PUT', `/sites/${sid}/drive/root:/${enc}:/content?@microsoft.graph.conflictBehavior=rename`, null, 0, { data, type });
    return { id: r.id, name: r.name, webUrl: r.webUrl };
  }

  return { req, siteId, uploadFile, createList, listId, listsOverview, items, getItem, columns, createItem, updateItem, deleteItem };
}
