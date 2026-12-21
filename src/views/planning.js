/* Planning équipe (GS_Planning) et Planning SST (GS_PlanningSst).
   Clic sur une case = code suivant ; les changements s'accumulent dans une barre « Enregistrer »,
   puis seule la ligne du site est relue, fusionnée et mise à jour. */
import { esc, moisNom } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { PLAN_CODES, SST_CODES, planDayKey, weeksOfYear, sstWeekKey } from '../core/lists.js';
import { readOnly, can } from '../core/roles.js';
import { renderPlanningCr, crRows, crAlertKeys, crManualEditable } from './planning-cr.js';
import { crManualAdd, crManualRemove } from '../core/lists.js';
import { crFor } from '../cr/session.js';

let lastDrag = 0;
const pending = {}; // `${kind}|${site}` -> { add: [], cells: Map(name|key -> {name,key,code}) }
const cursor = { y: new Date().getFullYear(), m: new Date().getMonth(), sy: new Date().getFullYear() };
const DOW = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const MCOURT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

const short = (c, kind) => (kind === 'planningSst' ? c : c === '0' ? 'P' : c);

export const planning = (ctx) => view(ctx, 'planning');
export const planningSst = (ctx) => view(ctx, 'planningSst');

async function view(ctx, kind) {
  const { store, st, el, setSp, isCurrent, toast, route } = ctx;
  const CODES = kind === 'planning' ? PLAN_CODES : SST_CODES;
  const namesKey = kind === 'planning' ? 'employees' : 'ssts';
  const ro = readOnly(store.role, route, store.rights);

  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b>Demande à un administrateur de t\'ajouter un site.</div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  await store.load(kind);
  /* Planning CR (lecture seule) sous le Planning SST : un échec de lecture des listes CR ne gêne pas le SST */
  let crRap = null;
  if (kind === 'planningSst' && ctx.graph && can(store.role, 'cr:suivi')) {
    try { const crs = crFor(ctx.graph, store); await crs.loadCR(); crRap = crs.cr.rapports; } catch { crRap = null; }
  }
  setSp('ok');
  if (!isCurrent()) return;

  const site = st.site;
  const pk = kind + '|' + site;
  const P = pending[pk] || (pending[pk] = { add: [], cells: new Map(), crm: [] });
  const w = store.canWrite(site, 'planning');
  P.redraw = () => { if (isCurrent()) draw(); };

  function data() {
    const d = st[kind][site] || { [namesKey]: [], cells: {} };
    const names = (d[namesKey] || []).slice();
    P.add.forEach((n) => { if (!names.includes(n)) names.push(n); });
    return { names, codeOf: (name, key) => {
      const p = P.cells.get(name + '|' + key);
      if (p) return p.code;
      const i = (d[namesKey] || []).indexOf(name);
      return i === -1 ? '' : (d.cells || {})[i + '_' + key] || '';
    } };
  }

  function cols() {
    const now = new Date();
    if (kind === 'planning') {
      const n = new Date(cursor.y, cursor.m + 1, 0).getDate();
      return Array.from({ length: n }, (_, i) => {
        const dt = new Date(cursor.y, cursor.m, i + 1);
        return { key: planDayKey(cursor.y, cursor.m, i + 1), top: DOW[dt.getDay()], bot: i + 1, we: [0, 6].includes(dt.getDay()), today: dt.toDateString() === now.toDateString() };
      });
    }
    const cur = sstWeekKey(now);
    return weeksOfYear(cursor.sy).map((wk) => ({ key: `${cursor.sy}_S${wk.num}`, top: wk.start.getDate() <= 7 ? MCOURT[wk.start.getMonth()] : '', bot: 'S' + wk.num, we: false, today: `${cursor.sy}_S${wk.num}` === cur }));
  }

  function draw() {
    const { names, codeOf } = data();
    const C = cols();
    const title = kind === 'planning' ? `${moisNom(cursor.m)} ${cursor.y}` : String(cursor.sy);
    const n = P.cells.size + P.add.length + P.crm.length;
    const saved = st[kind][site] || {};
    const crEdit = !!crRap && crManualEditable(store.role, ro);
    /* plan affiché = plan enregistré + visites manuelles en attente (appliquées localement) */
    const crPlan = P.crm.reduce((p, c) => (c.op === 'remove' ? crManualRemove(p, c.type, c.date) : crManualAdd(p, c.type, c.date)), saved);
    const savedNames = saved[namesKey] || [];
    const crAl = crRap ? crAlertKeys(crPlan, crRap, site, cursor.sy) : new Set();
    const crHtml = crRap ? (crAl.size ? `<div class="note" style="color:#d32f2f">${crAl.size} maintenance${crAl.size > 1 ? 's' : ''} marquée${crAl.size > 1 ? 's' : ''} « présence du contrôleur » sans passage CR la même semaine (cases cerclées de rouge).</div>` : '') + renderPlanningCr(crRows(crRap, site, crPlan), C, { edit: crEdit, plan: crPlan }) : '';
    el.innerHTML = `
    <div class="filters"><div class="seg"><button id="prv" aria-label="Précédent">${ic('left')}</button><button class="on" id="now" title="Revenir à aujourd'hui">${title}</button><button id="nxt" aria-label="Suivant">${ic('right')}</button></div>
     <span class="sp"></span><div class="legend${kind === 'planning' ? ' leg-long' : ''}">${Object.entries(CODES).map(([c, [l, bg]]) => `<span><i style="background:${bg}"></i>${esc(kind === 'planning' ? c + ' · ' + l : c + ' · ' + l)}</span>`).join('')}</div></div>
    ${saved.lignes > 1 ? `<div class="msg warn">${ic('alert')}<div>${saved.lignes} lignes dans SharePoint pour ce site : seule la dernière est affichée et modifiée. Demande à un administrateur de vérifier les autres.</div></div>` : ''}
    ${ro ? `<div class="note">${ic('eye')}Lecture seule.</div>` : `<div class="filters addrow" style="margin:0 0 10px"><input class="search" style="width:240px;display:block" id="addN" placeholder="${kind === 'planning' ? 'Nom - Fonction' : 'Prestation - Société'}" aria-label="Nouvelle ligne"><button class="btn" id="addB" aria-label="${kind === 'planning' ? 'Ajouter une personne' : 'Ajouter un sous-traitant'}">${ic('plus')}<span class="lbl">${kind === 'planning' ? 'Ajouter une personne' : 'Ajouter un sous-traitant'}</span></button><span class="muted hint-pc" style="font-size:12px">Clic sur une case pour choisir le code, ou glisse depuis une case remplie pour la recopier (sur le côté ou vers le bas). Les changements s'enregistrent avec le bouton en bas.</span><span class="muted hint-mob" style="font-size:12px">Touche une case pour choisir le code, puis Enregistrer en bas.</span></div>`}
    <div class="card pg" style="padding:0"><table><thead><tr><th class="nm">${kind === 'planning' ? 'Équipe' : 'Sous-traitant'}</th>${C.map((c) => `<th class="${c.we ? 'we' : ''} ${c.today ? 'today' : ''}">${c.top}<br>${c.bot}</th>`).join('')}</tr></thead>
    <tbody>${names.map((nm) => `<tr${P.add.includes(nm) ? ' class="new"' : ''}><td class="nm" title="${esc(nm)}">${esc(nm)}</td>${C.map((c) => { const code = codeOf(nm, c.key); const x = CODES[code]; const al = crAl.has(savedNames.indexOf(nm) + '_' + c.key); return `<td class="c ${c.we ? 'we' : ''} ${c.today ? 'today' : ''}" data-n="${esc(nm)}" data-k="${c.key}"${ro ? ' style="cursor:default"' : ''}>${x ? `<span style="background:${x[1]};color:${x[2]}${al ? ';outline:2px solid #d32f2f;outline-offset:-1px' : ''}" title="${esc(x[0])}${al ? ' - aucun passage CR cette semaine' : ''}">${esc(short(code, kind))}</span>` : '<span></span>'}</td>`; }).join('')}</tr>`).join('')
      || `<tr><td class="nm muted" colspan="${C.length + 1}">Personne dans ce planning. ${ro ? '' : 'Ajoute une ligne avec le bouton au-dessus.'}</td></tr>`}</tbody></table></div>
    ${crHtml}
    ${n ? `<div class="savebar"><span><b>${n}</b> modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}${w.ok ? '' : ` · <span class="muted">${esc(w.why)}</span>`}</span><span class="sp"></span><button class="btn" id="undo">Annuler</button><button class="btn pri" id="save"${w.ok && !P.saving ? '' : ' disabled'}>${ic('check')}Enregistrer</button></div>` : ''}`;

    el.querySelector('#prv').onclick = () => { if (kind === 'planning') { cursor.m--; if (cursor.m < 0) { cursor.m = 11; cursor.y--; } } else cursor.sy--; draw(); };
    el.querySelector('#nxt').onclick = () => { if (kind === 'planning') { cursor.m++; if (cursor.m > 11) { cursor.m = 0; cursor.y++; } } else cursor.sy++; draw(); };
    el.querySelector('#now').onclick = () => { const d = new Date(); cursor.y = d.getFullYear(); cursor.m = d.getMonth(); cursor.sy = d.getFullYear(); draw(); };
    if (!ro) {
      /* Souris : glisser depuis une case remplie recopie son code (comme GSite) ; simple clic = fenêtre.
         Tactile : simple appui = fenêtre (le glisser reste pour faire défiler). */
      const tds = [...el.querySelectorAll('td.c')];
      let drag = null;
      /* rectangle entre deux cases (lignes × colonnes), comme la poignée de recopie d'Excel */
      const rows = [...el.querySelectorAll('.pg tbody tr')];
      const pos = (td) => [rows.indexOf(td.parentElement), [...td.parentElement.children].indexOf(td)];
      const span = (a, b) => {
        const [r1, c1] = pos(a), [r2, c2] = pos(b), out = [];
        for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
          for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
            const td = rows[r] && rows[r].children[c];
            if (td && td.classList.contains('c')) out.push(td);
          }
        }
        return out;
      };
      tds.forEach((td) => {
        td.onpointerdown = (ev) => {
          if (ev.pointerType !== 'mouse' || ev.button !== 0) return;
          const code = codeOf(td.dataset.n, td.dataset.k);
          if (!code) return;
          ev.preventDefault();
          drag = { from: td, code, cells: [td] };
          document.addEventListener('pointerup', end, { once: true });
        };
        td.onpointerenter = () => {
          if (!drag) return;
          drag.cells.forEach((c) => c.classList.remove('drag'));
          drag.cells = span(drag.from, td);
          drag.cells.forEach((c) => c.classList.add('drag'));
        };
        td.onclick = (ev) => { ev.stopPropagation(); if (Date.now() - lastDrag < 400) return; openPicker(td); };
      });
      const end = () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (d.cells.length < 2) return;
        d.cells.forEach((c) => P.cells.set(c.dataset.n + '|' + c.dataset.k, { name: c.dataset.n, key: c.dataset.k, code: d.code }));
        lastDrag = Date.now();
        draw();
        toast(`Code ${short(d.code, kind)} recopié sur ${d.cells.length} cases`);
      };
      el.querySelector('.pg').addEventListener('pointerleave', () => { if (drag) { drag.cells.forEach((c) => c.classList.remove('drag')); } });
      const add = () => {
        const v = el.querySelector('#addN').value.trim();
        if (!v) return;
        if (data().names.includes(v)) { toast('Cette ligne existe déjà'); return; }
        P.add.push(v);
        draw();
        const row = el.querySelector('tr.new:last-of-type');
        if (row) row.scrollIntoView({ block: 'nearest' });
        toast(`${v} ajouté : clique ses cases puis Enregistrer`);
      };
      el.querySelector('#addB').onclick = add;
      el.querySelector('#addN').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    }
    const cb = el.querySelector('#crmB');
    if (cb) cb.onclick = () => {
      const type = el.querySelector('#crmT').value, date = el.querySelector('#crmD').value;
      if (!type || !date) { toast('Choisis un type de contrôle et une date'); return; }
      P.crm.push({ op: 'add', type, date });
      draw();
      toast('Visite ajoutée : Enregistrer pour la conserver');
    };
    el.querySelectorAll('[data-crm-rm]').forEach((b) => { b.onclick = () => { P.crm.push({ op: 'remove', type: b.dataset.t, date: b.dataset.d }); draw(); }; });
    const u = el.querySelector('#undo');
    if (u) u.onclick = () => { P.add = []; P.cells.clear(); P.crm = []; draw(); };
    const s = el.querySelector('#save');
    if (s) s.onclick = async () => {
      if (P.saving) return;
      // seules les modifications envoyées sortent de la liste d'attente : celles faites pendant l'envoi y restent
      const sent = { add: P.add.slice(), cells: [...P.cells], crm: P.crm.slice() };
      P.saving = true; s.disabled = true; s.textContent = 'Enregistrement…';
      try {
        await store.savePlanning(kind, site, { add: sent.add, cells: sent.cells.map(([, c]) => c), crManual: sent.crm });
        P.add = P.add.filter((n) => !sent.add.includes(n));
        sent.cells.forEach(([k, c]) => { if (P.cells.get(k) === c) P.cells.delete(k); });
        P.crm = P.crm.filter((c) => !sent.crm.includes(c));
        toast('Planning enregistré');
      } catch (x) { toast('Non enregistré : ' + x.message); }
      P.saving = false;
      P.redraw(); // écran quitté puis rouvert pendant l'envoi : c'est le nouvel affichage qui se met à jour
    };
    const t = el.querySelector('th.today');
    if (t) t.scrollIntoView({ block: 'nearest', inline: 'center' });
    const crPg = el.querySelector('#crpg'), crT = crPg && crPg.querySelector('th.today');
    if (crT) crPg.scrollLeft = crT.offsetLeft - crPg.clientWidth / 2;
  }
  /* Fenêtre de choix du code (comme GSite) */
  function openPicker(td) {
    closePicker();
    const name = td.dataset.n, key = td.dataset.k;
    const cur = data().codeOf(name, key);
    const label = kind === 'planning' ? key.split('-').reverse().map((x) => x.padStart(2, '0')).join('/') : key.replace('_S', ' · semaine ');
    const pop = document.createElement('div');
    pop.className = 'picker';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = `<div class="ph"><b title="${esc(name)}">${esc(name)}</b><small class="muted">${esc(label)}</small></div>
      <div class="pg2">${Object.entries(CODES).map(([c, [l, bg, fg]]) => `<button data-c="${c}" class="${c === cur ? 'on' : ''}"><span class="code" style="background:${bg};color:${fg}">${esc(short(c, kind))}</span>${esc(l)}</button>`).join('')}</div>
      ${kind === 'planning' ? '<label class="wk"><input type="checkbox" id="pkW"> Appliquer du lundi au vendredi</label>' : ''}
      <div class="pf"><button class="btn ghost" data-c="">${ic('trash')}Vider</button><span class="sp"></span><button class="btn ghost" data-x>Fermer</button></div>`;
    document.body.appendChild(pop);
    const r = td.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - pw / 2, innerWidth - pw - 8));
    const top = r.bottom + ph + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - ph - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    pop.onclick = (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-x]')) return closePicker();
      const b = e.target.closest('[data-c]');
      if (!b) return;
      const code = b.dataset.c;
      const keys = kind === 'planning' && pop.querySelector('#pkW').checked ? weekKeys(key) : [key];
      keys.forEach((k) => P.cells.set(name + '|' + k, { name, key: k, code }));
      closePicker();
      draw();
    };
    setTimeout(() => document.addEventListener('click', closePicker, { once: true }));
    const first = pop.querySelector('button.on') || pop.querySelector('[data-c]');
    if (first) first.focus();
  }

  draw();
}

function closePicker() {
  document.querySelectorAll('.picker').forEach((x) => x.remove());
}
if (typeof window !== 'undefined') {
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker(); });
  addEventListener('hashchange', closePicker);
}

/* « YYYY-M-D » -> clés du lundi au vendredi de la même semaine */
function weekKeys(key) {
  const [y, m, d] = key.split('-').map(Number);
  const mon = new Date(y, m - 1, d);
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  return Array.from({ length: 5 }, (_, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); return planDayKey(x.getFullYear(), x.getMonth(), x.getDate()); });
}
export const _weekKeys = weekKeys;
