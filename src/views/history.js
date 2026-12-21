/* Données › Historique des données (lot 3a) : événements GS_Entries du site actif.
   Puces par type, recherche, année, colonnes selon le type, fiche + modification dans le tiroir, export Excel (CSV). */
import { esc, frDate, safeUrl, toast as toastFn } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { meterGrid } from './meter-grid.js';
import { cfApply, cfRow, cfBind, cfActive } from '../ui/colfilter.js';
import { readOnly } from '../core/roles.js';
import { TIME_FIELD, parseHours } from '../core/gmao.js';
import { EVENT_TYPES, EVENT_FIELDS, hhmmDiff, validateEntry, DEVIS_TYPES, devisState, suggestDevisType, isoLocal } from '../core/lists.js';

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
  avis: ['Avis', (e) => (safeUrl(e.lienAvis) ? `<a href="${esc(safeUrl(e.lienAvis))}" target="_blank" rel="noopener" class="tag okk">Avis</a>` : e.avisRecu === 'Oui' ? '<span class="tag okk">Reçu</span>' : '<span class="tag wip">Manquant</span>'), '', true],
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
const CF = {}; /* filtres par colonne, par puce */
const cfOf = (k) => (CF[k] = CF[k] || {});
const CFCLEAR = (f) => (cfActive(f) ? ' · <a href="#" data-cfclear style="color:var(--pri)">Effacer les filtres de colonnes</a>' : '');
let year = 'all';
let q = '';
let editing = null;
let onlyTodo = false;
let noLoc = false; // filtre « Sans localisation »
const dvPending = new Map(); // spId -> type choisi (non enregistré)
const eur = (n) => Math.round(n).toLocaleString('fr-FR') + ' €'; // copie de l'événement en cours de modification

