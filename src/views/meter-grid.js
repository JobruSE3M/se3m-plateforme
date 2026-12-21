/* Historique › puce Compteurs : tableau compteurs × mois, index modifiables dans les cases (comme Excel).
   Les cases changées s'enregistrent ensemble (barre du bas), une ligne GS_Readings par case (création ou mise à jour). */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { ENERGY_TYPES, ENERGY_LABEL, batsOf, inBat, NO_BAT, energyIndex, indexOf, lastPeriods, periodOf, addMonths } from '../core/meters.js';
import { hn } from '../core/meter-import.js';

const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const G = { energy: 'all', bat: 'all', end: null, n: 12, q: '' };
const pending = new Map(); // meterId|period -> texte saisi
const num = (s) => { const t = String(s == null ? '' : s).replace(/[\s  ]/g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };

export async function meterGrid({ store, st, el, setSp, toast, isAdmin, chipsHtml, onRedraw }) {
  if (!st.meters || !st.readings) {
    el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
    setSp('load');
    try { await Promise.all([store.load('meters'), store.load('readings')]); setSp('ok'); }
    catch (e) { setSp('err'); el.innerHTML = `<div class="card empty"><b>Compteurs illisibles</b>${esc(e.message)}</div>`; return; }
  }
  const siteM = st.meters.filter((m) => m.clientId === st.site);
  const bats = batsOf(siteM);
  if (G.bat !== 'all' && G.bat !== NO_BAT && !bats.includes(G.bat)) G.bat = 'all';
  const ens = ENERGY_TYPES.filter((e) => siteM.some((m) => m.energyType === e));
  const ids = new Set(siteM.map((m) => m.id));
  if (!G.end) { const ps = st.readings.filter((r) => ids.has(r.meterId)).map((r) => r.period).sort(); G.end = ps.length ? ps[ps.length - 1] : periodOf(new Date()); }
  const P = lastPeriods(G.end, G.n);
  const ql = hn(G.q);
  const list = siteM.filter((m) => inBat(m, G.bat) && (G.energy === 'all' || m.energyType === G.energy) && (!ql || hn(m.name).includes(ql)))
    .sort((a, b) => (a.energyType || '').localeCompare(b.energyType || '') || a.name.localeCompare(b.name, 'fr'));
  const X = energyIndex({ meters: siteM, readings: st.readings });
  const can = isAdmin && store.canWrite(st.site).ok;
  const cell = (m, p) => {
    const k = m.id + '|' + p, v = indexOf(X, m.id, p);
    const shown = pending.has(k) ? pending.get(k) : v == null ? '' : String(v);
    // contrôle : index plus bas que le mois d'avant (hors décroissant)
    const prevK = m.id + '|' + addMonths(p, -1);
    const prev = pending.has(prevK) ? num(pending.get(prevK)) : indexOf(X, m.id, addMonths(p, -1));
    const cur = num(shown);
    const bad = cur != null && prev != null && !m.isDecreasing && cur < prev;
    const cls = `mg-c${pending.has(k) ? ' chg' : ''}${bad ? ' bad' : ''}`;
    return can ? `<td class="num"><input class="${cls}" data-mg="${esc(k)}" value="${esc(shown)}" inputmode="decimal" aria-label="${esc(m.name)} ${MC[+p.slice(5, 7) - 1]} ${p.slice(0, 4)}"${bad ? ' title="Index plus bas que le mois précédent"' : ''}></td>`
      : `<td class="num${bad ? ' ferr' : ''}">${v == null ? '<span class="muted">—</span>' : nf(v)}</td>`;
  };
  el.innerHTML = `<div class="card" style="padding:0">
    <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      ${chipsHtml}
      <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
        <input id="gq" class="hsearch" type="search" placeholder="Rechercher un compteur" value="${esc(G.q)}" style="flex:1 1 200px;max-width:320px">
        <select id="ge" class="pill" style="min-height:34px"><option value="all">Toutes énergies</option>${ens.map((e) => `<option value="${esc(e)}"${e === G.energy ? ' selected' : ''}>${esc(ENERGY_LABEL[e] || e)}</option>`).join('')}</select>
        ${bats.length ? `<select id="gb" class="pill" style="min-height:34px"><option value="all">Tous les bâtiments</option>${bats.map((b) => `<option${b === G.bat ? ' selected' : ''}>${esc(b)}</option>`).join('')}<option value="${NO_BAT}"${G.bat === NO_BAT ? ' selected' : ''}>Sans bâtiment</option></select>` : ''}
        <span class="muted" style="font-size:12.5px">Fin</span><input type="month" id="gm" value="${G.end.slice(0, 7)}" class="hsearch" style="width:auto">
        <select id="gn" class="pill" style="min-height:34px">${[6, 12, 24].map((n) => `<option value="${n}"${n === G.n ? ' selected' : ''}>${n} mois</option>`).join('')}</select>
      </div>
    </div>
    <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${list.length} compteur(s) · ${esc(st.site)}${can ? ' · clique dans une case pour corriger un index, Entrée pour passer à la ligne suivante' : ''}</p>
    ${list.length ? `<div class="mg-wrap"><table class="mg"><thead><tr><th class="mg-n">Compteur</th>${P.map((p) => `<th class="num">${MC[+p.slice(5, 7) - 1]}<br><small class="muted">${p.slice(0, 4)}</small></th>`).join('')}</tr></thead>
      <tbody>${list.map((m) => `<tr><td class="mg-n"><b title="${esc(m.name)}">${esc(G.bat !== 'all' && G.bat !== NO_BAT && m.name.startsWith(G.bat + ' – ') ? m.name.slice(G.bat.length + 3) : m.name)}</b><br><small class="muted">${esc(ENERGY_LABEL[m.energyType] || m.energyType)} · ${esc(m.unit)}</small></td>${P.map((p) => cell(m, p)).join('')}</tr>`).join('')}</tbody></table></div>`
    : `<div class="empty">${ic('zap', 26)}<b>Aucun compteur</b>${siteM.length ? 'Rien pour ce filtre.' : 'Importe un historique : Données › Import compteurs.'}</div>`}
    <div id="gBar"></div>
  </div>`;

  const redraw = () => onRedraw();
  const gq = el.querySelector('#gq');
  gq.oninput = () => { G.q = gq.value; const pos = gq.selectionStart; redraw(); const n = el.querySelector('#gq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  el.querySelector('#ge').onchange = (e) => { G.energy = e.target.value; redraw(); };
  if (el.querySelector('#gb')) el.querySelector('#gb').onchange = (e) => { G.bat = e.target.value; redraw(); };
  el.querySelector('#gm').onchange = (e) => { if (e.target.value) { G.end = e.target.value + '-01'; redraw(); } };
  el.querySelector('#gn').onchange = (e) => { G.n = +e.target.value; redraw(); };
  const badOf = (inp) => {
    const [mid, p] = inp.dataset.mg.split('|');
    const m = siteM.find((x) => x.id === mid);
    const pk = mid + '|' + addMonths(p, -1);
    const prev = pending.has(pk) ? num(pending.get(pk)) : indexOf(X, mid, addMonths(p, -1));
    const cur = num(inp.value);
    return cur != null && prev != null && !(m && m.isDecreasing) && cur < prev;
  };
  // saisies du site affiché seulement ; celles d'un autre site attendent qu'on y revienne
  const mine = () => [...pending.entries()].filter(([k]) => ids.has(k.split('|')[0]));
  function bar() {
    const n = mine().length;
    const box = el.querySelector('#gBar'); if (!box) return;
    box.innerHTML = n && can ? `<div class="savebar" style="margin:12px"><b>${n} index modifié${n > 1 ? 's' : ''}</b><span class="sp"></span><button class="btn" id="gUndo">Annuler</button><button class="btn pri" id="gSave">${ic('check')}Enregistrer</button></div>` : '';
    wireBar();
  }
  el.querySelectorAll('[data-mg]').forEach((i) => {
    i.onchange = () => {
      const k = i.dataset.mg, [mid, p] = k.split('|'), v = indexOf(X, mid, p);
      const t = i.value.trim();
      if (t === (v == null ? '' : String(v))) pending.delete(k); else pending.set(k, t);
      i.classList.toggle('chg', pending.has(k));
      i.classList.toggle('bad', badOf(i));
      const nx = i.closest('td').nextElementSibling; const ni = nx && nx.querySelector('input'); if (ni) ni.classList.toggle('bad', badOf(ni));
      bar();
    };
    i.onkeydown = (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const td = i.closest('td'), idx = [...td.parentNode.children].indexOf(td);
      const row = td.parentNode.nextElementSibling;
      const ni = row && row.children[idx] && row.children[idx].querySelector('input');
      if (ni) ni.focus(); else i.blur();
    };
  });
  function wireBar() {
  if (el.querySelector('#gUndo')) el.querySelector('#gUndo').onclick = () => { mine().forEach(([k]) => pending.delete(k)); redraw(); };
  if (el.querySelector('#gSave')) el.querySelector('#gSave').onclick = async () => {
    const bad = mine().filter(([, t]) => t !== '' && num(t) == null);
    if (bad.length) { toast(`${bad.length} case(s) illisible(s) : corrige-les avant d'enregistrer`); return; }
    const empties = mine().filter(([, t]) => t === '');
    setSp('load');
    let ok = 0; const ko = [];
    for (const [k, t] of mine()) {
      if (t === '') continue; // vider une case ne supprime rien dans SharePoint
      const [mid, p] = k.split('|');
      const m = st.meters.find((x) => x.id === mid);
      try { await store.upsertReading(m, p, num(t)); ok++; pending.delete(k); } catch (e) { ko.push(`${m ? m.name : mid} ${p.slice(0, 7)} : ${e.message}`); }
    }
    empties.forEach(([k]) => pending.delete(k));
    setSp(ko.length ? 'err' : 'ok');
    toast(ko.length ? `${ok} enregistré(s), ${ko.length} erreur(s) : ${ko[0]}` : `${ok} index enregistré(s)${empties.length ? ` · ${empties.length} case(s) vidée(s) ignorée(s) (pas de suppression)` : ''}`);
    redraw();
  };
  }
  bar();
}
