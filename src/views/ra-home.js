/* Accueil du responsable d'affaires (RA) : vue multi-sites, un bloc par site avec les points à suivre.
   Lecture seule : un clic ouvre le site concerné. Listes absentes ou illisibles = chiffre masqué. */
import { esc, nf, ls, longDate } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { can } from '../core/roles.js';
import { sstOverdue, lowStock, devisState, taskLate, isoLocal } from '../core/lists.js';

/* États NouvelAtrium relevés le 11/12 : Archivé, Terminé (clos) ; Acceptation, Différé, En cours (ouverts) */
const CLOSED = /archiv|clos|cl[oô]tur|termin|annul|r[ée]alis|r[ée]solu|ferm|sold/i;
const codeOf = (s) => (/(\d{3,6})\s*$/.exec(String(s || '').trim()) || [])[1] || '';
/* DI ↔ site : code en fin d'« Ensemble immobilier » = code en fin du nom du site, sinon nom exact */
export const diOfSite = (site) => { const c = codeOf(site); return (v) => { const s = String(v || '').trim(); return c ? codeOf(s) === c : s.toLowerCase() === site.toLowerCase(); }; };
const eur = (n) => nf(Math.round(n)) + ' €';

/* Chiffres d'un site (fonction pure, testée) */
export function siteSummary(site, d, today = new Date()) {
  const isDi = diOfSite(site);
  const di = (d.di || []).filter((f) => isDi(f.EnsembleImmobilier) && !CLOSED.test(String(f.Etat || '')));
  const urg = di.filter((f) => /urg|p1|haute|critique/i.test(String(f.Priorite || '')));
  const dv = (d.devis || []).filter((x) => x.site === site && devisState(x.statut) === 'att');
  const late = sstOverdue((d.sst || {})[site], today);
  const low = (d.stock || []).filter((s) => s.site === site && lowStock(s));
  const ym = isoLocal(today).slice(0, 7);
  const fm = (d.entries || []).filter((e) => e.client === site && e.type === 'Fait marquant' && (e.dateDebut || '').startsWith(ym));
  const last = (d.entries || []).filter((e) => e.client === site).map((e) => e.dateDebut).sort().pop() || '';
  const tk = (d.tasks || []).filter((t) => t.site === site);
  const tSee = tk.filter((t) => t.ra === 'À voir').length, tLate = tk.filter((t) => taskLate(t, today)).length;
  const alerts = (urg.length ? 1 : 0) + (late.length ? 1 : 0) + (low.length ? 1 : 0) + (tSee || tLate ? 1 : 0);
  return { site, tSee, tLate, di: di.length, urg: urg.length, devis: dv.length, devisHt: dv.reduce((a, x) => a + (x.ht || 0), 0), late: late.length, low: low.length, fm: fm.length, last, alerts };
}

