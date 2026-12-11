/* Données › Cohérence SST : planning SST du site ↔ événements saisis. Corrections une par une, sur clic. */
import { esc, frDate } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { readOnly } from '../core/roles.js';
import { sstCoherence } from '../core/coherence.js';
import { SST_CODES } from '../core/lists.js';
import { prefillEvent } from './new-event.js';

const S = {
  reclass: ['À reclasser', 'wip', 'Saisi en fait marquant : le reclasser en Sous-traitant'],
  missing: ['F sans passage', 'urg', 'Passé en F au planning mais aucun passage saisi'],
  toF: ['Planning à passer en F', 'wip', 'Passage saisi mais le planning est resté en P ou R'],
  late: ['En retard', 'urg', 'P ou R d\'une semaine passée, sans passage saisi'],
  noCell: ['Absent du planning', 'wip', 'Passage saisi, aucune case cette semaine-là'],
  noRow: ['Sans ligne au planning', 'wip', 'Société absente du planning SST'],
  avis: ['Avis manquant', 'wip', 'Passage cohérent, avis de passage non reçu'],
  ok: ['Cohérent', 'okk', 'Passage saisi, planning en F, avis reçu'],
  se3m: ['SE3M (interne)', 'neu', 'Fait par SE3M, affiché pour le client dans le RM : pas de contrôle'],
};
const ORDER = ['missing', 'late', 'reclass', 'toF', 'noCell', 'noRow', 'avis', 'ok', 'se3m'];
let filter = 'todo';
let tol = 1;

