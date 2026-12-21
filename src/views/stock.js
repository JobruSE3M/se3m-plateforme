/* Gestion de site › Stock : articles du site (GS_Stock), entrée / sortie rapide, fiche article.
   Tout rôle ayant l'écran Stock en écriture modifie (Joe 11/12). Suppression après confirmation. */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { LISTS } from '../config.js';
import { lowStock, STOCK_CATEGORIES, STOCK_OTHER, splitCat, joinCat } from '../core/lists.js';
import { readOnly } from '../core/roles.js';

let q = '', cat = 'all', onlyLow = false;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = (s) => { const t = String(s ?? '').replace(/[\s ]/g, '').replace(',', '.'); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
const qtyTxt = (s) => `${nf(s.qty)}${s.unit ? ' ' + esc(s.unit) : ''}`;

export async function stock(ctx) {
  const { store, st, el, setSp, isCurrent, openDrawer, toast, route } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try { await store.load('stock'); setSp('ok'); }
  catch (e) {
    setSp('err');
    if (!isCurrent()) return;
    const missing = /introuvable/i.test(e.message);
    el.innerHTML = `<div class="card empty">${ic('wrench', 26)}<b>${missing ? 'Rubrique Stock pas encore activée' : 'Stock illisible'}</b>${missing ? (store.role === 'admin' ? 'Crée la liste GS_Stock depuis Gestion de site › Administration.' : 'Un administrateur doit créer la liste GS_Stock.') : esc(e.message)}</div>`;
    return;
  }
  if (!isCurrent()) return;
  const ro = readOnly(store.role, route, store.rights);
  const w = ro ? { ok: false, why: 'Lecture seule avec tes droits.' } : store.canWrite(st.site, 'stock');

  function draw() {
    const all = st.stock.filter((s) => s.site === st.site);
    const cats = [...new Set(all.map((s) => s.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    if (cat !== 'all' && !cats.includes(cat)) cat = 'all';
    const ql = norm(q);
    const list = all.filter((s) => (cat === 'all' || s.cat === cat) && (!onlyLow || lowStock(s))
      && (!ql || norm([s.article, s.ref, s.place, s.supplier].join(' ')).includes(ql)));
    const nLow = all.filter(lowStock).length;
    const pm = (s) => (w.ok ? `<span class="stk-pm"><button class="btn icon" data-d="-1" data-k="${s.spId}" title="Sortie (−1)" aria-label="Sortie">−</button><button class="btn icon" data-d="1" data-k="${s.spId}" title="Entrée (+1)" aria-label="Entrée">+</button></span>` : '');
    const tagLow = (s) => (lowStock(s) ? ' <span class="tag urg">Sous le seuil</span>' : '');
    el.innerHTML = `<div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="sq" class="hsearch" type="search" placeholder="Rechercher un article, une référence…" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
        ${cats.length ? `<select id="sc" class="pill" style="min-height:34px"><option value="all">Toutes les catégories</option>${cats.map((c) => `<option${c === cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
        <button class="btn${onlyLow ? ' pri' : ' ghost'}" id="sl" style="min-height:34px">${ic('alert')}Sous le seuil <b>${nLow}</b></button>
        <span class="sp"></span>
        <button class="btn pri" id="sAdd"${w.ok ? '' : ` disabled title="${esc(w.why)}"`}>${ic('plus')}Article</button>
      </div>
      <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${list.length} article${list.length > 1 ? 's' : ''} · ${esc(st.site)}${ro ? ' · lecture seule' : ''}</p>
      ${list.length ? `<div class="htab" style="overflow:auto"><table><thead><tr><th>Article</th><th>Référence</th><th>Catégorie</th><th>Emplacement</th><th class="num">Quantité</th><th class="num">Seuil</th><th></th></tr></thead><tbody>
      ${list.map((s) => `<tr class="ck${lowStock(s) ? ' stk-low' : ''}" data-o="${s.spId}"><td><b>${esc(s.article)}</b>${tagLow(s)}</td><td>${esc(s.ref)}</td><td>${esc(s.cat)}</td><td>${esc(s.place)}</td>
        <td class="num"><b>${qtyTxt(s)}</b></td><td class="num">${s.min == null ? '<span class="muted">—</span>' : nf(s.min)}</td><td class="num">${pm(s)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="hcards">${list.map((s) => `<div class="hcard ck${lowStock(s) ? ' stk-low' : ''}" data-o="${s.spId}"><div>${s.cat ? `<span class="tag neu">${esc(s.cat)}</span>` : ''}${tagLow(s)}</div>
        <b>${esc(s.article)}</b>${s.place ? `<small class="muted">${esc(s.place)}</small>` : ''}<div><span style="font-size:17px;font-weight:600">${qtyTxt(s)}</span>${s.min == null ? '' : `<small class="muted">&nbsp;· seuil ${nf(s.min)}</small>`}<span class="sp"></span>${pm(s)}</div></div>`).join('')}</div>`
      : `<div class="empty">${ic('wrench', 26)}<b>Aucun article</b>${all.length ? 'Rien pour ce filtre.' : 'Ajoute le premier article du stock de ce site.'}</div>`}
    </div>`;
    const sq = el.querySelector('#sq');
    sq.oninput = () => { q = sq.value; const p = sq.selectionStart; draw(); const n = el.querySelector('#sq'); n.focus(); n.setSelectionRange(p, p); };
    const sc = el.querySelector('#sc'); if (sc) sc.onchange = () => { cat = sc.value; draw(); };
    el.querySelector('#sl').onclick = () => { onlyLow = !onlyLow; draw(); };
    el.querySelector('#sAdd').onclick = () => fiche(null);
    el.querySelectorAll('[data-o]').forEach((r) => (r.onclick = (e) => { if (e.target.closest('[data-d]')) return; fiche(st.stock.find((s) => s.spId === r.dataset.o)); }));
    el.querySelectorAll('[data-d]').forEach((b) => (b.onclick = async (e) => {
      e.stopPropagation();
      const s = st.stock.find((x) => x.spId === b.dataset.k); if (!s) return;
      el.querySelectorAll('[data-d]').forEach((x) => (x.disabled = true));
      try { const r = await store.adjustStock(s, Number(b.dataset.d)); toast(`${r.article} : ${nf(r.qty)}${r.unit ? ' ' + r.unit : ''}`); }
      catch (err) { toast('Erreur : ' + err.message); }
      if (isCurrent()) draw();
    }));
  }

  function fiche(s, msg = '') {
    const isNew = !s;
    const b = s || { article: '', site: st.site, ref: '', cat: '', place: '', qty: 0, min: null, unit: 'pièce', supplier: '', note: '' };
    const dis = w.ok ? '' : ' disabled';
    const sc = splitCat(b.cat);
    const f = (id, label, v, extra = '') => `<div class="f"><label for="${id}">${label}</label><input id="${id}" value="${esc(v ?? '')}"${dis}${extra}></div>`;
    openDrawer(`<h2 style="margin:0 0 4px">${isNew ? 'Nouvel article' : esc(b.article)}</h2><p class="muted" style="margin:0 0 14px">${esc(b.site)}${b.by ? ` · modifié par ${esc(b.by)}${b.at ? ' le ' + new Date(b.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''}` : ''}</p>
      <p class="ferr" id="s_err" style="font-size:12.5px"${msg ? '' : ' hidden'}>${esc(msg)}</p>
      ${f('s_art', '<span class="req">*</span>Article', b.article)}
      ${f('s_ref', 'Référence', b.ref)}
      <div class="f"><label for="s_cat">Catégorie</label><select id="s_cat"${dis}><option value="">— choisir —</option>${STOCK_CATEGORIES.map(([l]) => `<option${l === sc.choice ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value="${STOCK_OTHER}"${sc.choice === STOCK_OTHER ? ' selected' : ''}>Autre (préciser)</option></select>
       <small class="muted" id="s_cath" style="display:block;margin-top:4px">${esc((STOCK_CATEGORIES.find(([l]) => l === sc.choice) || [])[1] || '')}</small></div>
      <div class="f" id="s_otherf"${sc.choice === STOCK_OTHER ? '' : ' hidden'}><label for="s_other"><span class="req">*</span>Préciser la catégorie</label><input id="s_other" value="${esc(sc.other)}" placeholder="ex. Pièces de portail"${dis}></div>
      ${f('s_place', 'Emplacement', b.place)}
      <div class="stk-row">${f('s_qty', 'Quantité', b.qty, ' inputmode="decimal"')}${f('s_min', 'Seuil mini', b.min, ' inputmode="decimal" placeholder="aucun"')}${f('s_unit', 'Unité', b.unit)}</div>
      ${f('s_sup', 'Fournisseur', b.supplier)}
      <div class="f"><label for="s_note">Commentaire</label><textarea id="s_note" rows="3"${dis}>${esc(b.note)}</textarea></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${w.ok ? `<button class="btn pri" id="sSave">${isNew ? 'Créer l\'article' : 'Enregistrer'}</button>` : `<span class="muted">${esc(w.why)}</span>`}
      <span class="sp"></span>${w.ok && !isNew ? `<button class="btn" id="sDel">${ic('trash')}Supprimer</button>` : ''}</div>`);
    const d = document.getElementById('drawer'), v = (id) => d.querySelector('#' + id).value.trim();
    const cs = d.querySelector('#s_cat');
    cs.onchange = () => { d.querySelector('#s_otherf').hidden = cs.value !== STOCK_OTHER; d.querySelector('#s_cath').textContent = (STOCK_CATEGORIES.find(([l]) => l === cs.value) || [])[1] || ''; };
    const err = (m) => { const e = d.querySelector('#s_err'); e.textContent = m; e.hidden = false; };
    const save = d.querySelector('#sSave');
    if (save) save.onclick = async () => {
      const qty = num(v('s_qty')), min = num(v('s_min'));
      const next = { ...b, article: v('s_art'), ref: v('s_ref'), cat: joinCat(v('s_cat'), v('s_other')), place: v('s_place'), qty: qty ?? 0, min, unit: v('s_unit'), supplier: v('s_sup'), note: d.querySelector('#s_note').value.trim() };
      if (!next.article) return err("Saisis le nom de l'article.");
      if (v('s_cat') === STOCK_OTHER && !v('s_other')) return err('Précise la catégorie « Autre ».');
      if (Number.isNaN(qty) || Number.isNaN(min)) return err('Quantité et seuil : nombres positifs uniquement.');
      if (isNew && st.stock.some((x) => x.site === st.site && norm(x.article) === norm(next.article) && norm(x.ref) === norm(next.ref))) return err('Cet article existe déjà sur ce site.');
      save.disabled = true;
      try { await store.saveStock(next, isNew ? null : b); d.classList.remove('open'); toast(isNew ? 'Article créé' : 'Article enregistré'); if (isCurrent()) draw(); }
      catch (x) { save.disabled = false; err('Erreur : ' + x.message); }
    };
    const del = d.querySelector('#sDel');
    if (del) del.onclick = async () => {
      if (!window.confirm(`Supprimer « ${b.article} » du stock de ${b.site} ?\n\nLa ligne va dans la corbeille SharePoint.`)) return;
      try { await store.deleteStock(b, { confirmed: true }); d.classList.remove('open'); toast('Article supprimé'); if (isCurrent()) draw(); }
      catch (x) { err('Erreur : ' + x.message); }
    };
  }

  draw();
}
