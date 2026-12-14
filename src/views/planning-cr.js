/* Planning CR : passages des contrôles réglementaires, sous le Planning SST.
   Lecture seule : aucune case cliquable, aucune écriture. Les passages sont calculés depuis les rapports. */
import { esc } from '../ui/dom.js';
import { crVisitesOfSite, crGuardAlerts } from '../cr/planning.js';
import { weeksOfYear, crManualOf, CR_TYPES } from '../core/lists.js';

/* Saisie des visites à la main : réservée aux rôles qui écrivent le planning SST (admin, technicien) ; le RS est en lecture seule. */
export function crManualEditable(role, ro) {
  return !ro && (role === 'admin' || role === 'user');
}

/* Lignes : une par type de contrôle du site ayant au moins un passage calculé ; weeks = clés de semaine */
export function crRows(rapports, site, plan) {
  const byType = new Map();
  for (const [key, list] of crVisitesOfSite(rapports, site, plan)) {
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

/* Saisie manuelle : liste des visites saisies (bouton « Retirer ») et formulaire d'ajout ; vide en lecture seule */
function manualHtml(plan, types) {
  const list = crManualOf(plan).sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type, 'fr'));
  const opts = [...new Set([...CR_TYPES, ...types])].map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  return `<div class="filters" style="margin:10px 0 0;flex-wrap:wrap;gap:8px"><select id="crmT" aria-label="Type de contrôle" style="max-width:100%">${opts}</select><input type="date" id="crmD" aria-label="Date de la visite" style="max-width:100%"><button class="btn" id="crmB">Ajouter une visite</button></div>${list.length ? `<ul id="crml" style="list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px">${list.map((m) => `<li style="display:flex;align-items:center;gap:6px;max-width:100%">${esc(m.type)} · ${esc(m.date.split('-').reverse().join('/'))}<button class="btn ghost" data-crm-rm data-t="${esc(m.type)}" data-d="${esc(m.date)}" aria-label="Retirer la visite ${esc(m.type)} du ${esc(m.date)}">Retirer</button></li>`).join('')}</ul>` : ''}`;
}

/* rows : [{ typeControle, weeks }] ; cols : [{ key, top, bot, today }] (mêmes colonnes que le Planning SST)
   opts.edit : afficher la saisie manuelle ; opts.plan : plan SST (visites manuelles) */
export function renderPlanningCr(rows, cols = [], opts = {}) {
  const head = cols.map((c) => `<th class="${c.today ? 'today' : ''}">${esc(c.top)}<br>${esc(c.bot)}</th>`).join('');
  const body = rows.length
    ? rows.map((r) => `<tr><td class="nm" title="${esc(r.typeControle)}">${esc(r.typeControle)}</td>${cols.map((c) => `<td class="${c.today ? 'today' : ''}">${r.weeks.has(c.key) ? `<span style="${V_STYLE}" title="Passage du contrôleur">V</span>` : '<span></span>'}</td>`).join('')}</tr>`).join('')
    : `<tr><td class="nm muted" colspan="${cols.length + 1}">Aucun passage de contrôle calculé pour ce site.</td></tr>`;
  return `<h3 style="margin:18px 0 8px">Planning CR</h3><div class="card pg" id="crpg" style="padding:0"><table><thead><tr><th class="nm">Type de contrôle</th>${head}</tr></thead><tbody>${body}</tbody></table></div>${opts.edit ? manualHtml(opts.plan, rows.map((r) => r.typeControle)) : ''}`;
}
