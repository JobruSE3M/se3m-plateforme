/* Planning CR : passages des contrôles réglementaires, sous le Planning SST.
   Lecture seule : aucune case cliquable, aucune écriture. Les passages sont calculés depuis les rapports. */
import { esc } from '../ui/dom.js';
import { crVisitesOfSite, crGuardAlerts } from '../cr/planning.js';
import { weeksOfYear } from '../core/lists.js';

/* Lignes : une par type de contrôle du site ayant au moins un passage calculé ; weeks = clés de semaine */
export function crRows(rapports, site) {
  const byType = new Map();
  for (const [key, list] of crVisitesOfSite(rapports, site)) {
    for (const v of list) {
      if (!byType.has(v.typeControle)) byType.set(v.typeControle, new Set());
      byType.get(v.typeControle).add(key);
    }
  }
  return [...byType].map(([typeControle, weeks]) => ({ typeControle, weeks }))
    .sort((a, b) => String(a.typeControle).localeCompare(String(b.typeControle), 'fr'));
}

/* Clés « i_semaine » des cases SST à signaler en rouge pour l'année affichée */
export function crAlertKeys(sstPlan, rapports, site, year) {
  const out = new Set();
  for (const wk of weeksOfYear(year)) {
    for (const a of crGuardAlerts(sstPlan, rapports, site, wk.start)) out.add(a.ligne + '_' + a.weekKey);
  }
  return out;
}

const V_STYLE = 'display:grid;place-items:center;margin:3px;height:26px;border-radius:5px;font-size:11px;font-weight:600;background:#6A1B9A;color:#fff';

/* rows : [{ typeControle, weeks }] ; cols : [{ key, top, bot, today }] (mêmes colonnes que le Planning SST) */
export function renderPlanningCr(rows, cols = []) {
  const head = cols.map((c) => `<th class="${c.today ? 'today' : ''}">${esc(c.top)}<br>${esc(c.bot)}</th>`).join('');
  const body = rows.length
    ? rows.map((r) => `<tr><td class="nm" title="${esc(r.typeControle)}">${esc(r.typeControle)}</td>${cols.map((c) => `<td class="${c.today ? 'today' : ''}">${r.weeks.has(c.key) ? `<span style="${V_STYLE}" title="Passage du contrôleur">V</span>` : '<span></span>'}</td>`).join('')}</tr>`).join('')
    : `<tr><td class="nm muted" colspan="${cols.length + 1}">Aucun passage de contrôle calculé pour ce site.</td></tr>`;
  return `<h3 style="margin:18px 0 8px">Planning CR</h3><div class="card pg" id="crpg" style="padding:0"><table><thead><tr><th class="nm">Type de contrôle</th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
