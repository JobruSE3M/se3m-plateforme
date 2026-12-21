/* Gestion de site › Ronde compteurs (lot 4c) : liste sur PC, pas à pas sur mobile.
   Index précédent affiché, conso calculée en direct, alertes « Index incohérent » (à confirmer) et « Dérive ».
   Écriture ligne par ligne dans GS_Readings (création ou mise à jour du mois, jamais de doublon) ;
   les généraux calculés (Σ sous-compteurs) sont enregistrés dans GS_GeneralConsumptions, comme GSite. */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { readOnly } from '../core/roles.js';
import { ENERGY_TYPES, ENERGY_LABEL, batsOf, inBat, NO_BAT, energyIndex, indexOf, prevPeriod, periodOf, checkIndex, isCalculated, sumLinked, linkedOf } from '../core/meters.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const label = (p) => { const [y, m] = p.split('-').map(Number); return `${MOIS[m - 1]} ${y}`; };
let period = periodOf(new Date());
let energy = 'all';
let step = 0;
let bat = 'all';
const draft = new Map(); // meterId -> valeur saisie (texte)
const okBad = new Set(); // index incohérents confirmés

/* Ordre de ronde : par énergie, général puis ses sous-compteurs, puis le reste */
export function rondeOrder(meters) {
  const out = [];
  ENERGY_TYPES.concat([...new Set(meters.map((m) => m.energyType))].filter((e) => !ENERGY_TYPES.includes(e))).forEach((en) => {
    const list = meters.filter((m) => m.energyType === en).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const seen = new Set();
    list.filter((m) => m.isGeneral).forEach((g) => {
      if (!seen.has(g.id)) { out.push({ m: g, depth: 0 }); seen.add(g.id); }
      linkedOf(g).forEach((id) => { const s = list.find((x) => x.id === id); if (s && !seen.has(s.id)) { out.push({ m: s, depth: 1 }); seen.add(s.id); } });
    });
    list.forEach((m) => { if (!seen.has(m.id)) { out.push({ m, depth: 0 }); seen.add(m.id); } });
  });
  return out;
}

