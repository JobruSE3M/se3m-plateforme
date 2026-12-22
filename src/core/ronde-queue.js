/* Relevés de la ronde gardés sur l'appareil (localStorage, par compte) : index tapés, puis validés, puis envoyés.
   Rien n'est retiré avant la réponse de SharePoint. Après une coupure, les listes sont relues avant d'écrire :
   même valeur = rien à écrire, valeur changée par quelqu'un d'autre = conflit à trancher, jamais d'écrasement.
   Ligne : { id, site, period, v (texte), base (index SharePoint vu à la saisie), valide, attente, conflit, err }
   Ligne « gen » : général calculé à enregistrer après ses sous-compteurs. */
import { ancestorsOf, energyIndex, indexOf, isCalculated, prevPeriod, sumLinked } from './meters.js';

export const ATTENTE_MAX = 8000; // au-delà, la ronde continue sans attendre la réponse
export const nombre = (v) => Number(String(v).replace(',', '.'));
const cle = (id, period) => id + '|' + period;

/* Coupure ou réponse incertaine : à renvoyer plus tard (un refus de SharePoint, lui, s'affiche) */
export function sansReseau(e) {
  return [429, 502, 503, 504].includes(e && e.status) || (typeof navigator !== 'undefined' && navigator.onLine === false)
    || /failed to fetch|load failed|network|post_request_failed|get_request_failed|timed?.?out|délai/i.test(`${(e && e.errorCode) || ''} ${(e && e.message) || ''}`);
}

