/* Gestion de site › Consommations (lot 4f) : par énergie, 3 indicateurs, barres N (12 mois) + ligne N-1 en pointillés,
   tableau par compteur du mois choisi. Seule écriture : confirmer une conso signalée incohérente. Les chiffres viennent des relevés (GS_Readings) et des
   consos de généraux enregistrées (GS_GeneralConsumptions), avec les mêmes règles de calcul que GSite,
   mais rangés au mois consommé (relevé du 1/11 = conso d'octobre) alors que GSite les range au mois du relevé. */
import { esc, nf } from '../ui/dom.js';
import { CF, FLUIDES, isEnergy, energiesOf, ENERGY_TYPES, ENERGY_LABEL, ENERGY_COLOR, DEFAULT_UNIT, batsOf, inBat, NO_BAT, energyIndex, energyTotal, missingMeters, anomalies, splitConfirmed, closingReading, lastPeriods, addMonths, periodOf, chartConso, coverage, linkedOf } from '../core/meters.js';

const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const ML = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const mo = (p) => Number(p.slice(5, 7)) - 1;
const r1 = (n) => Math.round(n * 10) / 10;
let energy = null;
let end = null;
let lastSite = null;
let bat = 'all';
let cpt = ''; // un seul compteur affiché ('' = tous)

/* Variation en % (null si base absente ou nulle) */
export const delta = (n, n1) => (n == null || n1 == null || n1 === 0 ? null : r1((100 * (n - n1)) / Math.abs(n1)));

/* Série N / N-1 sur 12 mois glissants se terminant à `end` */
export function series(X, site, en, endP, skip = null) {
  return lastPeriods(endP, 12).map((p) => ({ p, n: energyTotal(X, site, en, p, skip), n1: energyTotal(X, site, en, addMonths(p, -12), skip) }));
}

/* Même série pour un seul compteur (conso écartée ou sans relevé : null) */
export function meterSeries(X, m, endP, skip = null) {
  const c = (p) => (skip && skip.has(m.id + '|' + p) ? null : chartConso(X, m, p));
  return lastPeriods(endP, 12).map((p) => ({ p, n: c(p), n1: c(addMonths(p, -12)) }));
}

/* « Chaud / froid » ensemble : seulement tant qu'un compteur n'est pas précisé (additionner du chaud et du froid ne dit rien) */
export const ongletsConso = (ms) => energiesOf(ms).filter((e) => e !== CF || ms.some((m) => m.energyType === CF && !m.fluide));

/* Dernier mois qui a une conso pour l'énergie (sinon le mois en cours) */
export function lastFilled(X, site, en, from, skip = null) {
  for (let i = 0; i < 24; i++) { const p = addMonths(from, -i); if (energyTotal(X, site, en, p, skip) != null) return p; }
  return from;
}