export async function ronde(ctx) {
  const { store, st, el, setSp, isCurrent, route, toast } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try { await Promise.all([store.load('meters'), store.load('readings'), store.load('generalConsumptions').catch(() => [])]); setSp('ok'); }
  catch (e) { setSp('err'); el.innerHTML = `<div class="card empty"><b>Compteurs illisibles</b>${esc(e.message)}</div>`; return; }
  if (!isCurrent()) return;
  const ro = readOnly(store.role, route, store.rights);
  const mobile = () => typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches;

  function model() {
    const X = energyIndex({ meters: st.meters, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
    const siteM = st.meters.filter((m) => m.clientId === st.site);
    const bats = batsOf(siteM);
    if (bat !== 'all' && bat !== NO_BAT && !bats.includes(bat)) bat = 'all';
    const all = rondeOrder(siteM.filter((m) => inBat(m, bat)));
    const list = all.filter((x) => energy === 'all' || x.m.energyType === energy);
    const row = ({ m, depth }) => {
      const calc = isCalculated(m);
      const prev = indexOf(X, m.id, prevPeriod(period));
      const saved = indexOf(X, m.id, period);
      const v = draft.has(m.id) ? draft.get(m.id) : saved != null ? String(saved) : '';
      const chk = calc ? null : checkIndex(X, m, period, v === '' ? null : Number(String(v).replace(',', '.')));
      const conso = calc ? sumLinked(X, m, period) : chk && chk.conso;
      return { m, depth, calc, prev, saved, v, chk, conso, dirty: draft.has(m.id) && draft.get(m.id) !== (saved != null ? String(saved) : '') };
    };
    const rows = list.map(row);
    const toRead = rows.filter((r) => !r.calc);
    const done = toRead.filter((r) => r.saved != null).length;
    return { X, rows, toRead, done, bats, energies: [...new Set(all.map((x) => x.m.energyType))] };
  }

  const tagOf = (r) => {
    if (r.calc) return '<span class="tag neu">Calculé</span>';
    if (!r.chk) return r.saved != null ? '<span class="tag okk">Relevé</span>' : '<span class="tag">À relever</span>';
    if (r.chk.state === 'incoherent') return `<span class="tag urg" title="Index inférieur au précédent">Index incohérent${okBad.has(r.m.id) ? ' (confirmé)' : ''}</span>`;
    if (r.chk.state === 'drift') return `<span class="tag wip" title="Conso > ${2} × moyenne (${nf(r.chk.avg)})">Dérive</span>`;
    if (r.chk.state === 'first') return '<span class="tag">1er relevé</span>';
    return r.dirty ? '<span class="tag wip">À enregistrer</span>' : '<span class="tag okk">Relevé</span>';
  };

  function draw() {
    const M = model();
    const dirty = M.rows.filter((r) => r.dirty);
    const head = `<div class="card" style="padding:12px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <b style="font-size:15px">Ronde · ${esc(label(period))}</b>
      <input type="month" id="rM" value="${period.slice(0, 7)}" class="hsearch" style="width:auto">
      ${M.bats.length ? `<select id="rB" class="pill" style="min-height:34px" aria-label="Bâtiment"><option value="all">Tous les bâtiments</option>${M.bats.map((b) => `<option value="${esc(b)}"${b === bat ? ' selected' : ''}>${esc(b)}</option>`).join('')}<option value="${NO_BAT}"${bat === NO_BAT ? ' selected' : ''}>Sans bâtiment</option></select>` : ''}
      <span class="sp"></span><span class="muted">${M.done} / ${M.toRead.length} relevés</span>
      <div style="flex-basis:100%;display:flex;gap:6px;overflow:auto">${[['all', 'Toutes'], ...M.energies.map((e) => [e, ENERGY_LABEL[e] || e])].map(([k, l]) => `<button class="btn${k === energy ? ' pri' : ' ghost'}" data-en="${esc(k)}" style="min-height:30px;padding:0 10px;white-space:nowrap">${esc(l)}</button>`).join('')}</div></div>`;
    if (!M.rows.length) { el.innerHTML = head + '<div class="card empty"><b>Aucun compteur sur ce site</b>Ajoute-les dans Données › Compteurs, ou importe un historique.</div>'; wire(M); return; }
    if (mobile()) {
      const list = M.rows.filter((r) => !r.calc);
      if (!list.length) { el.innerHTML = head + '<div class="card empty"><b>Aucun compteur à relever</b>Les compteurs affichés sont calculés automatiquement.</div>'; wire(M); return; }
      step = Math.max(0, Math.min(step, list.length - 1));
      const r = list[step];
      el.innerHTML = head + `<div class="card ronde-step">
        <small class="muted">${esc(ENERGY_LABEL[r.m.energyType] || r.m.energyType)} · ${step + 1} / ${list.length}${r.m.isGeneral ? ' · Général' : ''}</small>
        <h2 style="margin:4px 0 12px">${esc(r.m.name)}</h2>
        <div class="row2"><div><small class="muted">Index précédent</small><b style="display:block;font-size:20px">${r.prev == null ? '—' : nf(r.prev)}</b></div><div><small class="muted">Conso</small><b style="display:block;font-size:20px">${r.conso == null ? '—' : nf(r.conso) + ' ' + esc(r.m.unit)}</b></div></div>
        <input id="rIn" inputmode="decimal" placeholder="Nouvel index (${esc(r.m.unit)})" value="${esc(r.v)}" ${ro ? 'disabled' : ''} style="width:100%;font-size:22px;min-height:56px;margin:14px 0 8px;border:1px solid var(--line);border-radius:12px;padding:0 14px;background:var(--surf);color:var(--ink)">
        <div style="min-height:28px">${tagOf(r)}</div>
        ${r.chk && r.chk.state === 'incoherent' && !okBad.has(r.m.id) ? '<label class="muted" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="rOk"> Je confirme (remise à zéro ou changement de compteur)</label>' : ''}
        <div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="rPrev"${step ? '' : ' disabled'}>Précédent</button><span class="sp"></span>
        ${ro ? `<button class="btn" id="rNext"${step < list.length - 1 ? '' : ' disabled'}>Suivant</button>` : `<button class="btn pri" id="rSave">${ic('check')}${r.dirty ? 'Valider et suivant' : 'Suivant'}</button>`}</div></div>`;
      wire(M, list);
      return;
    }
    el.innerHTML = head + `<div class="card" style="padding:0"><div style="overflow:auto"><table><thead><tr><th>Compteur</th><th>Énergie</th><th class="num">Index ${esc(label(prevPeriod(period)))}</th><th class="num">Index ${esc(label(period))}</th><th class="num">Conso</th><th>État</th></tr></thead><tbody>
      ${M.rows.map((r) => `<tr class="${r.dirty ? 'new' : ''}${r.chk && r.chk.state === 'incoherent' && !okBad.has(r.m.id) ? ' bad' : ''}"><td style="padding-left:${12 + r.depth * 20}px">${r.depth ? '└ ' : ''}${r.m.isGeneral ? '<b>' : ''}${esc(r.m.name)}${r.m.isGeneral ? '</b>' : ''}</td><td>${esc(ENERGY_LABEL[r.m.energyType] || r.m.energyType)}</td>
        <td class="num">${r.prev == null ? '—' : nf(r.prev)}</td>
        <td class="num">${r.calc ? '<span class="muted">Σ sous-compteurs</span>' : `<input data-m="${esc(r.m.id)}" inputmode="decimal" value="${esc(r.v)}" ${ro ? 'disabled' : ''} style="width:130px;text-align:right;min-height:32px;border:1px solid var(--line);border-radius:8px;padding:0 8px;background:var(--surf);color:var(--ink);font:inherit">`}</td>
        <td class="num">${r.conso == null ? '—' : nf(r.conso) + ' ' + esc(r.m.unit)}</td>
        <td>${tagOf(r)}${r.chk && r.chk.state === 'incoherent' && !okBad.has(r.m.id) && !ro ? ` <button class="btn ghost" data-ok="${esc(r.m.id)}" style="min-height:28px;padding:0 8px;font-size:12px">Confirmer</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div></div>
    ${dirty.length && !ro ? `<div class="savebar"><b>${dirty.length} relevé${dirty.length > 1 ? 's' : ''} à enregistrer</b><span class="sp"></span><button class="btn" id="rUndo">Annuler</button><button class="btn pri" id="rAll">${ic('check')}Enregistrer</button></div>` : ''}`;
    wire(M);
  }

  function wire(M, list) {
    const q = (s) => el.querySelector(s);
    q('#rM').onchange = (e) => { if (e.target.value) { period = e.target.value + '-01'; draft.clear(); okBad.clear(); step = 0; draw(); } };
    el.querySelectorAll('[data-en]').forEach((b) => (b.onclick = () => { energy = b.dataset.en; step = 0; draw(); }));
    if (el.querySelector('#rB')) el.querySelector('#rB').onchange = (e) => { bat = e.target.value; step = 0; draw(); };
    el.querySelectorAll('[data-m]').forEach((i) => (i.onchange = () => { draft.set(i.dataset.m, i.value.trim()); okBad.delete(i.dataset.m); draw(); const n = el.querySelector(`[data-m="${CSS.escape(i.dataset.m)}"]`); if (n) { const all = [...el.querySelectorAll('[data-m]')]; const nx = all[all.indexOf(n) + 1]; if (nx) nx.focus(); } }));
    el.querySelectorAll('[data-ok]').forEach((b) => (b.onclick = () => { okBad.add(b.dataset.ok); draw(); }));
    if (q('#rUndo')) q('#rUndo').onclick = () => { draft.clear(); okBad.clear(); draw(); };
    if (q('#rAll')) q('#rAll').onclick = () => save(M.rows.filter((r) => r.dirty));
    if (q('#rPrev')) q('#rPrev').onclick = () => { step--; draw(); };
    if (q('#rNext')) q('#rNext').onclick = () => { step++; draw(); };
    const inp = q('#rIn');
    if (inp && list) {
      const r = list[step];
      inp.oninput = () => { draft.set(r.m.id, inp.value.trim()); };
      inp.onchange = () => { okBad.delete(r.m.id); draw(); el.querySelector('#rIn').focus(); };
      if (q('#rOk')) q('#rOk').onchange = (e) => { if (e.target.checked) okBad.add(r.m.id); else okBad.delete(r.m.id); };
      q('#rSave').onclick = async () => {
        draft.set(r.m.id, el.querySelector('#rIn').value.trim());
        const cur = model().rows.find((x) => x.m.id === r.m.id);
        if (cur.dirty && await save([cur]) === false) return;
        if (step < list.length - 1) step++;
        draw();
      };
      if (!r.v) setTimeout(() => inp.focus(), 0);
    }
  }

  /* Enregistre des lignes ; refuse les index incohérents non confirmés et les valeurs illisibles */
  async function save(rows) {
    const bad = rows.filter((r) => r.chk && r.chk.state === 'incoherent' && !okBad.has(r.m.id));
    if (bad.length) { toast(`${bad.length} index incohérent${bad.length > 1 ? 's' : ''} à confirmer ou corriger`); return false; }
    const nan = rows.filter((r) => r.v !== '' && isNaN(Number(String(r.v).replace(',', '.'))));
    if (nan.length) { toast(`Index illisible : ${nan[0].m.name}`); return false; }
    let ok = 0;
    try {
      for (const r of rows) {
        if (r.v === '') continue;
        await store.upsertReading(r.m, period, Number(String(r.v).replace(',', '.')));
        draft.delete(r.m.id); ok++;
      }
      // Généraux calculés : conso = Σ sous-compteurs, stockée comme dans GSite
      const X = energyIndex({ meters: st.meters, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
      for (const g of st.meters.filter((m) => m.clientId === st.site && isCalculated(m) && linkedOf(m).some((id) => rows.some((r) => r.m.id === id)))) {
        const v = sumLinked(X, g, period);
        if (v != null) await store.upsertGeneralConsumption(g, period, v);
      }
      toast(`${ok} relevé${ok > 1 ? 's' : ''} enregistré${ok > 1 ? 's' : ''}`);
    } catch (e) { toast(`Arrêt après ${ok} relevé(s) : ${e.message}`); draw(); return false; }
    draw();
    return true;
  }

  draw();
}