export async function history(ctx) {
  const { store, st, el, setSp, isCurrent, route, openDrawer } = ctx;
  const toast = ctx.toast || toastFn;
  if (st.search) { q = st.search; st.search = ''; }
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  const entriesP = store.load('entries');
  const gmaoKey = { di: 'gmaoCorr', pv: 'gmaoPrev' }[chip];
  if (gmaoKey && !st[gmaoKey]) { store.loadSite(gmaoKey, st.site); store.load(gmaoKey).catch(() => {}); } // en même temps que les événements ; l'erreur est montrée par drawGmao
  await entriesP;
  setSp('ok');
  if (!isCurrent()) return;
  const ro = readOnly(store.role, route, store.rights) && store.role !== 'admin';

  const mine = () => st.entries.filter((e) => e.client === st.site);
  const match = (e) => {
    if (TYPE_KEY[chip] && e.type !== TYPE_KEY[chip]) return false;
    if (year !== 'all' && !e.dateDebut.startsWith(year)) return false;
    if (noLoc && String(e.localisation || '').trim()) return false;
    if (!q) return true;
    const t = [e.localisation, e.operations, e.actions, e.commentaire, e.societe, e.lot, e.intervenant, e.cri, e.type].join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => t.includes(w));
  };


  /* Puces DI correctif / Préventif : exports NouvelAtrium (GS_Gmao_Corr / GS_Gmao_Prev), lecture seule.
     Rattachement au site par le code en fin d'« Ensemble immobilier » (ex. 9516), sinon par le nom. */
  const GM = {
    di: { key: 'gmaoCorr', date: (f) => String(f.CreeLe || '').slice(0, 10), cols: [['Créé le', (f) => frDate(String(f.CreeLe || '').slice(0, 10)), 'num'], ['N°', (f) => esc(f.Title)], ['Catégorie', (f) => esc(f.CategorieMotif)], ['Motif', (f) => esc(f.Motif), 'ell'], ['Localisation', (f) => esc(f.Localisation), 'ell'], ['État', (f) => esc(f.Etat)], ['Durée (h)', (f) => esc(f.DureeInterventionEffective ?? ''), 'num', 'di']], txt: (f) => [f.Title, f.CategorieMotif, f.Motif, f.Localisation, f.Etat, f.Description] },
    pv: { key: 'gmaoPrev', date: (f) => { const m = /(\d{1,2})\D+(\d{4})/.exec(f.Semaine || ''); return m ? `${m[2]}-S${m[1].padStart(2, '0')}` : String(f.DateRealisation || '').slice(0, 10); }, cols: [['Semaine', (f) => esc(f.Semaine), 'num'], ['Gamme', (f) => esc(f.NomGamme), 'ell'], ['Équipement', (f) => esc(f.LibelleEquipement || f.CodeEquipement), 'ell'], ['Localisation', (f) => esc(f.Localisation), 'ell'], ['État', (f) => esc(f.Etat)], ['Temps réel (h)', (f) => esc(f.TempsReel ?? ''), 'num', 'oep'], ['Réalisé le', (f) => frDate(String(f.DateRealisation || '').slice(0, 10)), 'num']], txt: (f) => [f.Title, f.NomGamme, f.LibelleEquipement, f.CodeEquipement, f.Localisation, f.Etat, f.Mainteneurs] },
  };
  // regex du code site compilée une fois par site (au lieu d'une par ligne : des milliers de lignes de préventif)
  let smKey = null, smRe = null;
  const siteMatch = (v) => { const s = String(v || '').trim(); if (!s) return false; if (smKey !== st.site) { smKey = st.site; const c = (/(\d{3,6})\s*$/.exec(st.site) || [])[1]; smRe = c ? new RegExp('\\b' + c + '\\s*$') : null; } return smRe ? smRe.test(s) : s.toLowerCase() === String(st.site).toLowerCase(); };
  // lignes du site, triées : gardées tant que la liste et le site ne changent pas (passage d'un onglet à l'autre instantané)
  const memo = {};
  const siteRows = (G) => { const src = st[G.key] || ofSite[G.key].rows, m = memo[G.key]; if (m && m.src === src && m.site === st.site) return m.rows; const rows = src.filter((f) => siteMatch(f.EnsembleImmobilier)).map((r) => [G.date(r), r]).sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)).map((x) => x[1]); memo[G.key] = { src, site: st.site, rows, years: [...new Set(rows.map((r) => G.date(r).slice(0, 4)).filter(Boolean))].sort().reverse(), byId: new Map(rows.map((r) => [String(r.spId), r])) }; return rows; };
  // texte de recherche d'une ligne : préparé une seule fois
  const texts = new WeakMap();
  const textOf = (G, r) => { let t = texts.get(r); if (t === undefined) { t = G.txt(r).join(' ').toLowerCase(); texts.set(r, t); } return t; };
  // lignes du site ouvert, montrées en attendant celles de tous les sites
  const ofSite = {};
  const shownNow = (G) => isCurrent() && GM[chip] === G;
  const sameRows = (a, b) => a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
  async function drawGmao() {
    const G = GM[chip], site = st.site;
    if (!st[G.key] && !(ofSite[G.key] && ofSite[G.key].site === site)) {
      el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
      setSp('load');
      try {
        const full = store.load(G.key).then(() => null);
        full.catch(() => {});
        const rows = await Promise.race([full, store.loadSite(G.key, site).then((r) => (r.length ? r : full))]);
        if (rows && !st[G.key]) {
          ofSite[G.key] = { site, rows };
          // tous les sites sont arrivés : on ne redessine que si ce site a d'autres lignes, et jamais pendant une saisie
          full.then(() => {
            if (!shownNow(G) || st.site !== site) return;
            const before = memo[G.key] && memo[G.key].rows, typing = el.contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName);
            if (before && !typing && !sameRows(before, siteRows(G))) drawGmao();
          }, () => {});
        }
        if (!shownNow(G)) return;
        setSp('ok');
      } catch (x) { if (!shownNow(G)) return; setSp('err'); el.innerHTML = `<div class="card empty"><b>Liste illisible</b>${esc(x.message)}</div>`; return; }
    }
    const all = siteRows(G), { years, byId } = memo[G.key];
    if (year !== 'all' && !years.includes(year)) year = 'all';
    const ws = q.toLowerCase().split(/\s+/).filter(Boolean);
    let rows = year === 'all' && !ws.length ? all : all.filter((x) => (year === 'all' || G.date(x).startsWith(year)) && (!ws.length || ws.every((w) => textOf(G, x).includes(w))));
    const f = cfOf(chip), getters = G.cols.map((c) => c[1]), rows0 = rows;
    rows = cfApply(rows0, getters, f);
    const shown = rows.slice(0, 500);
    // admin : la colonne du temps (4e élément = type GMAO) devient une case de saisie ; filtres et export gardent la valeur simple
    const canTime = store.canWriteGmao().ok && store.canWrite(st.site).ok;
    const cell = (c, f) => (canTime && c[3] ? `<input class="locin" data-time="${esc(f.spId)}" data-kind="${c[3]}" value="${esc(f[TIME_FIELD[c[3]]] ?? '')}" placeholder="—" aria-label="${c[0]}" style="width:80px;min-width:0;text-align:right">` : c[1](f));
    el.innerHTML = `
    <div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="chips" style="display:flex;gap:6px;overflow:auto;max-width:100%">
          ${[['all', 'Tous les événements'], ['fm', 'Faits marquants'], ['in', 'Informations'], ['as', 'Astreintes'], ['st', 'Sous-traitants'], ['dv', 'Devis'], ['cp', 'Compteurs'], ['di', 'DI correctif'], ['pv', 'Préventif']].map(([k, l]) => `<button class="btn${k === chip ? ' pri' : ' ghost'}" data-c="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l}${k === chip ? ` <b>${all.length}</b>` : ''}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
          <input id="hq" class="hsearch" type="search" placeholder="Rechercher (n°, motif, localisation, état…)" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
          <select id="hy" class="pill" style="min-height:34px"><option value="all">Toutes les années</option>${years.map((y) => `<option${y === year ? ' selected' : ''}>${y}</option>`).join('')}</select>
          <button class="btn" id="hx">${ic('down')}Exporter</button>
        </div>
      </div>
      <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${rows.length} ligne${rows.length > 1 ? 's' : ''}${rows.length > 500 ? ' (500 premières affichées, tout dans l\'export)' : ''} · ${esc(st.site)} · export NouvelAtrium (Données › Envoi GMAO), ${canTime ? 'temps modifiable (ex. 1:30 ou 1,5)' : 'lecture seule'}${CFCLEAR(f)}.</p>
      ${rows0.length ? `<div style="overflow:auto"><table><thead><tr>${G.cols.map((c) => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr>${cfRow(rows0, getters, f, chip)}</thead><tbody>${shown.map((f) => `<tr>${G.cols.map((c) => `<td class="${c[2] || ''}">${cell(c, f)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        : `<div class="empty">${ic('list', 26)}<b>Aucune ligne</b>${all.length ? 'Rien pour ce filtre.' : "Aucune ligne de ce site dans l'export NouvelAtrium. Vérifie que le nom du site finit par le même code que l'« Ensemble immobilier » (ex. … - 9516), puis passe par Données › Envoi GMAO."}</div>`}
    </div>`;
    el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { chip = b.dataset.c; draw(); }));
    const hq = el.querySelector('#hq');
    hq.oninput = () => { q = hq.value; const pos = hq.selectionStart; draw(); const n = el.querySelector('#hq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
    el.querySelector('#hy').onchange = (e) => { year = e.target.value; draw(); };
    el.querySelector('#hx').onclick = () => exportCsv(rows, G.cols);
    el.querySelectorAll('[data-time]').forEach((i) => {
      const row = byId.get(i.dataset.time), kind = i.dataset.kind;
      const current = () => String(row[TIME_FIELD[kind]] ?? '');
      i.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); i.blur(); } if (ev.key === 'Escape') { i.value = current(); i.blur(); } };
      i.onchange = async () => {
        const v = parseHours(i.value);
        if (v === undefined) { toast('Temps illisible : écris 1:30 ou 1,5'); i.value = current(); return; }
        if (String(v ?? '') === current()) { i.value = current(); return; }
        i.disabled = true; setSp('load');
        try { await store.saveGmaoTime(kind, row, v, st.site); setSp('ok'); i.value = current(); i.classList.add('saved'); toast('Temps enregistré'); }
        catch (x) { setSp('err'); i.value = current(); toast(x.message || 'Échec de l\'enregistrement'); }
        i.disabled = false;
      };
    });
    cfBind(el, f, draw);
  }

  const devisOf = () => (st.devis || []).filter((d) => d.site === st.site);

  function draw() {
    if (chip === 'dv') return drawDevis();
    if (chip === 'cp') return drawMeters();
    if (chip === 'di' || chip === 'pv') return drawGmao();
    const all = mine();
    const years = [...new Set(all.map((e) => e.dateDebut.slice(0, 4)).filter(Boolean))].sort().reverse();
    if (year !== 'all' && !years.includes(year)) year = 'all';
    const rows0 = all.filter(match);
    const cnt = (k) => all.filter((e) => (!TYPE_KEY[k] || e.type === TYPE_KEY[k]) && (year === 'all' || e.dateDebut.startsWith(year))).length;
    const canLoc = store.canWrite(st.site).ok && !ro;
    const nNoLoc = all.filter((e) => (!TYPE_KEY[chip] || e.type === TYPE_KEY[chip]) && (year === 'all' || e.dateDebut.startsWith(year)) && !String(e.localisation || '').trim()).length;
    const f = cfOf(chip), colsF = COLS[chip].map((k) => C[k]), rows = cfApply(rows0, colsF.map((c) => c[1]), f);
    const cols = COLS[chip].map((k) => (k === 'loc' && canLoc ? ['Localisation', (e) => `<input class="locin" data-loc="${esc(e.spId)}" value="${esc(e.localisation)}" placeholder="Ajouter…" aria-label="Localisation">`, 'locc'] : C[k]));
    el.innerHTML = `
    <div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="chips" style="display:flex;gap:6px;overflow:auto;max-width:100%">
          ${[['all', 'Tous les événements'], ['fm', 'Faits marquants'], ['in', 'Informations'], ['as', 'Astreintes'], ['st', 'Sous-traitants']]
            .map(([k, l]) => `<button class="btn${k === chip ? ' pri' : ' ghost'}" data-c="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l}${k === chip ? ` <b>${cnt(k)}</b>` : ''}</button>`).join('')}
          <button class="btn${chip === 'dv' ? ' pri' : ' ghost'}" data-c="dv" style="min-height:32px;padding:0 10px;white-space:nowrap">Devis${chip === 'dv' && st.devis && st.devis.length ? ` <b>${devisOf().length}</b>` : ''}</button>
          <button class="btn${chip === 'cp' ? ' pri' : ' ghost'}" data-c="cp" style="min-height:32px;padding:0 10px;white-space:nowrap">Compteurs</button>
          ${[['di', 'DI correctif'], ['pv', 'Préventif']].map(([k, l]) => `<button class="btn ghost" data-c="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
        <input id="hq" class="hsearch" type="search" placeholder="Rechercher (localisation, texte, société…)" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
        <select id="hy" class="pill" style="min-height:34px"><option value="all">Toutes les années</option>${years.map((y) => `<option${y === year ? ' selected' : ''}>${y}</option>`).join('')}</select>
        <button class="btn${noLoc ? ' pri' : ' ghost'}" id="hnl" title="Événements sans localisation" style="min-height:34px">Sans localisation <b>${nNoLoc}</b></button>
        <button class="btn" id="hx" title="Export Excel (CSV)">${ic('down')}Exporter</button></div>
      </div>
      <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${rows.length} événement${rows.length > 1 ? 's' : ''} · ${esc(st.site)}${CFCLEAR(f)}</p>
      ${rows0.length ? `<div class="htab" style="overflow:auto"><table><thead><tr>${cols.map((c) => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr>${cfRow(rows0, colsF.map((c) => c[1]), f, chip)}</thead><tbody>
        ${rows.map((e) => `<tr class="ck" data-id="${esc(e.spId)}">${cols.map((c) => `<td class="${c[2] || ''}">${c[1](e) || '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="hcards">${rows.map((e) => `<div class="hcard ck" data-id="${esc(e.spId)}"><div><span class="tag ${TCLS[e.type] || ''}">${esc(e.type)}</span><span class="sp"></span><small class="muted">${frDate(e.dateDebut)}</small></div><b>${esc(e.operations || '—')}</b><small class="muted">${esc([e.localisation, e.societe].filter(Boolean).join(' · '))}</small></div>`).join('')}</div>`
        : `<div class="empty">${ic('list', 26)}<b>Aucun événement</b>${q ? 'Aucun résultat pour cette recherche.' : 'Rien de saisi pour ce filtre.'}</div>`}
    </div>`;

    el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { chip = b.dataset.c; draw(); }));
    const hq = el.querySelector('#hq');
    hq.oninput = () => { q = hq.value; const pos = hq.selectionStart; draw(); const n = el.querySelector('#hq'); n.focus(); n.setSelectionRange(pos, pos); };
    el.querySelector('#hy').onchange = (e) => { year = e.target.value; draw(); };
    el.querySelector('#hx').onclick = () => exportCsv(rows, COLS[chip].map((k) => C[k]));
    el.querySelector('#hnl').onclick = () => { noLoc = !noLoc; draw(); };
    cfBind(el, f, draw);
    el.querySelectorAll('[data-loc]').forEach((i) => {
      i.onclick = (ev) => ev.stopPropagation();
      i.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); i.blur(); } if (ev.key === 'Escape') { const e = all.find((x) => String(x.spId) === i.dataset.loc); i.value = e.localisation || ''; i.blur(); } };
      i.onchange = async () => {
        const e = all.find((x) => String(x.spId) === i.dataset.loc);
        const v = i.value.trim();
        if (!e || v === (e.localisation || '')) return;
        i.disabled = true; setSp('load');
        const was = String(e.localisation || '').trim();
        try { await store.updateEntry(e, { localisation: v }); setSp('ok'); const nb = el.querySelector('#hnl b'); if (nb && !was !== !v) nb.textContent = String(Math.max(0, Number(nb.textContent) + (v ? -1 : 1))); i.classList.add('saved'); toast('Localisation enregistrée'); }
        catch (x) { setSp('err'); i.value = e.localisation || ''; toast(x.message || 'Échec de l\'enregistrement'); }
        i.disabled = false;
      };
    });
    el.querySelectorAll('[data-id]').forEach((r) => (r.onclick = () => openCard(all.find((e) => String(e.spId) === r.dataset.id))));
  }

  /* Puce Compteurs : tableau compteurs × mois modifiable */
  function drawMeters() {
    const chipsHtml = `<div class="chips" style="display:flex;gap:6px;overflow:auto;max-width:100%">${[['all', 'Tous les événements'], ['fm', 'Faits marquants'], ['in', 'Informations'], ['as', 'Astreintes'], ['st', 'Sous-traitants'], ['dv', 'Devis'], ['cp', 'Compteurs'], ['di', 'DI correctif'], ['pv', 'Préventif']].map(([k, l]) => `<button class="btn${k === chip ? ' pri' : ' ghost'}" data-c="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l}</button>`).join('')}</div>`;
    return meterGrid({ store, st, el, setSp, toast, isAdmin: store.role === 'admin' && !ro, chipsHtml, onRedraw: draw }).then(() => {
      el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { chip = b.dataset.c; draw(); }));
    });
  }

  /* Puce Devis : indicateurs, Type devis modifiable dans la cellule (+ suggestion), barre d'enregistrement */
  async function drawDevis() {
    if (!st.devis) {
      el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
      setSp('load');
      try { await store.load('devis'); setSp('ok'); } catch (x) { setSp('err'); el.innerHTML = `<div class="card empty"><b>GS_Devis illisible</b>${esc(x.message)}</div>`; return; }
      if (!isCurrent()) return;
    }
    const all = devisOf();
    const years = [...new Set(all.map((d) => d.date.slice(0, 4)).filter(Boolean))].sort().reverse();
    if (year !== 'all' && !years.includes(year)) year = 'all';
    const typeOf = (d) => (dvPending.has(d.spId) ? dvPending.get(d.spId) : d.type);
    const inYear = all.filter((d) => year === 'all' || d.date.startsWith(year));
    const sum = (f) => inYear.filter(f).reduce((a, d) => a + d.ht, 0);
    const won = sum((d) => ['acc', 'fac'].includes(devisState(d.statut)));
    const wait = sum((d) => devisState(d.statut) === 'att');
    const decided = inYear.filter((d) => ['acc', 'fac', 'ref'].includes(devisState(d.statut)));
    const rate = decided.length ? Math.round((100 * decided.filter((d) => devisState(d.statut) !== 'ref').length) / decided.length) : null;
    const todo = inYear.filter((d) => !typeOf(d) && suggestDevisType(d.objet).type !== '');
    const ql = q.toLowerCase();
    const rows0 = inYear.filter((d) => (!onlyTodo || todo.includes(d)) && (!ql || [d.numero, d.objet, d.statut, typeOf(d)].join(' ').toLowerCase().includes(ql)));
    const f = cfOf('dv'), dvG = [(d) => frDate(d.date), (d) => d.numero, (d) => d.objet, (d) => d.statut, (d) => eur(d.ht), (d) => typeOf(d)];
    const rows = cfApply(rows0, dvG, f);
    const w = store.canWrite(st.site);
    const can = w.ok && !ro;
    const stTag = (d) => { const k = devisState(d.statut); return `<span class="tag ${k === 'fac' || k === 'acc' ? 'okk' : k === 'ref' ? 'neu' : 'wip'}">${esc(d.statut || '—')}</span>`; };
    const cellType = (d) => {
      const t = typeOf(d), sg = suggestDevisType(d.objet);
      if (!can) return t ? esc(t) : '<span class="tag urg">À classer</span>';
      return `<div style="display:flex;gap:6px;align-items:center"><select data-dv="${esc(d.spId)}" class="${t ? '' : 'err'}" style="min-height:30px;max-width:150px"><option value="">${t ? '(vide)' : 'À classer'}</option>${DEVIS_TYPES.map((x) => `<option${x === t ? ' selected' : ''}>${x}</option>`).join('')}</select>
        ${!t && sg.type ? `<button class="btn ghost" data-sg="${esc(d.spId)}" title="Suggestion : ${esc(sg.why)}" style="min-height:30px;padding:0 8px;font-size:12px">→ ${esc(sg.type)}</button>` : ''}</div>`;
    };
    el.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Accepté + facturé</small><b>${eur(won)}</b></div>
      <div class="stat"><small>En attente client</small><b>${eur(wait)}</b></div>
      <div class="stat"><small>Taux de transformation</small><b>${rate === null ? '—' : rate + ' %'}</b></div>
      <div class="stat" data-todo><small>Type à classer</small><b${todo.length ? ' style="color:var(--danger)"' : ''}>${todo.length}</b></div>
    </div>
    <div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="chips" style="display:flex;gap:6px;overflow:auto;max-width:100%">
          ${[['all', 'Tous les événements'], ['fm', 'Faits marquants'], ['in', 'Informations'], ['as', 'Astreintes'], ['st', 'Sous-traitants'], ['dv', 'Devis'], ['cp', 'Compteurs'], ['di', 'DI correctif'], ['pv', 'Préventif']].map(([k, l]) => `<button class="btn${k === chip ? ' pri' : ' ghost'}" data-c="${k}" style="min-height:32px;padding:0 10px;white-space:nowrap">${l}${k === 'dv' ? ` <b>${all.length}</b>` : ''}</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
          <input id="hq" class="hsearch" type="search" placeholder="Rechercher (n°, objet, statut…)" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
          <select id="hy" class="pill" style="min-height:34px"><option value="all">Toutes les années</option>${years.map((y) => `<option${y === year ? ' selected' : ''}>${y}</option>`).join('')}</select>
          <label class="muted" style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="checkbox" id="onlyTodo"${onlyTodo ? ' checked' : ''} style="accent-color:var(--pri)"> Seulement à classer</label>
          <button class="btn" id="hx">${ic('down')}Exporter</button>
        </div>
      </div>
      <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${rows.length} devis · ${esc(st.site)}${can ? '' : ' · ' + esc(ro ? 'lecture seule' : w.why)}${CFCLEAR(f)}. Les devis P2 restent sans type (non affichés dans les rapports).</p>
      ${rows0.length ? `<div style="overflow:auto"><table><thead><tr><th class="num">Date</th><th>Numéro</th><th>Objet</th><th>Statut</th><th class="num">Montant HT</th><th>Type devis</th></tr>${cfRow(rows0, dvG, f, 'dv')}</thead><tbody>
        ${rows.map((d) => `<tr class="${dvPending.has(d.spId) ? 'new' : ''}"><td class="num">${frDate(d.date)}</td><td>${esc(d.numero)}</td><td style="white-space:normal;min-width:280px">${esc(d.objet)}</td><td>${stTag(d)}</td><td class="num">${eur(d.ht)}</td><td>${cellType(d)}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="empty">${ic('list', 26)}<b>Aucun devis</b>${all.length ? 'Rien pour ce filtre.' : "Aucun devis pour ce site dans GS_Devis (champ Site). Passe par Envoi GMAO pour charger l'export Sellsy."}</div>`}
    </div>
    ${dvPending.size ? `<div class="savebar"><b>${dvPending.size} modification${dvPending.size > 1 ? 's' : ''}</b><span class="sp"></span><button class="btn" id="dvUndo">Annuler</button><button class="btn pri" id="dvSave">${ic('check')}Enregistrer dans SharePoint</button></div>` : ''}`;

    el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { chip = b.dataset.c; draw(); }));
    const hq = el.querySelector('#hq');
    hq.oninput = () => { q = hq.value; const pos = hq.selectionStart; draw(); const n = el.querySelector('#hq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
    el.querySelector('#hy').onchange = (e) => { year = e.target.value; draw(); };
    el.querySelector('#onlyTodo').onchange = (e) => { onlyTodo = e.target.checked; draw(); };
    const tdo = el.querySelector('[data-todo]'); if (tdo) tdo.onclick = () => { onlyTodo = true; draw(); };
    const find = (id) => all.find((d) => String(d.spId) === id);
    cfBind(el, f, draw);
    const set = (d, t) => { if ((t || '') === (d.type || '')) dvPending.delete(d.spId); else dvPending.set(d.spId, t); draw(); };
    el.querySelectorAll('[data-dv]').forEach((x) => (x.onchange = () => set(find(x.dataset.dv), x.value)));
    el.querySelectorAll('[data-sg]').forEach((x) => (x.onclick = () => { const d = find(x.dataset.sg); set(d, suggestDevisType(d.objet).type); }));
    el.querySelector('#hx').onclick = () => exportCsv(rows, [['Date', (d) => frDate(d.date)], ['Numéro', (d) => d.numero], ['Objet', (d) => d.objet], ['Statut', (d) => d.statut], ['Montant HT', (d) => String(d.ht).replace('.', ',')], ['Type devis', (d) => typeOf(d)]]);
    const u = el.querySelector('#dvUndo'); if (u) u.onclick = () => { dvPending.clear(); draw(); };
    const sv = el.querySelector('#dvSave');
    if (sv) sv.onclick = async () => {
      sv.disabled = true; sv.textContent = 'Enregistrement…';
      const ch = [...dvPending].map(([id, type]) => ({ devis: find(String(id)) || (st.devis || []).find((d) => d.spId === id), type })).filter((c) => c.devis);
      try {
        const done = await store.saveDevisTypes(ch);
        done.forEach((d) => dvPending.delete(d.spId));
        toast(`${done.length} devis enregistré${done.length > 1 ? 's' : ''}`);
      } catch (x) {
        ch.forEach((c) => { if ((c.devis.type || '') === (c.type || '')) dvPending.delete(c.devis.spId); });
        toast('Arrêté : ' + x.message + ' (les devis déjà enregistrés le restent)');
      }
      draw();
    };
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
        ${e.lienAvis ? `<dt>Preuve</dt><dd>${safeUrl(e.lienAvis) ? `<a href="${esc(safeUrl(e.lienAvis))}" target="_blank" rel="noopener">Ouvrir l'avis</a>` : esc(e.lienAvis)}</dd>` : ''}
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
      const er = validateEntry(v, false);
      if (Object.keys(er).length) { openCard(e, true, er); toast('Champ obligatoire manquant'); return; }
      const b = D.querySelector('#hSave');
      b.disabled = true; b.textContent = 'Enregistrement…';
      try {
        await store.saveEntry({ ...v, dateFin: v.dateFin || v.dateDebut }, e);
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
    a.download = `Historique_${st.site.replace(/[^\w-]+/g, '_')}_${chip}_${isoLocal()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  draw();
}