function chart(S, unit, W = 720, color = 'var(--pri)') {
  W = Math.max(320, Math.round(W));
  const H = 240, L = 52, B = 26, T = 12;
  const max = Math.max(1, ...S.flatMap((s) => [s.n || 0, s.n1 || 0])) * 1.1;
  const bw = (W - L - 8) / S.length;
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => max * k);
  const pts = S.map((s, i) => (s.n1 == null ? null : `${L + bw * i + bw / 2},${y(s.n1)}`));
  const segs = []; let cur = [];
  pts.forEach((pt) => { if (pt) cur.push(pt); else { if (cur.length) segs.push(cur); cur = []; } }); if (cur.length) segs.push(cur);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Consommation mensuelle, année en cours et année précédente" style="width:100%;height:auto;display:block">
    ${ticks.map((t) => `<line x1="${L}" x2="${W - 4}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${nf(Math.round(t))}</text>`).join('')}
    ${S.map((s, i) => `<g><title>${ML[mo(s.p)]} ${s.p.slice(0, 4)} : ${s.n == null ? 'pas de relevé' : nf(s.n) + ' ' + unit}${s.n1 == null ? '' : ` · N-1 : ${nf(s.n1)} ${unit}`}</title>
      ${s.n == null ? '' : `<rect x="${L + bw * i + bw * 0.18}" y="${y(Math.max(0, s.n))}" width="${bw * 0.64}" height="${Math.max(0, H - B - y(Math.max(0, s.n)))}" rx="3" fill="${color}"/>`}
      <text x="${L + bw * i + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${MC[mo(s.p)]}</text></g>`).join('')}
    ${segs.map((sg) => (sg.length > 1 ? `<polyline points="${sg.join(' ')}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 4"/>` : '')).join('')}
    ${pts.filter(Boolean).map((pt) => { const [cx, cy] = pt.split(','); return `<circle cx="${cx}" cy="${cy}" r="3" fill="var(--surf)" stroke="var(--muted)" stroke-width="2"/>`; }).join('')}
  </svg>`;
}

const varTag = (d) => (d == null ? '<span class="muted">—</span>' : `<span class="${d > 0 ? 'dn' : 'up'}">${d > 0 ? '+' : ''}${String(d).replace('.', ',')} %</span>`);

export async function conso(ctx) {
  const { store, st, el, setSp, isCurrent, toast } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try { await Promise.all([store.load('meters'), store.load('readings'), store.load('generalConsumptions').catch(() => [])]); setSp('ok'); }
  catch (e) { setSp('err'); el.innerHTML = `<div class="card empty"><b>Compteurs illisibles</b>${esc(e.message)}</div>`; return; }
  if (!isCurrent()) return;
  if (lastSite !== st.site) { lastSite = st.site; end = null; bat = 'all'; cpt = ''; }

  function draw() {
    const siteM = st.meters.filter((m) => m.clientId === st.site);
    const bats = batsOf(siteM);
    if (bat !== 'all' && bat !== NO_BAT && !bats.includes(bat)) bat = 'all';
    const mine = siteM.filter((m) => inBat(m, bat));
    const X = energyIndex({ meters: mine, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
    const ens = ongletsConso(mine).concat([...new Set(mine.map((m) => m.energyType))].filter((e) => !ENERGY_TYPES.includes(e)));
    if (energy === CF && !ens.includes(CF)) energy = ens.find((e) => FLUIDES[e]) || null;
    if (!ens.length && bat !== 'all') { bat = 'all'; return draw(); }
    if (!ens.length) { el.innerHTML = `<div class="card empty"><b>Aucun compteur sur ${esc(st.site)}</b>Ajoute les compteurs (Données › Compteurs) ou importe un historique.</div>`; return; }
    if (!ens.includes(energy)) { energy = ens[0]; end = null; }
    const list = mine.filter((m) => isEnergy(m, energy));
    const one = list.find((m) => m.id === cpt) || null;
    if (!one) cpt = '';
    const unit = (one && one.unit) || (list[0] && list[0].unit) || DEFAULT_UNIT[energy] || '';
    const { bad: AN, ok: OK } = splitConfirmed(X, anomalies(X, list, lastPeriods(periodOf(new Date()), 36)));
    const canOk = store.canWrite(st.site, 'reading').ok;
    if (!end) end = lastFilled(X, st.site, energy, periodOf(new Date()), AN);
    const S = one ? meterSeries(X, one, end, AN) : series(X, st.site, energy, end, AN);
    const vu = (a) => !one || a.m.id === one.id;
    const anList = [...AN.values()].filter(vu).sort((a, b) => b.p.localeCompare(a.p));
    const okList = [...OK.values()].filter(vu).sort((a, b) => b.p.localeCompare(a.p));
    const anRow = (a, ok) => `<div style="display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center"><span style="flex:0 1 auto;min-width:0">${MC[mo(a.p)]} ${a.p.slice(0, 4)} · ${esc(a.m.name)} : <b>${nf(a.c)} ${esc(unit)}</b>${a.kind === 'neg' ? ' (index en baisse)' : ` (habituel ≈ ${nf(a.med)})`}</span>${!canOk ? '' : closingReading(X, a.m, a.p) ? `<button class="btn" data-${ok ? 'undo' : 'ok'}="${esc(a.m.id + '|' + a.p)}" aria-label="${ok ? 'Annuler la confirmation' : 'Confirmer la conso'} : ${esc(a.m.name)}, ${ML[mo(a.p)]} ${a.p.slice(0, 4)}">${ok ? 'Annuler' : 'Confirmer'}</button>` : ok ? '' : '<span class="muted">général calculé ou sans relevé : non confirmable ici</span>'}</div>`;
    const last = S[S.length - 1];
    const y0 = end.slice(0, 4) + '-01-01';
    const ytd = S.filter((s) => s.p >= y0);
    const sumN = ytd.reduce((a, s) => a + (s.n || 0), 0), sumN1 = ytd.reduce((a, s) => a + (s.n1 || 0), 0);
    const cc = (m, p) => (AN.has(m.id + '|' + p) ? null : chartConso(X, m, p));
    // un relevé manquant (cette année ou l'an dernier) fausse la comparaison : pas de pourcentage
    const manque = (p) => (one ? (cc(one, p) == null ? [one] : []) : missingMeters(X, st.site, energy, p, AN));
    const n1Ok = (s) => s.n1 != null && !manque(addMonths(s.p, -12)).length;
    const partiel = last.n == null ? [] : manque(end);
    const ytdFull = ytd.every((s) => s.n != null && !manque(s.p).length);
    const ytdOk = ytdFull && ytd.every(n1Ok);
    const gens = (one ? [one] : list).filter((m) => m.isGeneral && linkedOf(m).length);
    const cov = gens.map((g) => coverage(X, g, end)).filter((c) => c.pct != null);
    const covPct = cov.length ? r1((100 * cov.reduce((a, c) => a + c.sub, 0)) / cov.reduce((a, c) => a + c.general, 0)) : null;
    // un compteur choisi : lui et ses sous-compteurs directs
    const rows = (one ? list.filter((m) => m === one || linkedOf(one).includes(m.id)) : list).map((m) => { const n = cc(m, end), n1 = cc(m, addMonths(end, -12)); return { m, n, n1, d: delta(n, n1), bad: AN.get(m.id + '|' + end) }; })
      .sort((a, b) => ((b.m === one) - (a.m === one)) || (b.m.isGeneral - a.m.isGeneral) || ((b.n || 0) - (a.n || 0)));
    // Chaud / froid : un graphe par fluide, sous le graphe de l'ensemble
    const fl = energy === CF && !one ? Object.keys(FLUIDES).filter((e) => ens.includes(e)).map((e) => ({ e, S: series(X, st.site, e, end, AN), part: missingMeters(X, st.site, e, end, AN).length })) : [];
    const sansFl = energy === CF && !one ? list.filter((m) => !m.fluide).length : 0;
    const fmt = (v) => (v == null ? '—' : `${nf(v)} ${esc(unit)}`);

    el.innerHTML = `
    <div class="card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
      <b style="font-size:15px">Consommations · ${esc(ENERGY_LABEL[energy] || energy)}</b>
      <input type="month" id="cM" value="${end.slice(0, 7)}" class="hsearch" style="width:auto">
      ${bats.length ? `<select id="cB" class="pill" style="min-height:34px" aria-label="Bâtiment"><option value="all">Tous les bâtiments</option>${bats.map((b) => `<option value="${esc(b)}"${b === bat ? ' selected' : ''}>${esc(b)}</option>`).join('')}<option value="${NO_BAT}"${bat === NO_BAT ? ' selected' : ''}>Sans bâtiment (reste du site)</option></select>` : ''}
      ${list.length > 1 ? `<select id="cC" class="pill" style="min-height:34px;max-width:100%" aria-label="Compteur"><option value="">Tous les compteurs</option>${list.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((m) => `<option value="${esc(m.id)}"${m === one ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>` : ''}
      <div style="flex-basis:100%;display:flex;gap:6px;overflow:auto">${ens.map((e) => `<button class="btn${e === energy ? ' pri' : ' ghost'}" data-en="${esc(e)}"><span style="width:9px;height:9px;border-radius:50%;background:${ENERGY_COLOR[e] || 'var(--muted)'};display:inline-block"></span>${esc(ENERGY_LABEL[e] || e)}</button>`).join('')}</div>
      ${sansFl ? `<p class="muted" style="flex-basis:100%;margin:0;font-size:12.5px">Chaud et froid sont mélangés ici : ${sansFl} compteur${sansFl > 1 ? 's' : ''} à préciser dans Données › Compteurs, bouton « Chaud ou froid ». Ensuite, un onglet Chaud et un onglet Froid.</p>` : ''}
    </div>
    ${anList.length ? `<div class="card" style="margin-top:14px;border-left:3px solid var(--warn, #c98a00)"><b>${anList.length} conso${anList.length > 1 ? 's' : ''} incohérente${anList.length > 1 ? 's' : ''} écartée${anList.length > 1 ? 's' : ''} des totaux</b>
      <div class="muted" style="font-size:12.5px;margin:4px 0 6px">Index qui recule ou saut &gt; 5 × la conso habituelle (souvent une ligne décalée à l'import). La conso d'octobre vient des relevés d'octobre et de novembre : corrige l'index dans Données › Historique › Compteurs.${canOk ? ' Si la conso est juste, « Confirmer » la remet dans les totaux.' : ''}</div>
      <div style="font-size:12.5px;display:grid;gap:2px">${anList.slice(0, 8).map((a) => anRow(a)).join('')}</div>${anList.length > 8 ? `<details style="font-size:12.5px;margin-top:4px"><summary>Voir les ${anList.length - 8} autres</summary><div style="display:grid;gap:2px">${anList.slice(8).map((a) => anRow(a)).join('')}</div></details>` : ''}</div>` : ''}
    ${okList.length ? `<details class="card" style="margin-top:14px;font-size:12.5px"><summary><b>${okList.length} conso${okList.length > 1 ? 's' : ''} confirmée${okList.length > 1 ? 's' : ''}, comptée${okList.length > 1 ? 's' : ''} dans les totaux</b></summary><div style="display:grid;gap:2px;margin-top:6px">${okList.map((a) => anRow(a, true)).join('')}</div></details>` : ''}
    <div class="grid g3" style="margin-top:14px">
      <div class="card kpi"><small>${ML[mo(end)]} ${end.slice(0, 4)}</small><b>${fmt(last.n)}</b><span class="v">${partiel.length ? `<span class="muted">Total partiel, sans relevé : ${esc(partiel.slice(0, 3).map((m) => m.name).join(', '))}${partiel.length > 3 ? ` et ${partiel.length - 3} autre(s)` : ''}</span>` : last.n1 != null && !n1Ok(last) ? '<span class="muted">N-1 incomplet</span>' : `${varTag(delta(last.n, last.n1))} <span class="muted">vs ${ML[mo(end)]} ${Number(end.slice(0, 4)) - 1}</span>`}</span></div>
      <div class="card kpi"><small>Cumul ${end.slice(0, 4)} (janv. → ${MC[mo(end)]})</small><b>${ytd.some((s) => s.n != null) ? fmt(r1(sumN)) : '—'}</b><span class="v">${ytdOk ? `${varTag(delta(sumN, sumN1))} <span class="muted">vs même période N-1</span>` : `<span class="muted">${ytdFull ? 'N-1 incomplet' : 'Relevés incomplets'} : pas de comparaison</span>`}</span></div>
      ${one && !gens.length ? '' : `<div class="card kpi"><small>Part sous-comptée</small><b>${covPct == null ? '—' : String(covPct).replace('.', ',') + ' %'}</b><span class="v muted">${covPct == null ? 'aucun général relevé avec sous-compteurs' : 'Σ sous-compteurs / général relevé'}</span></div>`}
    </div>
    <div class="card" style="margin-top:14px">
      <h3 style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">12 derniers mois${one ? ' · ' + esc(one.name) : ''} <span class="muted" style="font-weight:400;font-size:12px;display:flex;gap:12px"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${ENERGY_COLOR[energy] || 'var(--pri)'};margin-right:5px"></i>N</span><span><i style="display:inline-block;width:16px;border-top:2px dashed var(--muted);vertical-align:middle;margin-right:5px"></i>N-1</span></span></h3>
      <div id="cChart">${S.some((s) => s.n != null || s.n1 != null) ? '' : '<div class="empty">Pas encore de relevés sur la période.</div>'}</div>
    </div>
    ${fl.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:14px;margin-top:14px">${fl.map((f) => { const v = f.S[f.S.length - 1].n; return `<div class="card" style="min-width:0"><h3 style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><i style="width:10px;height:10px;border-radius:2px;background:${ENERGY_COLOR[f.e]}"></i>${ENERGY_LABEL[f.e]} <span class="muted" style="font-weight:400;font-size:12px">${ML[mo(end)]} : ${fmt(v)}${v != null && f.part ? ' (partiel)' : ''}</span></h3><div data-fl="${f.e}">${f.S.some((s) => s.n != null || s.n1 != null) ? '' : '<div class="empty">Pas encore de relevés sur la période.</div>'}</div></div>`; }).join('')}</div>` : ''}
    <div class="card" style="margin-top:14px;padding:0;overflow:auto">
      <table><thead><tr><th>Compteur</th><th class="num">${MC[mo(end)]} ${end.slice(0, 4)}</th><th class="num">${MC[mo(end)]} ${Number(end.slice(0, 4)) - 1}</th><th class="num">Écart</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="ck" data-c="${esc(r.m.id)}" title="${r.m === one ? 'Revenir à tous les compteurs' : 'Voir ce compteur seul'}"><td>${r.m.isGeneral ? '<b>' + esc(r.m.name) + '</b>' : esc(r.m.name)}</td><td class="num">${r.bad ? `<span class="urg" title="Conso incohérente écartée">${nf(r.bad.c)} ?</span>` : fmt(r.n)}</td><td class="num">${fmt(r.n1)}</td><td class="num">${varTag(r.d)}</td></tr>`).join('')}</tbody></table>
    </div>`;
    const box = el.querySelector('#cChart');
    if (box && !box.innerHTML) box.innerHTML = chart(S, unit, box.clientWidth || 720, ENERGY_COLOR[energy] || 'var(--pri)');
    fl.forEach((f) => { const d = el.querySelector(`[data-fl="${f.e}"]`); if (d && !d.innerHTML) d.innerHTML = chart(f.S, unit, d.clientWidth || 480, ENERGY_COLOR[f.e]); });
    el.querySelectorAll('[data-en]').forEach((b) => (b.onclick = () => { energy = b.dataset.en; end = null; cpt = ''; draw(); }));
    if (el.querySelector('#cC')) el.querySelector('#cC').onchange = (e) => { cpt = e.target.value; draw(); };
    el.querySelectorAll('[data-c]').forEach((r) => (r.onclick = () => { cpt = cpt === r.dataset.c ? '' : r.dataset.c; draw(); }));
    if (el.querySelector('#cB')) el.querySelector('#cB').onchange = (e) => { bat = e.target.value; end = null; draw(); };
    const setOk = async (b, key, undo) => {
      const a = (undo ? OK : AN).get(key);
      b.disabled = true;
      try { await store.confirmConso(a.m, closingReading(X, a.m, a.p), undo ? null : a.c); toast(undo ? 'Confirmation annulée' : 'Conso confirmée, ajoutée aux totaux'); if (isCurrent()) draw(); }
      catch (e) { b.disabled = false; toast('Erreur : ' + e.message); }
    };
    el.querySelectorAll('[data-ok]').forEach((b) => (b.onclick = () => setOk(b, b.dataset.ok, false)));
    el.querySelectorAll('[data-undo]').forEach((b) => (b.onclick = () => setOk(b, b.dataset.undo, true)));
    el.querySelector('#cM').onchange = (e) => { if (e.target.value) { end = e.target.value + '-01'; draw(); } };
  }
  draw();
}
