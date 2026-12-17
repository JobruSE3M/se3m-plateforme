/* Accueil : salutation, 4 chiffres, « À traiter », Aujourd'hui sur site, Sous-traitants de la semaine. */
import { esc, frDate, longDate } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { can, isRs } from '../core/roles.js';
import { raHome } from './ra-home.js';
import { teamOn, sstOnWeek, sstOverdue, lowStock, taskOpen, taskLate, PLAN_CODES, PRESENT_CODES, SST_CODES } from '../core/lists.js';

const code = (c, map) => { const x = map[c]; return x ? `<span class="code" style="background:${x[1]};color:${x[2]}" title="${esc(x[0])}">${esc(c)}</span>` : `<span class="code">${esc(c)}</span>`; };
const sk = (n) => Array.from({ length: n }, () => '<div class="sk"></div>').join('');

export async function home(ctx) {
  const { store, st, el, setSp, isCurrent } = ctx;
  const role = store.role;
  // RA : vue multi-sites, sauf s'il vient d'ouvrir un site depuis cette vue (bouton « Tous mes sites » pour revenir)
  if (role === 'ra' && !st.raSite) return raHome(ctx);
  if (role === 'ra') el.addEventListener('click', (e) => { if (e.target.closest('#raBack')) { st.raSite = false; ctx.go('home', 'dash'); } });
  const today = new Date();
  const name = st.email.split('@')[0].split(/[._-]/)[0];
  const hello = `<div class="hello"><div><h1>Bonjour ${esc(name ? name[0].toUpperCase() + name.slice(1) : '')}</h1><p>${longDate(today)} · ${esc(st.site || 'aucun site')}</p></div><span class="sp"></span>
   <div class="quick">${[
    role === 'ra' && `<button class="btn" id="raBack">${ic('back')}Tous mes sites</button>`,
    can(role, 'site:new', store.rights) && `<button class="btn pri" data-go="site:new">${ic('plus')}Nouvel événement</button>`,
    can(role, 'site:ronde', store.rights) && `<button class="btn" data-go="site:ronde">${ic('zap')}Ronde compteurs</button>`,
    can(role, 'rep:edit', store.rights) && `<button class="btn" data-go="rep:edit">${ic('pen')}${(role === 'rs' || role === 'ra') ? 'Consulter le rapport' : 'Rapport en cours'}</button>`,
    can(role, 'data:hist', store.rights) && `<button class="btn" data-go="data:hist">${ic('list')}Historique</button>`,
  ].filter(Boolean).join('')}</div></div>`;

  if (!st.site) {
    el.innerHTML = hello + `<div class="card empty"><b>Aucun site attribué</b>Demande à un administrateur de t'ajouter un site dans Administration.</div>`;
    return;
  }
  el.innerHTML = hello + `<div class="stats">${'<div class="stat"><div class="sk"></div></div>'.repeat(4)}</div><div class="home"><div class="card">${sk(5)}</div><div class="card">${sk(4)}</div></div>`;

  setSp('load');
  // les 5 listes en parallèle ; stock et tâches facultatives (absentes tant qu'un admin ne les a pas créées)
  const [entries, planning, planningSst, stock, tasks] = await Promise.all([
    store.load('entries'), store.load('planning'), store.load('planningSst'),
    can(role, 'site:stock', store.rights) ? store.load('stock').catch(() => []) : [],
    can(role, 'site:tasks', store.rights) ? store.load('tasks').catch(() => []) : [],
  ]);
  const myTasks = tasks.filter((t) => t.to === st.email && taskOpen(t) && t.rs !== 'Fait');
  setSp('ok');
  if (!isCurrent()) return;

  const site = st.site;
  const low = stock.filter((s) => s.site === site && lowStock(s));
  const y = String(today.getFullYear());
  const ym = y + '-' + String(today.getMonth() + 1).padStart(2, '0');
  const mine = entries.filter((e) => e.client === site);
  const fm = mine.filter((e) => e.type === 'Fait marquant' && e.dateDebut.startsWith(y)).length;
  const month = mine.filter((e) => e.dateDebut.startsWith(ym)).length;
  const team = teamOn(planning[site], today);
  const pres = team.filter((x) => PRESENT_CODES.includes(x.code)).length;
  const nEmp = (planning[site] && planning[site].employees || []).length;
  const sst = sstOnWeek(planningSst[site], today);

  // À traiter : passages SST prévus à confirmer, puis actions à prévoir des faits marquants (90 derniers jours)
  const lim = new Date(today); lim.setDate(lim.getDate() - 90);
  const limIso = lim.toISOString().slice(0, 10);
  const late = sstOverdue(planningSst[site], today);
  // RS : pas de faits marquants saisis (ce sont des événements déjà faits), seulement ce qui reste à faire
  const faits = isRs(role) ? [] : mine.filter((e) => e.type === 'Fait marquant' && e.actions.trim() && e.dateDebut >= limIso).slice(0, 5);
  // RS : ce qui a été clôturé ces 14 derniers jours sur le site
  const d14 = new Date(today); d14.setDate(d14.getDate() - 14);
  const d14Iso = d14.toISOString().slice(0, 10);
  const recent = isRs(role) ? tasks.filter((t) => t.site === site && (t.rs === 'Fait' || t.ra === 'Validée') && String(t.at || '').slice(0, 10) >= d14Iso).slice(0, 5) : [];
  const T = [
    ...myTasks.map((t) => ({ u: taskLate(t, today) ? 1 : 0, i: 'check', t: t.title, m: `Suivi · ${t.site}${t.due ? ' · pour le ' + frDate(t.due) : ''} · ${t.rs}`, tag: taskLate(t, today) ? '<span class="tag urg">En retard</span>' : t.prio !== 'Normale' ? `<span class="tag ${t.prio === 'Haute' ? 'urg' : 'neu'}">${t.prio}</span>` : '<span class="tag">Tâche</span>', b: ['Ouvrir', 'site:tasks'] })),
    ...(low.length ? [{ u: 1, i: 'wrench', t: `${low.length} article${low.length > 1 ? 's' : ''} sous le seuil de stock`, m: low.slice(0, 3).map((s) => `${s.article} (${s.qty})`).join(' · ') + (low.length > 3 ? '…' : ''), tag: '<span class="tag urg">Stock</span>', b: ['Stock', 'site:stock'] }] : []),
    ...late.map((x) => ({ u: 1, i: 'wrench', t: `Passage de ${x.name.split(' - ')[0]} non confirmé`, m: `${x.code === 'R' ? 'Replanifié' : 'Prévu'} semaine ${x.week} (du ${String(x.start.getDate()).padStart(2, '0')}/${String(x.start.getMonth() + 1).padStart(2, '0')}) · passer en F ou replanifier`, tag: '<span class="tag urg">En retard</span>', b: ['Planning SST', 'site:sst'] })),
    ...sst.filter((x) => x.code === 'P').map((x) => ({ i: 'wrench', t: 'Confirmer le passage de ' + x.name.split(' - ')[0], m: 'Sous-traitant · prévu cette semaine', tag: '<span class="tag">Prévu</span>', b: ['Planning SST', 'site:sst'] })),
    ...faits.map((e) =>({ i: 'alert', t: e.actions.length > 80 ? e.actions.slice(0, 80) + '…' : e.actions, m: `Action à prévoir · ${e.localisation || 'site'} · ${frDate(e.dateDebut)}`, tag: '<span class="tag t-fm">Fait marquant</span>', b: ['Voir', 'data:hist'] })),
  ].filter((x) => can(role, x.b[1], store.rights));

  el.innerHTML = hello + `
 <div class="stats">
  <div class="stat" data-go="data:hist"><small>Faits marquants · ${y}</small><b>${fm}</b></div>
  <div class="stat" data-go="site:plan"><small>Présents aujourd'hui</small><b>${pres}</b><em>/ ${nEmp}</em></div>
  <div class="stat" data-go="site:sst"><small>Passages SST · cette semaine</small><b>${sst.length}</b>${late.length ? `<em class="dn">${late.length} en retard</em>` : ''}</div>
  <div class="stat" data-go="data:hist"><small>Événements · ce mois</small><b>${month}</b></div>
 </div>
 <div class="home">
  <div class="card todo" style="padding:0"><h3>À traiter<span class="sp"></span><small class="muted" style="font-weight:400">${T.length} élément${T.length > 1 ? 's' : ''}</small></h3>
   ${T.length ? T.map((x) => `<div class="row"><span class="ic${x.u ? ' u' : ''}">${ic(x.i)}</span><div class="tx"><b>${esc(x.t)}</b><small>${esc(x.m)}</small></div>${x.tag}<button class="btn" data-go="${x.b[1]}">${x.b[0]}</button></div>`).join('')
    : '<div class="empty"><b>Rien à traiter</b>Les actions à prévoir des faits marquants et les passages de sous-traitants à confirmer apparaîtront ici.</div>'}
  </div>
  <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
   <div class="card"><h3>Aujourd'hui sur site<span class="sp"></span>${can(role, 'site:plan', store.rights) ? '<a data-go="site:plan">Planning</a>' : ''}</h3><div class="list">${team.map((x) => `<div class="it"><span>${esc(x.name)}</span>${code(x.code, PLAN_CODES)}</div>`).join('') || '<p class="muted">Personne de planifié aujourd\'hui.</p>'}</div></div>
   <div class="card"><h3>Sous-traitants cette semaine<span class="sp"></span>${can(role, 'site:sst', store.rights) ? '<a data-go="site:sst">Planning SST</a>' : ''}</h3><div class="list">${sst.map((x) => `<div class="it"><span>${esc(x.name)}</span>${code(x.code, SST_CODES)}</div>`).join('') || '<p class="muted">Aucun passage prévu cette semaine.</p>'}</div></div>
   ${isRs(role) ? `<div class="card"><h3>Événements récents<span class="sp"></span><small class="muted" style="font-weight:400">14 derniers jours</small></h3><div class="list">${recent.map((t) => `<div class="it"><span>${esc(t.title)}</span><small class="muted">${esc(t.rs === 'Fait' ? 'Fait' : 'Validé par le RA')}</small></div>`).join('') || '<p class="muted">Rien de clôturé ces 14 derniers jours.</p>'}</div></div>` : ''}
  </div>
 </div>`;
}