export function createQueue(store) {
  const { st } = store, KEY = `se3m-ronde:${st.email}`;
  const suivi = new Set();
  let mem = null, chain = Promise.resolve(), panne = false;

  function lire() {
    if (mem) return mem;
    try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  }
  /* relit puis écrit une seule ligne : un autre onglet a pu en ajouter. Stockage plein ou bloqué : gardé en mémoire. */
  function poser(k, val) {
    const o = lire();
    if (val) o[k] = val; else delete o[k];
    try { localStorage.setItem(KEY, JSON.stringify(o)); mem = null; } catch (e) { mem = o; }
  }
  const lire1 = (id, period) => lire()[cle(id, period)] || null;
  const modif = (it, patch) => { const k = cle(it.id, it.period), cur = lire()[k]; if (cur && cur.v === it.v) poser(k, { ...cur, ...patch }); };
  const attente = () => Object.values(lire()).filter((i) => i.valide && !i.gen);
  const previens = (r) => suivi.forEach((f) => f(r));

  function saisir({ id, site, period }, v, saved) {
    const cur = lire1(id, period);
    if (v === '' || (saved != null && nombre(v) === saved && !(cur && cur.attente))) { poser(cle(id, period), null); return; }
    if (cur && cur.v === v) return;
    poser(cle(id, period), { id, site, period, v, base: cur ? cur.base : saved, ...(cur && cur.attente ? { attente: true } : {}) });
  }
  const oublier = (id, period) => { poser(cle(id, period), null); previens(null); };
  function valider(id, period) { const it = lire1(id, period); if (it) modif(it, { valide: true, err: undefined }); }
  /* conflit : l'index de SharePoint affiché devient la valeur connue, le mien peut le remplacer */
  function garderLeMien(id, period) { const it = lire1(id, period); if (it) modif(it, { base: it.conflit, conflit: undefined, attente: true }); return envoyer(); }

  async function generaux(r) {
    const list = Object.entries(lire()).filter(([, i]) => i.gen);
    if (!list.length) return;
    try {
      await store.load('generalConsumptions');
      const X = energyIndex({ meters: st.meters, readings: st.readings });
      for (const [k, i] of list) {
        const m = X.byId.get(i.id), v = m ? sumLinked(X, m, prevPeriod(i.period)) : null; // rangée au mois du relevé, comme GSite
        if (v != null) await store.upsertGeneralConsumption(m, i.period, v);
        poser(k, null);
      }
    } catch (e) { if (sansReseau(e)) r.reseau = true; else r.erreurs.push(e.message); }
  }

  async function run() {
    const r = { ok: 0, conflits: 0, reseau: false, erreurs: [] };
    const todo = attente().filter((i) => i.conflit === undefined);
    const gens = Object.values(lire()).some((i) => i.gen);
    if (!todo.length && !gens) return r;
    const coupe = () => { attente().forEach((i) => modif(i, { attente: true })); r.reseau = true; };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { coupe(); return r; }
    try {
      // déjà passé par une coupure : SharePoint a pu recevoir le relevé, ou un collègue en saisir un autre
      const force = gens || todo.some((i) => i.attente);
      await Promise.all([store.load('meters'), store.load('readings', { force }), force ? store.load('generalConsumptions', { force }).catch((e) => { if (sansReseau(e)) throw e; }) : null]);
    } catch (e) { if (sansReseau(e)) coupe(); else r.erreurs.push(e.message); return r; }
    for (const it of todo) {
      const X = energyIndex({ meters: st.meters, readings: st.readings });
      const m = X.byId.get(it.id), n = nombre(it.v), s = indexOf(X, it.id, it.period);
      if (!m) { modif(it, { err: 'compteur introuvable' }); r.erreurs.push('compteur introuvable'); continue; }
      if (s != null && s !== n && s !== it.base) { modif(it, { conflit: s, attente: true }); r.conflits++; continue; }
      const up = ancestorsOf(st.meters, m.id), gen = st.meters.filter((g) => up.has(g.id) && isCalculated(g)); // généraux au-dessus, à tous les niveaux
      try {
        await store.upsertReading(m, it.period, n);
        gen.forEach((g) => poser('G|' + cle(g.id, it.period), { gen: true, id: g.id, period: it.period }));
        const cur = lire1(it.id, it.period);
        if (cur && cur.v === it.v) poser(cle(it.id, it.period), null);
        else if (cur) poser(cle(it.id, it.period), { ...cur, base: n }); // corrigé pendant l'envoi
        r.ok++;
      } catch (e) {
        if (sansReseau(e)) { coupe(); return r; }
        modif(it, { err: e.message }); r.erreurs.push(e.message);
      }
    }
    await generaux(r);
    return r;
  }

  /* Un seul envoi à la fois, dans cet onglet et entre les onglets ouverts */
  function envoyer() {
    const p = chain.then(() => (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(KEY, run) : run()))
      .then((r) => { panne = r.reseau; previens(r); return r; });
    chain = p.catch(() => {});
    return p;
  }
  /* Pour la ronde : attend la réponse, sauf si le réseau est déjà en panne ou trop lent */
  async function envoyerSansBloquer() {
    const p = envoyer();
    let t;
    const r = panne ? null : await Promise.race([p, new Promise((ok) => { t = setTimeout(() => ok(null), ATTENTE_MAX); })]);
    clearTimeout(t);
    p.catch(() => {});
    if (r) return r;
    panne = true;
    attente().forEach((i) => modif(i, { attente: true }));
    return { ok: 0, conflits: 0, reseau: true, erreurs: [] };
  }

  return {
    lire: lire1, saisir, valider, oublier, garderLeMien, attente, envoyer, envoyerSansBloquer,
    aEnvoyer: () => Object.values(lire()).some((i) => i.gen || (i.valide && i.conflit === undefined)),
    get durable() { return !mem; },
    ecouter(f) { suivi.add(f); return () => suivi.delete(f); },
  };
}

const files = new WeakMap();
export const rondeQueue = (store) => { if (!files.has(store)) files.set(store, createQueue(store)); return files.get(store); };

/* Envoi automatique : à l'ouverture de l'app, au retour du réseau, au retour sur l'app, et chaque minute s'il en reste */
export function brancher(q, toast) {
  let enCours = false;
  const essai = async () => {
    if (enCours || !q.aEnvoyer()) return;
    enCours = true;
    try {
      const r = await q.envoyer();
      if (r.ok) toast(`${r.ok} relevé${r.ok > 1 ? 's' : ''} en attente envoyé${r.ok > 1 ? 's' : ''}`);
      else if (r.conflits) toast('Relevé en attente à vérifier : ouvre la Ronde compteurs');
    } catch (e) { /* nouvel essai plus tard */ } finally { enCours = false; }
  };
  const visible = () => { if (!document.hidden) essai(); };
  addEventListener('online', essai);
  document.addEventListener('visibilitychange', visible);
  const t = setInterval(visible, 60000);
  essai();
  return () => { removeEventListener('online', essai); document.removeEventListener('visibilitychange', visible); clearInterval(t); };
}
