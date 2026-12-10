/* Données › Historique des données (lot 3a) : événements GS_Entries du site actif.
   Puces par type, recherche, année, colonnes selon le type, fiche + modification dans le tiroir, export Excel (CSV). */
import { esc, frDate, toast as toastFn } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { readOnly } from '../core/roles.js';
import { EVENT_TYPES, EVENT_FIELDS, hhmmDiff, validateEntry } from '../core/lists.js';

const TCLS = { 'Fait marquant': 't-fm', Information: 't-in', Astreinte: 't-as', 'Sous-traitant': 't-st' };
const TYPE_KEY = { all: null, fm: 'Fait marquant', in: 'Information', as: 'Astreinte', st: 'Sous-traitant' };
const ON = (v) => (String(v) === 'Oui' || v === true ? 'Oui' : 'Non');

/* Colonnes par puce (spec NOTE_AGENT_DEV 09/12) : [titre, valeur(e), classe] */
const C = {
  date: ['Date', (e) => frDate(e.dateDebut), 'num'],
  type: ['Type', (e) => `<span class="tag ${TCLS[e.type] || ''}">${esc(e.type)}</span>`, '', true],
  loc: ['Localisation', (e) => esc(e.localisation)],
  ops: ['Opérations réalisées', (e) => esc(e.operations), 'ell'],
  act: ['Actions à prévoir', (e) => esc(e.actions), 'ell'],
  com: ['Commentaire', (e) => esc(e.commentaire), 'ell'],
  cri: ['N° CRI', (e) => esc(e.cri)],
  imp: ['Impact énergétique', (e) => (ON(e.impact) === 'Oui' ? '<span class="tag wip">Oui</span>' : 'Non'), '', true],
  app: ['Appel', (e) => esc(e.heureAppel), 'num'],
  arr: ['Arrivée', (e) => esc(e.heureArrivee), 'num'],
  dep: ['Départ', (e) => esc(e.heureDepart), 'num'],
  del: ['Délai', (e) => esc(hhmmDiff(e.heureAppel, e.heureArrivee)), 'num'],
  dur: ['Durée', (e) => esc(hhmmDiff(e.heureArrivee, e.heureDepart)), 'num'],
  int: ['Intervenant', (e) => esc(e.intervenant)],
  lt: ['Lot technique', (e) => esc(e.lotTechnique)],
  sym: ['Symptôme', (e) => esc(e.operations), 'ell'],
  cr: ['Compte-rendu', (e) => esc(e.actions), 'ell'],
  soc: ['Société', (e) => esc(e.societe)],
  lot: ['Lot', (e) => esc(e.lot)],
  nat: ['Nature des travaux', (e) => esc(e.operations), 'ell'],
  desc: ['Descriptif des actions', (e) => esc(e.actions), 'ell'],
  avis: ['Avis', (e) => (e.lienAvis ? `<a href="${esc(e.lienAvis)}" target="_blank" rel="noopener" class="tag okk">Avis</a>` : e.avisRecu === 'Oui' ? '<span class="tag okk">Reçu</span>' : '<span class="tag wip">Manquant</span>'), '', true],
  opsym: ['Opérations / symptôme', (e) => esc(e.operations), 'ell'],
  actcr: ['Actions / compte-rendu', (e) => esc(e.actions), 'ell'],
};
const COLS = {
  all: ['date', 'type', 'loc', 'opsym', 'actcr', 'com'],
  fm: ['date', 'loc', 'ops', 'act', 'com', 'cri', 'imp'],
  in: ['date', 'loc', 'ops', 'act', 'com'],
  as: ['date', 'app', 'arr', 'dep', 'del', 'dur', 'loc', 'int', 'lt', 'sym', 'cr', 'com'],
  st: ['date', 'soc', 'lot', 'arr', 'dep', 'dur', 'loc', 'nat', 'desc', 'com', 'avis'],
};

let chip = 'all';
let year = 'all';
let q = '';
let editing = null; // copie de l'événement en cours de modification

