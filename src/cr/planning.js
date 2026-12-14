import { prochaineVisite } from './model.js';
import { sstWeekKey } from '../core/lists.js';

/* « YYYY-MM-DD » -> Date locale (évite le décalage UTC) ; null si illisible */
function parseDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

/* Passages CR d'un site, regroupés par semaine (clé sstWeekKey).
   Un seul passage par type de contrôle et par semaine (date la plus proche du début de semaine).
   Lecture seule : rien n'est écrit. */
export function crVisitesOfSite(rapports, site) {
  const out = new Map();
  for (const r of Array.isArray(rapports) ? rapports : []) {
    if (!r || r.client !== site) continue;
    const iso = prochaineVisite(r);
    const d = parseDay(iso);
    if (!d) continue;
    const key = sstWeekKey(d);
    const list = out.get(key) || [];
    const i = list.findIndex((x) => x.typeControle === r.typeControle);
    if (i === -1) list.push({ typeControle: r.typeControle, dateVisite: iso, key });
    else if (iso < list[i].dateVisite) list[i] = { typeControle: r.typeControle, dateVisite: iso, key };
    out.set(key, list);
  }
  for (const list of out.values()) list.sort((a, b) => String(a.typeControle).localeCompare(String(b.typeControle), 'fr'));
  return out;
}

/* Passages CR d'un site pour la semaine contenant `date`. */
export function crVisitesOfWeek(rapports, site, date) {
  return crVisitesOfSite(rapports, site).get(sstWeekKey(date)) || [];
}
