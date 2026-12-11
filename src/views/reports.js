/* Reporting › Rapports (lot 5) : rapports du site (GS_StudioConfigs) + propositions automatiques par site et bâtiment
   (RM + RE). « Ouvrir » ou « Créer » ouvre l'éditeur (studio intégré). Rien n'est écrit ici : la création se fait
   dans l'éditeur, au clic sur Enregistrer. */
import { esc } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { proposeReports, buildingsOf } from '../core/reports.js';

let cache = null;
export async function reports(ctx) {
  const { store, st, el, go, setSp, isCurrent, graph } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try {
    if (!cache) cache = graph.items('GS_StudioConfigs', { select: ['Title'] }).then((it) => it.map((i) => i.fields.Title || '').filter((t) => t && !t.includes('§')).sort());
    const [configs] = await Promise.all([cache, store.load('meters').catch(() => []), store.load('entries').catch(() => [])]);
    setSp('ok');
    if (!isCurrent()) return;
    const bats = buildingsOf(st.site, st.meters || [], st.entries || []);
    const { list, others } = proposeReports(st.site, configs, bats);
    const ro = store.role === 'rs';
    const open = (o) => { st.repOpen = o; go('rep', 'edit'); };
    const row = (p) => `<tr><td><span class="tag ${p.type === 'RM' ? 'okk' : 'neu'}">${p.type}</span></td><td><b>${esc(p.label)}</b>${p.bat ? '<br><span class="muted" style="font-size:12px">bâtiment</span>' : ''}</td><td class="rp-n">${esc(p.name)}</td>
      <td>${p.exists ? '<span class="tag okk">Existe</span>' : '<span class="tag wip">À créer</span>'}</td>
      <td style="text-align:right">${p.exists ? `<button class="btn" data-open="${esc(p.name)}">${ic('pen')}Ouvrir</button>` : ro ? '' : `<button class="btn ghost" data-new="${esc(p.name)}" data-from="${esc(p.from || '')}" data-loc="${esc(p.type === 'RM' && p.bat ? p.bat : '')}" title="${p.from ? `Copie de « ${esc(p.from)} »` : 'Rapport vide'}">${ic('plus')}Créer</button>`}</td></tr>`;
    el.innerHTML = `<div class="card" style="padding:0;overflow:auto">
      <div style="padding:14px 16px 6px"><b style="font-size:15px">Rapports · ${esc(st.site)}</b>
      <p class="muted" style="margin:4px 0 0;font-size:12.5px">Proposés automatiquement : un rapport mensuel (RM) et un rapport énergétique (RE) pour le site et pour chaque bâtiment${bats.length ? ` (${bats.map(esc).join(', ')})` : ''}. Un rapport de bâtiment est créé en copie du rapport du site, filtré sur la localisation du bâtiment.</p></div>
      <table class="rp"><thead><tr><th>Type</th><th>Pour</th><th class="rp-n">Nom du rapport</th><th>État</th><th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
      ${others.length ? `<div class="card" style="margin-top:14px"><b>Autres rapports du site</b><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${others.map((n) => `<button class="btn ghost" data-open="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>` : ''}`;
    el.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => open({ cfg: b.dataset.open })));
    el.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => { cache = null; open({ new: b.dataset.new, from: b.dataset.from, loc: b.dataset.loc }); }));
  } catch (e) { cache = null; setSp('err'); el.innerHTML = `<div class="card empty"><b>Rapports illisibles</b>${esc(e.message)}</div>`; }
}
export const resetReports = () => { cache = null; };