export async function history(ctx) {
  const { store, st, el, setSp, isCurrent, route, openDrawer } = ctx;
  const toast = ctx.toast || toastFn;
  if (st.search) { q = st.search; st.search = ''; }
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  await store.load('entries');
  setSp('ok');
  if (!isCurrent()) return;
  const ro = readOnly(store.role, route) && store.role !== 'admin';

  const mine = () => st.entries.filter((e) => e.client === st.site);
  const match = (e) => {
    if (TYPE_KEY[chip] && e.type !== TYPE_KEY[chip]) return false;
    if (year !== 'all' && !e.dateDebut.startsWith(year)) return false;
    if (!q) return true;
    const t = [e.localisation, e.operations, e.actions, e.commentaire, e.societe, e.lot, e.intervenant, e.cri, e.type].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => t.includes(w));
  };

  function draw() {
    const all = mine();
    const years = [...new Set(all.map((e) => e.dateDebut.slice(0, 4)).filter(Boolean))].sort().reverse();
    if (year !== 'all' && !years.includes(year)) year = 'all';
    const rows = all.filter(match);
    const cnt = (k) => all.filter((e) => (!TYPE_KEY[k] || e.type === TYPE_KEY[k]) && (year === 'all' || e.dateDebut.startsWith(year))).length;
    const cols = COLS[chip].map((k) => C[k]);
    el.innerHTML = `
    <div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="chips" style="display:flex;gap:6px;overflow:auto;max-width:100%">
          ${[['all', 'Tous les événements'], ['fm', 'Faits marquants'], ['in', 'Informations'], ['as', 'Astreintes'], ['st', 'Sous-traitants']]
            .map(([k, l]) => `<button class="btn${k === chip ? ' pri' : ' ghost'}" data-c="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l} <b>${cnt(k)}</b></button>`).join('')}
          ${['Devis', 'DI correctif', 'Préventif', 'Compteurs'].map((l) => `<button class="btn ghost" disabled title="Arrive avec le lot 3b / 4" style="min-height:32px;padding:0 10px;white-space:nowrap;opacity:.5">${l}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
        <input id="hq" class="hsearch" type="search" placeholder="Rechercher (localisation, texte, société…)" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
        <select id="hy" class="pill" style="min-height:34px"><option value="all">Toutes les années</option>${years.map((y) => `<option${y === year ? ' selected' : ''}>${y}</option>`).join('')}</select>
        <button class="btn" id="hx" title="Export Excel (CSV)">${ic('down')}Exporter</button></div>
      </div>
      <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${rows.length} événement${rows.length > 1 ? 's' : ''} · ${esc(st.site)}</p>
      ${rows.length ? `<div class="htab" style="overflow:auto"><table><thead><tr>${cols.map((c) => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>
        ${rows.map((e) => `<tr class="ck" data-id="${esc(e.spId)}">${cols.map((c) => `<td class="${c[2] || ''}">${c[1](e) || '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="hcards">${rows.map((e) => `<div class="hcard ck" data-id="${esc(e.spId)}"><div><span class="tag ${TCLS[e.type] || ''}">${esc(e.type)}</span><span class="sp"></span><small class="muted">${frDate(e.dateDebut)}</small></div><b>${esc(e.operations || '—')}</b><small class="muted">${esc([e.localisation, e.societe].filter(Boolean).join(' · '))}</small></div>`).join('')}</div>`
        : `<div class="empty">${ic('list', 26)}<b>Aucun événement</b>${q ? 'Aucun résultat pour cette recherche.' : 'Rien de saisi pour ce filtre.'}</div>`}
    </div>`;

    el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { chip = b.dataset.c; draw(); }));
    const hq = el.querySelector('#hq');
    hq.oninput = () => { q = hq.value; const pos = hq.selectionStart; draw(); const n = el.querySelector('#hq'); n.focus(); n.setSelectionRange(pos, pos); };
    el.querySelector('#hy').onchange = (e) => { year = e.target.value; draw(); };
    el.querySelector('#hx').onclick = () => exportCsv(rows, cols);
    el.querySelectorAll('[data-id]').forEach((r) => (r.onclick = () => openCard(all.find((e) => String(e.spId) === r.dataset.id))));
  }

  /* Fiche détail ; « Modifier » bascule le tiroir en formulaire (champs du type) */
  function openCard(e, edit = false, err = {}) {
    if (!e) return;
    const fields = [['dateDebut', 'Date de début', 1, 'date'], ['dateFin', 'Date de fin', 0, 'date'], ['localisation', 'Localisation', 0, 'text'], ...(EVENT_FIELDS[e.type] || [])];
    const w = store.canWrite(e.client);
    if (!edit) {
      const extra = e.type === 'Astreinte' ? [['Délai', hhmmDiff(e.heureAppel, e.heureArrivee)], ['Durée', hhmmDiff(e.heureArrivee, e.heureDepart)]] : e.type === 'Sous-traitant' ? [['Durée', hhmmDiff(e.heureArrivee, e.heureDepart)], ['Avis reçu', e.avisRecu || '—']] : [];
      openDrawer(`<h2 style="margin:0 0 4px">${esc(e.type)}</h2><p class="muted" style="margin:0 0 16px">${frDate(e.dateDebut)}${e.dateFin && e.dateFin !== e.dateDebut ? ' → ' + frDate(e.dateFin) : ''} · ${esc(e.client)}</p>
        <dl>${fields.slice(2).map(([k, l]) => `<dt>${esc(l)}</dt><dd>${k === 'impact' ? ON(e[k]) : esc(e[k] || '—')}</dd>`).join('')}
        ${extra.map(([l, v]) => `<dt>${l}</dt><dd>${esc(v || '—')}</dd>`).join('')}
        ${e.lienAvis ? `<dt>Preuve</dt><dd><a href="${esc(e.lienAvis)}" target="_blank" rel="noopener">Ouvrir l'avis</a></dd>` : ''}
        <dt>Saisi par</dt><dd>${esc(e.user || '—')}</dd></dl>
        ${ro ? '' : `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px"><button class="btn pri" id="hEdit"${w.ok ? '' : ` disabled title="${esc(w.why)}"`}>${ic('pen')}Modifier</button></div>`}
        ${w.ok || ro ? '' : `<p class="muted" style="font-size:12px;text-align:right">${esc(w.why)}</p>`}`);
      const b = document.querySelector('#hEdit');
      if (b) b.onclick = () => { editing = { ...e }; openCard(e, true); };
      return;
    }
    const v = editing;
    const inp = ([k, l, req, t]) => {
      const val = v[k] ?? '';
      const cls = err[k] ? ' class="err"' : '';
      const i = t === 'ta' ? `<textarea id="h_${k}" rows="3"${cls}>${esc(val)}</textarea>`
        : t === 'oui-non' ? `<select id="h_${k}"><option${ON(val) === 'Non' ? ' selected' : ''}>Non</option><option${ON(val) === 'Oui' ? ' selected' : ''}>Oui</option></select>`
          : `<input id="h_${k}" type="${t}" value="${esc(val)}"${cls}>`;
      return `<div class="f"><label for="h_${k}">${req ? '<span class="req">*</span>' : ''}${esc(l)}</label>${i}${err[k] ? `<small class="ferr">${esc(err[k])}</small>` : ''}</div>`;
    };
    openDrawer(`<h2 style="margin:0 0 4px">Modifier · ${esc(e.type)}</h2><p class="muted" style="margin:0 0 14px">${esc(e.client)} · une seule ligne modifiée dans SharePoint</p>
      <div class="f"><label for="h_type">Type</label><select id="h_type">${EVENT_TYPES.map((t) => `<option${t === v.type ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      ${[['dateDebut', 'Date de début', 1, 'date'], ['dateFin', 'Date de fin', 0, 'date'], ['localisation', 'Localisation', 0, 'text'], ...(EVENT_FIELDS[v.type] || [])].map(inp).join('')}
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" id="hCancel">Annuler</button><button class="btn pri" id="hSave">${ic('check')}Enregistrer</button></div>`);
    const D = document.querySelector('#drawer');
    const readF = () => D.querySelectorAll('[id^=h_]').forEach((i) => { v[i.id.slice(2)] = i.value; });
    D.querySelector('#h_type').onchange = () => { readF(); openCard(e, true); };
    D.querySelector('#hCancel').onclick = () => openCard(e);
    D.querySelector('#hSave').onclick = async () => {
      readF();
      const er = validateEntry(v);
      if (Object.keys(er).length) { openCard(e, true, er); toast('Champ obligatoire manquant'); return; }
      const b = D.querySelector('#hSave');
      b.disabled = true; b.textContent = 'Enregistrement…';
      try {
        await store.saveEntry({ ...v, dateFin: v.dateFin || v.dateDebut });
        toast('Événement modifié');
        draw();
        openCard(st.entries.find((x) => x.spId === e.spId) || v);
      } catch (x) { b.disabled = false; b.innerHTML = `${ic('check')}Enregistrer`; toast('Non enregistré : ' + x.message); }
    };
  }

  function exportCsv(rows, cols) {
    const strip = (h) => String(h ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    const cell = (s) => `"${strip(s).replace(/"/g, '""')}"`;
    const head = cols.map((c) => cell(c[0])).join(';');
    const lines = rows.map((e) => cols.map((c) => cell(c[1](e))).join(';'));
    const blob = new Blob(['﻿' + [head, ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Historique_${st.site.replace(/[^\w-]+/g, '_')}_${chip}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  draw();
}