export async function coherence(ctx) {
  const { store, st, el, setSp, isCurrent, toast, route } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  await Promise.all([store.load('entries'), store.load('planningSst')]);
  setSp('ok');
  if (!isCurrent()) return;
  const ro = readOnly(store.role, route, store.rights);

  function draw() {
    const site = st.site;
    const r = sstCoherence({ plan: st.planningSst[site], entries: st.entries, site, tol });
    const w = store.canWrite(site, 'entry'), wp = store.canWrite(site, 'planning');
    const todo = ['missing', 'late', 'reclass', 'toF', 'noCell', 'noRow', 'avis'];
    const shown = r.items.filter((x) => (filter === 'todo' ? todo.includes(x.status) : filter === 'all' ? true : x.status === filter));
    const nTodo = todo.reduce((a, k) => a + (r.counts[k] || 0), 0);
    const ev = (e) => e ? `<b>${frDate(e.dateDebut)}</b> · ${esc(e.type)}${e.societe ? ' · ' + esc(e.societe) : ''}<br><small class="muted">${esc((e.operations || '').slice(0, 90))}</small>` : '<span class="muted">—</span>';
    const act = (x, i) => {
      if (ro) return '';
      const dis = (c) => (c.ok ? '' : ` disabled title="${esc(c.why)}"`);
      if (x.status === 'reclass') return `<button class="btn" data-a="reclass" data-i="${i}"${dis(w)}>Reclasser</button>`;
      if (x.status === 'toF' || x.status === 'noCell') return `<button class="btn" data-a="setF" data-i="${i}"${dis(wp)}>Passer en F</button>`;
      if (x.status === 'noRow') return `<button class="btn" data-a="addRow" data-i="${i}"${dis(wp)}>Ajouter au planning</button>`;
      if (x.status === 'missing' || x.status === 'late') return `<button class="btn" data-a="saisir" data-i="${i}">Saisir le passage</button>`;
      return '';
    };
    el.innerHTML = `
    <div class="stats">
      <div class="stat" data-f="todo"><small>À traiter</small><b>${nTodo}</b></div>
      <div class="stat" data-f="ok"><small>Cohérents</small><b>${r.counts.ok || 0}</b></div>
      <div class="stat" data-f="missing"><small>F sans passage</small><b>${r.counts.missing || 0}</b>${r.counts.late ? `<em class="dn">${r.counts.late} en retard</em>` : ''}</div>
      <div class="stat" data-f="reclass"><small>Faits marquants à reclasser</small><b>${r.counts.reclass || 0}</b></div>
    </div>
    <div class="card" style="padding:0">
      <h3 style="padding:14px 14px 6px">Cohérence SST · ${esc(st.site)}<span class="sp"></span>
        <label class="muted" style="font-weight:400;font-size:12.5px;display:flex;gap:6px;align-items:center">Tolérance
          <select id="tol" class="pill" style="min-height:30px">${[0, 1, 2].map((t) => `<option value="${t}"${t === tol ? ' selected' : ''}>±${t} sem.</option>`).join('')}</select></label></h3>
      <p class="muted" style="margin:0 14px 10px;font-size:12.5px">Depuis le ${frDate(r.from)} (premier événement saisi du site), jusqu'à cette semaine.${w.ok ? '' : ' ' + esc(w.why)}</p>
      <div class="chips" style="display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 10px">
        ${[['todo', 'À traiter', nTodo], ...ORDER.map((k) => [k, S[k][0], r.counts[k] || 0]), ['all', 'Tout', r.items.length]].filter((c) => c[2] || c[0] === filter || c[0] === 'todo')
          .map(([k, l, n]) => `<button class="btn${k === filter ? ' pri' : ' ghost'}" data-f="${k}" style="min-height:30px;padding:0 10px">${esc(l)} <b>${n}</b></button>`).join('')}
      </div>
      ${shown.length ? `<div style="overflow:auto"><table><thead><tr><th>Semaine</th><th>Ligne du planning</th><th>Planning</th><th>Événement saisi</th><th>Statut</th><th></th></tr></thead><tbody>
        ${shown.map((x) => { const i = r.items.indexOf(x); return `<tr><td class="num">S${x.week}<br><small class="muted">${frDate(x.monday)}</small></td><td>${esc(x.row || '—')}</td><td>${x.code ? (SST_CODES[x.code] ? `<span class="code" style="background:${SST_CODES[x.code][1]};color:${SST_CODES[x.code][2]}">${esc(x.code)}</span>` : `<span class="code">${esc(x.code)}</span>`) : ''}</td><td>${ev(x.entry)}</td><td><span class="tag ${S[x.status][1]}" title="${esc(S[x.status][2])}">${S[x.status][0]}</span></td><td style="text-align:right">${act(x, i)}</td></tr>`; }).join('')}
      </tbody></table></div>` : `<div class="empty">${ic('check', 26)}<b>Rien ici</b>Aucun écart pour ce filtre.</div>`}
    </div>`;

    el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; draw(); }));
    el.querySelector('#tol').onchange = (e) => { tol = Number(e.target.value); draw(); };
    el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
      const x = r.items[Number(b.dataset.i)];
      const e = x.entry;
      try {
        b.disabled = true;
        if (b.dataset.a === 'saisir') {
          const parts = x.row.split(' - ');
          prefillEvent({ type: 'Sous-traitant', dateDebut: x.monday, sstName: x.row, societe: parts.length > 1 ? parts[parts.length - 1].trim() : x.row, lot: parts.length > 1 ? parts.slice(0, -1).join(' - ').trim() : '' });
          location.hash = '#/site/new';
          return;
        }
        if (b.dataset.a === 'reclass') {
          const parts = x.row.split(' - ');
          await store.updateEntry(e, { type: 'Sous-traitant', societe: e.societe || (parts.length > 1 ? parts[parts.length - 1].trim() : x.row), lot: e.lot || (parts.length > 1 ? parts.slice(0, -1).join(' - ').trim() : '') });
          toast('Reclassé en Sous-traitant');
        }
        if (b.dataset.a === 'setF') {
          await store.savePlanning('planningSst', st.site, { add: [], cells: [{ name: x.row, key: x.key, code: 'F' }] });
          toast(`${x.row} : F semaine ${x.week}`);
        }
        if (b.dataset.a === 'addRow') {
          const name = (e.lot ? e.lot + ' - ' : '') + e.societe;
          await store.savePlanning('planningSst', st.site, { add: [name], cells: [{ name, key: x.key, code: 'F' }] });
          toast(`${name} ajouté au planning, F semaine ${x.week}`);
        }
        draw();
      } catch (err) { b.disabled = false; toast('Non enregistré : ' + err.message); }
    }));
  }
  draw();
}
