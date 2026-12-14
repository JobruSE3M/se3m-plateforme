/* Gestion de site › Tâches : to-do list du RA vers ses responsables de site (GS_Taches).
   RA / admin : crée, assigne, suit (statut RA : À voir, Vu, Validée, À reprendre).
   RS : voit seulement ses tâches et seulement son statut (À faire, En cours, Fait) + commentaires. */
import { esc, frDate } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { canAssignTasks, readOnly } from '../core/roles.js';
import { TASK_RS, TASK_RA, TASK_PRIO, taskOpen, taskLate } from '../core/lists.js';

let fSite = 'all', fState = null, q = '';
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const RS_TAG = { 'À faire': 'neu', 'En cours': 'inf', Fait: 'okk' };
const RA_TAG = { 'À voir': 'urg', Vu: 'neu', Validée: 'okk', 'À reprendre': 'wip' };
const PRIO_TAG = { Basse: 'neu', Normale: '', Haute: 'urg' };
const tag = (txt, cls) => `<span class="tag ${cls || ''}">${esc(txt)}</span>`;
const who = (email) => String(email || '').split('@')[0];

export async function tasks(ctx) {
  const { store, st, el, setSp, isCurrent, openDrawer, toast, route } = ctx;
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try { await store.load('tasks'); setSp('ok'); }
  catch (e) {
    setSp('err'); if (!isCurrent()) return;
    const missing = /introuvable/i.test(e.message);
    el.innerHTML = `<div class="card empty">${ic('check', 26)}<b>${missing ? 'Rubrique Suivi pas encore activée' : 'Suivi illisible'}</b>${missing ? 'La liste GS_Taches doit être créée dans SharePoint (colonnes indiquées dans Administration).' : esc(e.message)}</div>`;
    return;
  }
  if (!isCurrent()) return;
  const boss = canAssignTasks(store.role);
  const ro = readOnly(store.role, route, store.rights);
  const today = new Date();
  if (fState === null) fState = boss ? 'voir' : 'open';
  const rsOf = (site) => st.users.filter((u) => u.role === 'rs' && (st.access[u.email] || []).includes(site)).map((u) => u.email).sort();

  /* périmètre : RA/admin = tâches de ses sites ; RS = ses tâches */
  const scope = () => (st.tasks || []).filter((t) => st.sites.includes(t.site) && (boss || t.to === st.email));
  const STATES = boss
    ? [['voir', 'À voir', (t) => t.ra === 'À voir'], ['open', 'Ouverts', taskOpen], ['late', 'En retard', (t) => taskLate(t, today)], ['done', 'Terminés', (t) => !taskOpen(t)], ['all', 'Tous', () => true]]
    : [['open', 'À traiter', (t) => taskOpen(t) && t.rs !== 'Fait'], ['late', 'En retard', (t) => taskLate(t, today)], ['done', 'Terminés', (t) => t.rs === 'Fait' || !taskOpen(t)], ['all', 'Tous', () => true]];

  function draw() {
    const all = scope();
    const sites = [...new Set(all.map((t) => t.site))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (fSite !== 'all' && !st.sites.includes(fSite)) fSite = 'all';
    const bySite = all.filter((t) => fSite === 'all' || t.site === fSite);
    const S = STATES.find((x) => x[0] === fState) || STATES[0];
    const ql = norm(q);
    const list = bySite.filter((t) => S[2](t) && (!ql || norm([t.title, t.detail, t.to, t.site].join(' ')).includes(ql)));
    const late = (t) => (taskLate(t, today) ? ' <span class="tag urg">En retard</span>' : '');
    const due = (t) => (t.due ? `<span class="${taskLate(t, today) ? 'urg' : ''}">${frDate(t.due)}</span>` : '<span class="muted">—</span>');
    const tabsX = el.querySelector('#tTabs')?.scrollLeft || 0;
    el.innerHTML = `<div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div id="tTabs" style="display:flex;gap:6px;overflow:auto;max-width:100%">${STATES.map(([k, l, fn]) => `<button class="btn${k === S[0] ? ' pri' : ' ghost'}" data-st="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l} <b>${bySite.filter(fn).length}</b></button>`).join('')}</div>
        <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
          <input id="tq" class="hsearch" type="search" placeholder="Rechercher un suivi" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
          ${st.sites.length > 1 ? `<select id="ts" class="pill" style="min-height:34px"><option value="all">Tous mes sites</option>${st.sites.map((s) => `<option${s === fSite ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
          <span class="sp"></span>
          ${boss ? `<button class="btn pri" id="tAdd"${ro ? ' disabled' : ''}>${ic('plus')}Suivi</button>` : ''}
        </div>
      </div>
      ${list.length ? `<div class="htab" style="overflow:auto"><table><thead><tr><th>Suivi</th><th>Site</th>${boss ? '<th>Assigné à</th>' : ''}<th class="num">Échéance</th><th>Priorité</th><th>Statut RS</th>${boss ? '<th>Statut RA</th>' : ''}</tr></thead><tbody>
      ${list.map((t) => `<tr class="ck" data-t="${t.spId}"><td><b>${esc(t.title)}</b>${late(t)}</td><td>${esc(t.site)}</td>${boss ? `<td>${esc(who(t.to))}</td>` : ''}
        <td class="num">${due(t)}</td><td>${t.prio === 'Normale' ? '<span class="muted">Normale</span>' : tag(t.prio, PRIO_TAG[t.prio])}</td><td>${tag(t.rs, RS_TAG[t.rs])}</td>${boss ? `<td>${tag(t.ra, RA_TAG[t.ra])}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>
      <div class="hcards">${list.map((t) => `<div class="hcard ck${taskLate(t, today) ? ' stk-low' : ''}" data-t="${t.spId}"><div>${tag(t.rs, RS_TAG[t.rs])}${boss ? tag(t.ra, RA_TAG[t.ra]) : ''}${t.prio !== 'Normale' ? tag(t.prio, PRIO_TAG[t.prio]) : ''}<span class="sp"></span><small class="muted">${t.due ? 'pour le ' + frDate(t.due) : ''}</small></div>
        <b>${esc(t.title)}</b><small class="muted">${esc(t.site)}${boss ? ' · ' + esc(who(t.to)) : ''}</small></div>`).join('')}</div>`
      : `<div class="empty">${ic('check', 26)}<b>Aucun suivi</b>${all.length ? 'Rien pour ce filtre.' : boss ? 'Crée un suivi et assigne-le à un responsable de site.' : 'Aucun suivi ne t\'est assigné.'}</div>`}
    </div>`;
    /* téléphone : la barre d'onglets garde sa position et l'onglet actif reste entier */
    const tabs = el.querySelector('#tTabs'); tabs.scrollLeft = tabsX;
    const box = tabs.getBoundingClientRect(), on = tabs.querySelector('.pri').getBoundingClientRect();
    if (on.right > box.right) tabs.scrollLeft += Math.ceil(on.right - box.right);
    else if (on.left < box.left) tabs.scrollLeft -= Math.ceil(box.left - on.left);
    el.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { fState = b.dataset.st; draw(); }));
    const tq = el.querySelector('#tq');
    tq.oninput = () => { q = tq.value; const p = tq.selectionStart; draw(); const n = el.querySelector('#tq'); n.focus(); n.setSelectionRange(p, p); };
    const ts = el.querySelector('#ts'); if (ts) ts.onchange = () => { fSite = ts.value; draw(); };
    const add = el.querySelector('#tAdd'); if (add) add.onclick = () => fiche(null);
    el.querySelectorAll('[data-t]').forEach((r) => (r.onclick = () => fiche(st.tasks.find((t) => t.spId === r.dataset.t))));
  }

  const busy = async (d, fn, ok) => {
    d.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try { const t = await fn(); toast(ok); if (isCurrent()) draw(); if (t) fiche(t); else d.classList.remove('open'); }
    catch (x) { const e = d.querySelector('#t_err'); e.textContent = 'Erreur : ' + x.message; e.hidden = false; d.querySelectorAll('button').forEach((b) => (b.disabled = false)); }
  };
  /* journal de suivi : le RS ne voit pas les changements du statut RA */
  const logHtml = (t) => {
    const lines = String(t.log || '').split('\n').filter((l) => l.trim() && (boss || !/statut RA/.test(l)));
    return lines.length ? `<div class="t-log">${lines.reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>` : '<p class="muted" style="font-size:12.5px">Aucun suivi.</p>';
  };

  function fiche(t) {
    const isNew = !t;
    const b = t || { title: '', site: fSite !== 'all' ? fSite : st.site || st.sites[0], to: '', due: '', prio: 'Normale', detail: '', rs: 'À faire', ra: 'Vu', log: '' };
    const can = !ro;
    const err = '<p class="ferr" id="t_err" style="font-size:12.5px" hidden></p>';
    if (boss) {
      const rs = rsOf(b.site);
      openDrawer(`<h2 style="margin:0 0 4px">${isNew ? 'Nouveau suivi' : esc(b.title)}</h2><p class="muted" style="margin:0 0 14px">${isNew ? 'Assigne un suivi à un responsable de site' : `Créée par ${esc(who(t.by))} · statut RS : ${esc(b.rs)}`}</p>${err}
        <div class="f"><label for="t_title"><span class="req">*</span>Suivi</label><input id="t_title" value="${esc(b.title)}" placeholder="ex. Relancer le SST ascenseurs pour le PV"></div>
        <div class="stk-row" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="f"><label for="t_site">Site</label><select id="t_site">${st.sites.map((s) => `<option${s === b.site ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
        <div class="f"><label for="t_to"><span class="req">*</span>Responsable de site</label><select id="t_to"><option value="">— choisir —</option>${rs.map((e) => `<option value="${esc(e)}"${e === b.to ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select></div></div>
        ${rs.length ? '' : `<p class="muted" style="font-size:12.5px;margin-top:-6px">Aucun responsable de site n'a accès à ce site (Administration › Modifier les accès).</p>`}
        <div class="stk-row" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="f"><label for="t_due">Échéance</label><input id="t_due" type="date" value="${esc(b.due)}"></div>
        <div class="f"><label for="t_prio">Priorité</label><select id="t_prio">${TASK_PRIO.map((p) => `<option${p === b.prio ? ' selected' : ''}>${p}</option>`).join('')}</select></div></div>
        <div class="f"><label for="t_det">Détail</label><textarea id="t_det" rows="3">${esc(b.detail)}</textarea></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" id="tSave"${can ? '' : ' disabled'}>${isNew ? 'Créer et assigner' : 'Enregistrer'}</button><span class="sp"></span>${isNew || !can ? '' : `<button class="btn" id="tDel">${ic('trash')}Supprimer</button>`}</div>
        ${isNew ? '' : `<hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
        <div class="f"><label>Statut RA</label><div class="seg">${TASK_RA.map((s) => `<button class="btn${s === b.ra ? ' pri' : ''}" data-ra="${s}"${can && s !== 'À voir' ? '' : ' disabled'}>${s}</button>`).join('')}</div>
        <small class="muted">« À voir » revient tout seul quand le RS fait avancer le suivi. « À reprendre » le renvoie au RS en « À faire ».</small></div>
        <div class="f"><label for="t_note">Commentaire</label><div style="display:flex;gap:8px"><input id="t_note" placeholder="Visible par le RS"><button class="btn" id="tNote"${can ? '' : ' disabled'}>Ajouter</button></div></div>
        <div class="f"><label>Suivi</label>${logHtml(b)}</div>`}`);
      const d = document.getElementById('drawer'), v = (id) => d.querySelector('#' + id).value.trim();
      d.querySelector('#t_site').onchange = () => { const s = v('t_site'); d.querySelector('#t_to').innerHTML = '<option value="">— choisir —</option>' + rsOf(s).map((e) => `<option value="${esc(e)}">${esc(e)}</option>`).join(''); };
      d.querySelector('#tSave').onclick = () => busy(d, () => store.saveTask({ ...b, title: v('t_title'), site: v('t_site'), to: v('t_to'), due: v('t_due'), prio: v('t_prio'), detail: d.querySelector('#t_det').value.trim() }), isNew ? 'Suivi créé et assigné' : 'Suivi enregistré');
      const del = d.querySelector('#tDel');
      if (del) del.onclick = () => { if (window.confirm(`Supprimer le suivi « ${b.title} » ?\n\nLa ligne va dans la corbeille SharePoint.`)) busy(d, () => store.deleteTask(t, { confirmed: true }).then(() => null), 'Suivi supprimé'); };
      d.querySelectorAll('[data-ra]').forEach((x) => (x.onclick = () => busy(d, () => store.raUpdate(t, { status: x.dataset.ra }), 'Statut RA : ' + x.dataset.ra)));
      const nb = d.querySelector('#tNote'); if (nb) nb.onclick = () => { const n = v('t_note'); if (n) busy(d, () => store.raUpdate(t, { note: n }), 'Commentaire ajouté'); };
      return;
    }
    // RS : lecture de la tâche, son statut, commentaires
    openDrawer(`<h2 style="margin:0 0 4px">${esc(b.title)}</h2><p class="muted" style="margin:0 0 14px">${esc(b.site)} · demandée par ${esc(who(b.by))}${b.due ? ` · pour le <b class="${taskLate(b, today) ? 'urg' : ''}">${frDate(b.due)}</b>` : ''}${b.prio !== 'Normale' ? ' · ' + tag(b.prio, PRIO_TAG[b.prio]) : ''}</p>${err}
      ${b.detail ? `<div class="f"><label>Détail</label><div style="white-space:pre-wrap">${esc(b.detail)}</div></div>` : ''}
      <div class="f"><label>Mon statut</label><div class="seg">${TASK_RS.map((s) => `<button class="btn${s === b.rs ? ' pri' : ''}" data-rs="${s}"${can && taskOpen(b) ? '' : ' disabled'}>${s}</button>`).join('')}</div>${taskOpen(b) ? '' : '<small class="muted">Suivi clos par le responsable d\'affaires.</small>'}</div>
      <div class="f"><label for="t_note">Commentaire</label><div style="display:flex;gap:8px"><input id="t_note" placeholder="ex. SST relancé, passage prévu mardi"><button class="btn" id="tNote"${can ? '' : ' disabled'}>Ajouter</button></div></div>
      <div class="f"><label>Suivi</label>${logHtml(b)}</div>`);
    const d = document.getElementById('drawer');
    d.querySelectorAll('[data-rs]').forEach((x) => (x.onclick = () => busy(d, () => store.rsUpdate(t, { status: x.dataset.rs }), 'Statut : ' + x.dataset.rs)));
    d.querySelector('#tNote').onclick = () => { const n = d.querySelector('#t_note').value.trim(); if (n) busy(d, () => store.rsUpdate(t, { note: n }), 'Commentaire ajouté'); };
  }

  draw();
}
