/* DJU (degrés-jours unifiés) calculés avec les températures quotidiennes de Météo-France, lues sur data.gouv.fr
   (gratuit, sans clé). Par jour : max(0 ; base − (Tmin + Tmax) / 2). Seuls le département et la station sont envoyés. */
const FILES = 'https://www.data.gouv.fr/api/2/datasets/6569b51ae64326786e4e8e1a/resources/';
const ROWS = 'https://tabular-api.data.gouv.fr/api/resources/';
const pad = (n) => String(n).padStart(2, '0');
const lastDay = (k) => new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();

export const depCode = (v) => { const d = String(v || '').trim().toUpperCase(); return /^(2A|2B)$/.test(d) ? '20' : /^\d$/.test(d) ? '0' + d : /^\d{2,3}$/.test(d) ? d : ''; };

/* jours = [{ AAAAMMJJ, TN, TX }] -> { 'AAAA-MM': { v, manque? } } ; un mois sans aucun jour n'apparaît pas */
export function djuMonths(days, base = 18) {
  const out = {}, seen = new Set();
  days.forEach((d) => {
    const day = String(d.AAAAMMJJ || '').slice(0, 10);
    if (d.TN == null || d.TX == null || seen.has(day)) return;
    seen.add(day);
    const m = out[day.slice(0, 7)] || (out[day.slice(0, 7)] = { v: 0, n: 0 });
    m.v += Math.max(0, base - (Number(d.TN) + Number(d.TX)) / 2); m.n++;
  });
  return Object.fromEntries(Object.entries(out).map(([k, m]) => { const manque = lastDay(k) - m.n; return [k, { v: Math.round(m.v * 10) / 10, ...(manque ? { manque } : {}) }]; }));
}

/* choix gardé dans GS_Clients.StationMeteo : « département|n° de station|base|nom » */
export const stationToText = (c) => [c.dep, c.id, c.base || 18, c.nom].join('|');
export function stationFromText(t) {
  const [dep, id, base, ...nom] = String(t || '').split('|');
  return depCode(dep) && /^\d{7,8}$/.test(id || '') ? { dep, id, base: Number(base) || 18, nom: nom.join('|') || id } : null;
}

export function djuReader(fetchImpl = (...a) => fetch(...a), now = () => new Date()) {
  async function json(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetchImpl(url, { signal: ctl.signal });
      if (!r.ok) throw new Error('Météo-France (data.gouv.fr) ne répond pas : ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const known = new Map();
  /* fichiers du département : [{ de: 2025, a: 2026, id }], le plus récent d'abord (les années changent avec le temps) */
  function files(dep) {
    const d = depCode(dep);
    if (!d) return Promise.reject(new Error('Département inconnu : ' + dep));
    if (!known.has(d)) {
      const p = json(`${FILES}?q=QUOT_departement_${d}&page_size=50`).then((j) => {
        const re = new RegExp(`^QUOT_departement_${d}_periode_(\\d{4})-(\\d{4})_RR-T-Vent$`);
        const l = (j.data || []).map((r) => [re.exec(r.title || ''), r.id]).filter(([m]) => m).map(([m, id]) => ({ de: +m[1], a: +m[2], id })).sort((x, y) => y.a - x.a);
        if (!l.length) throw new Error('Aucune donnée Météo-France pour le département ' + d);
        return l;
      });
      p.catch(() => known.delete(d));
      known.set(d, p);
    }
    return known.get(d);
  }
  async function rows(id, query) {
    const out = [];
    for (let page = 1; page <= 60; page++) {
      const j = await json(`${ROWS}${id}/data/?${query}&page_size=200&page=${page}`);
      out.push(...(j.data || []));
      if (!j.links || !j.links.next) break;
    }
    return out;
  }
  /* stations dont les températures sont présentes à chaque date contrôlée des 12 derniers mois */
  async function stations(dep) {
    const [f] = await files(dep), t = now(), days = [1, 4, 7, 10, 12].map((n) => { const d = new Date(t.getFullYear(), t.getMonth() - n, 15); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-15`; }).filter((d) => +d.slice(0, 4) >= f.de);
    if (!days.length) return [];
    const lists = await Promise.all(days.map((d) => rows(f.id, `AAAAMMJJ__exact=${d}&columns=NUM_POSTE,NOM_USUEL,ALTI,TN,TX`)));
    const hit = new Map();
    lists.forEach((l) => l.forEach((r) => { if (r.TN == null || r.TX == null) return; const id = pad(r.NUM_POSTE).padStart(8, '0'), h = hit.get(id) || { id, nom: r.NOM_USUEL, alti: r.ALTI, n: 0 }; h.n++; hit.set(id, h); }));
    return [...hit.values()].filter((h) => h.n === days.length).map(({ id, nom, alti }) => ({ id, nom, alti })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }
  /* DJU des mois de « de » à « a » (AAAA-MM compris) */
  async function mois({ dep, id, base }, de, a) {
    const l = (await files(dep)).filter((f) => f.a >= +de.slice(0, 4) && f.de <= +a.slice(0, 4));
    const first = de + '-01', last = `${a}-${pad(lastDay(a))}`;
    const parts = await Promise.all(l.map((f) => rows(f.id, `NUM_POSTE__exact=${Number(id)}&AAAAMMJJ__greater=${first}&AAAAMMJJ__less=${last}&columns=AAAAMMJJ,TN,TX`)));
    return djuMonths(parts.flat().filter((d) => { const x = String(d.AAAAMMJJ).slice(0, 10); return x >= first && x <= last; }), base);
  }
  return { stations, mois };
}

/* Exposé à l'éditeur (window.SE3M_HOST.dju) */
let reader = null;
export function djuHost(store, st) {
  reader = reader || djuReader();
  return { ...reader, site: (name) => { const s = (st.stations || {})[name]; return s ? s.choix : null; }, garder: (name, choix) => store.saveStation(name, choix) };
}