export async function raHome({ store, st, el, setSp, isCurrent, go }) {
  const R = store.rights;
  const name = st.email.split('@')[0].split(/[._-]/)[0];
  const today = new Date();
  const head = `<div class="hello"><div><h1>Bonjour ${esc(name ? name[0].toUpperCase() + name.slice(1) : '')}</h1><p>${longDate(today)} · Responsable d'affaires · ${st.sites.length} site${st.sites.length > 1 ? 's' : ''}</p></div></div>`;
  if (!st.sites.length) { el.innerHTML = head + '<div class="card empty"><b>Aucun site attribué</b>Demande à un administrateur de t\'ajouter tes sites dans Administration.</div>'; return; }
  el.innerHTML = head + `<div class="stats">${'<div class="stat"><div class="sk"></div></div>'.repeat(4)}</div><div class="ra-grid">${'<div class="card"><div class="sk"></div><div class="sk"></div></div>'.repeat(Math.min(st.sites.length, 4))}</div>`;
  setSp('load');
  const opt = (k) => store.load(k).catch(() => null);
  const [entries, planningSst, devis, di, stock, tasks] = await Promise.all([opt('entries'), opt('planningSst'), opt('devis'), opt('gmaoCorr'), can(store.role, 'site:stock', R) ? opt('stock') : null, can(store.role, 'site:tasks', R) ? opt('tasks') : null]);
  setSp('ok');
  if (!isCurrent()) return;
  const d = { entries: entries || [], sst: planningSst || {}, devis: devis || [], di: di || [], stock: stock || [], tasks: tasks || [] };
  const rows = st.sites.map((s) => siteSummary(s, d, today)).sort((a, b) => b.alerts - a.alerts || a.site.localeCompare(b.site, 'fr'));
  const T = (k) => rows.reduce((a, r) => a + r[k], 0);
  const has = { di: !!di, devis: !!devis, stock: !!stock, tasks: !!tasks };
  // une liste autorisée mais non lue : ni « RAS » ni « aucune saisie »
  const lu = entries && planningSst && devis && di && (stock || !can(store.role, 'site:stock', R)) && (tasks || !can(store.role, 'site:tasks', R));
  const cell = (v, label, bad, show = true) => (show ? `<div class="ra-k${bad && v ? ' bad' : ''}"><b>${v}</b><small>${label}</small></div>` : '');

  el.innerHTML = head + `
  <div class="stats">
   <div class="stat"><small>DI ouvertes</small><b>${has.di ? T('di') : '—'}</b>${T('urg') ? `<em class="dn">${T('urg')} priorité haute</em>` : ''}</div>
   <div class="stat"><small>Devis en attente client</small><b>${has.devis ? T('devis') : '—'}</b>${T('devisHt') ? `<em>${eur(T('devisHt'))} HT</em>` : ''}</div>
   <div class="stat"><small>Passages SST en retard</small><b>${planningSst ? T('late') : '—'}</b></div>
   <div class="stat"><small>Articles sous le seuil</small><b>${has.stock ? T('low') : '—'}</b></div>
   ${has.tasks ? `<div class="stat" data-go="site:tasks"><small>Suivis à voir</small><b>${T('tSee')}</b>${T('tLate') ? `<em class="dn">${T('tLate')} en retard</em>` : ''}</div>` : ''}
  </div>
  <div class="ra-grid">${rows.map((r) => `<div class="card ra-site${r.alerts ? ' warn' : ''}">
    <h3 style="margin:0">${esc(r.site)}<span class="sp"></span>${r.alerts ? `<span class="tag urg">${r.alerts} point${r.alerts > 1 ? 's' : ''} à suivre</span>` : lu ? '<span class="tag okk">RAS</span>' : '<span class="tag neu">Données incomplètes</span>'}</h3>
    <div class="ra-ks">
     ${cell(r.di, 'DI ouvertes', r.urg, has.di)}${cell(r.devis, 'devis en attente', false, has.devis)}${cell(r.late, 'SST en retard', true, !!planningSst)}${cell(r.low, 'sous le seuil', true, has.stock)}${cell(r.tSee + (r.tLate ? ` <small class="urg">+${r.tLate} ret.</small>` : ''), 'suivis à voir', r.tSee || r.tLate, has.tasks)}
    </div>
    <p class="muted" style="margin:8px 0 0;font-size:12.5px">${entries ? `${r.fm} fait${r.fm > 1 ? 's' : ''} marquant${r.fm > 1 ? 's' : ''} ce mois` : 'Événements : non lu'}${r.devisHt ? ` · ${eur(r.devisHt)} HT de devis en attente` : ''}${r.last ? ` · dernière saisie le ${r.last.slice(8, 10)}/${r.last.slice(5, 7)}` : entries ? ' · aucune saisie' : ''}</p>
    <div class="ra-act">
     <button class="btn pri" data-open="${esc(r.site)}" data-to="home:dash">${ic('building')}Ouvrir le site</button>
     ${can(store.role, 'data:hist', R) ? `<button class="btn" data-open="${esc(r.site)}" data-to="data:hist">${ic('list')}Historique</button>` : ''}
     ${can(store.role, 'rep:list', R) ? `<button class="btn" data-open="${esc(r.site)}" data-to="rep:list">${ic('chart')}Rapports</button>` : ''}
    </div></div>`).join('')}</div>`;

  el.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => {
    st.site = b.dataset.open; ls.set('site', st.site);
    const sel = document.getElementById('site'); if (sel) sel.value = st.site;
    st.raSite = true; // l'Accueil montre ce site au lieu de la vue multi-sites
    const [a, v] = b.dataset.to.split(':'); go(a, v);
  }));
}
