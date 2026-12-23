/* Données › Compteurs (lot 4d) : parc du site, fiche compteur (nom, énergie, unité, général / sous-compteurs,
   décroissant), historique des index avec correction et ajout. Écritures ligne par ligne, jamais de suppression. */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { CF, ENERGY_TYPES, ENERGY_LABEL, DEFAULT_UNIT, batsOf, inBat, NO_BAT, energyIndex, indexOf, chartConso, linkedOf, parentsOf, ancestorsOf, lastPeriods, periodOf, prevPeriod, checkIndex } from '../core/meters.js';
import { meterIdFor, hn, guessFluide } from '../core/meter-import.js';

const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const ml = (p) => `${MC[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const UNITS = ['kWh', 'MWh', 'kVArh', 'm³', 'Litres', 'h'];
let bat = 'all', energy = 'all', q = '';
const F = { input: 'min-height:34px;border:1px solid var(--line);border-radius:8px;padding:0 10px;background:var(--surf);color:var(--ink);font:inherit;width:100%' };
const sel = (opts, val, attrs = '') => `<select ${attrs}>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const enTxt = (m) => `${ENERGY_LABEL[m.energyType] || m.energyType}${m.energyType === CF && m.fluide ? ` · ${m.fluide}` : ''}`;
const num = (s) => { const t = String(s == null ? '' : s).replace(/[\s  ]/g, '').replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };

export async function metersData(ctx) {
  const { store, st, el, setSp, isCurrent, openDrawer, toast } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try { await Promise.all([store.load('meters'), store.load('readings'), store.load('generalConsumptions').catch(() => [])]); setSp('ok'); }
  catch (e) { setSp('err'); el.innerHTML = `<div class="card empty"><b>Compteurs illisibles</b>${esc(e.message)}</div>`; return; }
  if (!isCurrent()) return;
  const isAdmin = store.role === 'admin';
  const X = () => energyIndex({ meters: st.meters, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
  const lastOf = (x, m) => { const ps = (x.byMeter && x.byMeter.get(m.id)) || st.readings.filter((r) => r.meterId === m.id).map((r) => r.period).sort(); return ps.length ? ps[ps.length - 1] : null; };

  function draw() {
    const x = X();
    const siteM = st.meters.filter((m) => m.clientId === st.site);
    const bats = batsOf(siteM);
    if (bat !== 'all' && bat !== NO_BAT && !bats.includes(bat)) bat = 'all';
    const ens = ENERGY_TYPES.filter((e) => siteM.some((m) => m.energyType === e));
    const ql = hn(q);
    const list = siteM.filter((m) => inBat(m, bat) && (energy === 'all' || m.energyType === energy) && (!ql || hn(m.name).includes(ql)))
      .sort((a, b) => (a.energyType || '').localeCompare(b.energyType || '') || (b.isGeneral - a.isGeneral) || a.name.localeCompare(b.name, 'fr'));
    const w = store.canWrite(st.site);
    const cf = siteM.filter((m) => m.energyType === CF), cfn = cf.filter((m) => !m.fluide).length;
    el.innerHTML = `<div class="card" style="padding:0">
      <div class="filters" style="padding:14px 14px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div style="display:flex;gap:6px;overflow:auto;max-width:100%">${[['all', 'Toutes'], ...ens.map((e) => [e, ENERGY_LABEL[e] || e])].map(([k, l]) => `<button class="btn${k === energy ? ' pri' : ' ghost'}" data-en="${esc(k)}" style="min-height:32px;padding:0 10px;white-space:nowrap">${esc(l)} <b>${k === 'all' ? siteM.length : siteM.filter((m) => m.energyType === k).length}</b></button>`).join('')}</div>
        <div style="display:flex;gap:8px;align-items:center;width:100%;flex-wrap:wrap">
          <input id="kq" class="hsearch" type="search" placeholder="Rechercher un compteur" value="${esc(q)}" style="flex:1 1 220px;max-width:420px">
          ${bats.length ? sel([['all', 'Tous les bâtiments'], ...bats, [NO_BAT, 'Sans bâtiment']], bat, 'id="kb" class="pill" style="min-height:34px"') : ''}
          <span class="sp"></span>
          ${isAdmin && cf.length && (cfn || energy === CF) ? `<button class="btn" id="kFlu"${w.ok ? '' : ` disabled title="${esc(w.why)}"`}>Chaud ou froid${cfn ? ` (${cfn} à préciser)` : ''}</button>` : ''}
          ${isAdmin && list.length ? `<button class="btn" id="kMove" title="Changer le site des ${list.length} compteurs affichés">${ic('send')}Déplacer (${list.length})</button>` : ''}
          ${isAdmin ? `<button class="btn pri" id="kAdd"${w.ok ? '' : ` disabled title="${esc(w.why)}"`}>${ic('plus')}Compteur</button>` : ''}
        </div>
      </div>
      <p class="muted" style="margin:0 14px 8px;font-size:12.5px">${list.length} compteur${list.length > 1 ? 's' : ''} · ${esc(st.site)}</p>
      ${list.length ? `<div class="htab" style="overflow:auto"><table><thead><tr><th>Compteur</th><th>Énergie</th><th>Unité</th><th>Rôle</th><th class="num">Dernier index</th><th class="num">Dernière conso</th><th class="num">Relevés</th></tr></thead><tbody>
      ${list.map((m) => { const lp = lastOf(x, m); const n = st.readings.filter((r) => r.meterId === m.id).length; const c = lp ? chartConso(x, m, prevPeriod(lp)) : null; return `<tr class="ck" data-k="${esc(m.id)}">
        <td>${m.isGeneral ? `<b>${esc(m.name)}</b>` : esc(m.name)}</td><td>${esc(enTxt(m))}</td><td>${esc(m.unit)}</td>
        <td>${m.isGeneral ? `<span class="tag okk">Général${linkedOf(m).length ? ` · ${linkedOf(m).length} sous-cpt` : ''}</span>` : ''}${m.isDecreasing ? ' <span class="tag neu">Décroissant</span>' : ''}</td>
        <td class="num">${lp ? `${nf(indexOf(x, m.id, lp) ?? '')} <span class="muted">${ml(lp)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="num">${c == null ? '<span class="muted">—</span>' : `${nf(c)} <span class="muted">${ml(prevPeriod(lp))}</span>`}</td><td class="num">${n}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="hcards">${list.map((m) => { const lp = lastOf(x, m); return `<div class="hcard ck" data-k="${esc(m.id)}"><div><span class="tag ${m.isGeneral ? 'okk' : 'neu'}">${esc(enTxt(m))}${m.isGeneral ? ' · général' : ''}</span><span class="sp"></span><small class="muted">${lp ? ml(lp) : ''}</small></div><b>${esc(m.name)}</b><small class="muted">${lp ? `${nf(indexOf(x, m.id, lp) ?? '')} ${esc(m.unit)}` : 'aucun relevé'}</small></div>`; }).join('')}</div>` : `<div class="empty">${ic('zap', 26)}<b>Aucun compteur</b>${siteM.length ? 'Rien pour ce filtre.' : 'Importe un historique (Données › Import compteurs) ou ajoute un compteur.'}</div>`}
    </div>`;
    el.querySelectorAll('[data-en]').forEach((b) => (b.onclick = () => { energy = b.dataset.en; draw(); }));
    const kq = el.querySelector('#kq');
    kq.oninput = () => { q = kq.value; const pos = kq.selectionStart; draw(); const n = el.querySelector('#kq'); n.focus(); n.setSelectionRange(pos, pos); };
    if (el.querySelector('#kb')) el.querySelector('#kb').onchange = (e) => { bat = e.target.value; draw(); };
    if (el.querySelector('#kAdd')) el.querySelector('#kAdd').onclick = () => card(null);
    el.querySelectorAll('[data-k]').forEach((r) => (r.onclick = () => card(st.meters.find((m) => m.id === r.dataset.k))));
    if (el.querySelector('#kFlu')) el.querySelector('#kFlu').onclick = () => fluideCard();
    if (el.querySelector('#kMove')) el.querySelector('#kMove').onclick = () => moveCard(list);
  }

  /* Chaud ou froid : tous les compteurs CHALEUR/FROID du site, choix proposé d'après le nom, rien d'écrit sans « Enregistrer » */
  function fluideCard(msg = '', keep = new Map()) {
    const list = st.meters.filter((m) => m.clientId === st.site && m.energyType === CF).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const val = (m) => (keep.has(m.id) ? keep.get(m.id) : m.fluide || guessFluide(m.name));
    openDrawer(`<h2 style="margin:0 0 4px">Chaud ou froid</h2><p class="muted" style="margin:0 0 14px">${esc(st.site)}. « Proposé » vient du nom du compteur : vérifie avant d'enregistrer.</p>
      ${msg ? `<p class="${/^Erreur/.test(msg) ? 'ferr' : 'muted'}" style="font-size:12.5px">${esc(msg)}</p>` : ''}
      ${list.map((m) => `<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span style="flex:1;min-width:0;font-size:13px;overflow-wrap:anywhere">${esc(m.name)}${!m.fluide && guessFluide(m.name) ? ` <small class="muted">· proposé : ${guessFluide(m.name)}</small>` : ''}</span>${sel([['', 'Non précisé'], 'Chaud', 'Froid'], val(m), `data-fl="${esc(m.id)}" class="pill" style="min-height:36px" aria-label="Chaud ou froid : ${esc(m.name)}"`)}</div>`).join('')}
      <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn pri" id="kFluGo">${ic('check')}Enregistrer</button></div>`);
    const D = document.querySelector('#drawer');
    D.querySelector('#kFluGo').onclick = async () => {
      const pick = new Map([...D.querySelectorAll('[data-fl]')].map((s) => [s.dataset.fl, s.value]));
      const todo = list.filter((m) => (m.fluide || '') !== pick.get(m.id));
      if (!todo.length) return fluideCard('Aucun changement à enregistrer.', pick);
      const b = D.querySelector('#kFluGo'); b.disabled = true; b.textContent = 'Enregistrement…'; setSp('load');
      let n = 0;
      try { for (const m of todo) { await store.saveMeter(m, { fluide: pick.get(m.id) }); n++; } setSp('ok'); toast(`${n} compteur(s) enregistré(s)`); if (isCurrent()) { draw(); fluideCard(`${n} compteur(s) enregistré(s).`); } }
      catch (e) { setSp('err'); if (isCurrent()) { draw(); fluideCard(`Erreur : ${n ? `${n} enregistré(s), puis ` : ''}${e.message}`, pick); } }
    };
  }

  /* Déplacer les compteurs filtrés vers un autre site (ClientId) */
  function moveCard(list, msg = '') {
    const targets = st.clients.filter((c) => c !== st.site);
    openDrawer(`<h2 style="margin:0 0 4px">Déplacer ${list.length} compteur(s)</h2><p class="muted" style="margin:0 0 14px">De ${esc(st.site)} vers un autre site. Seul le site du compteur change ; ses relevés le suivent. Rien n'est supprimé.</p>
      ${msg ? `<p class="ferr" style="font-size:12.5px">${esc(msg)}</p>` : ''}
      <div class="f"><label for="k_to">Site de destination</label><select id="k_to"><option value="">— choisir —</option>${targets.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div style="max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px;font-size:12.5px">${list.map((m) => esc(m.name)).join('<br>')}</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn pri" id="kGo">${ic('send')}Déplacer</button></div>`);
    const D = document.querySelector('#drawer');
    D.querySelector('#kGo').onclick = async () => {
      const to = D.querySelector('#k_to').value;
      if (!to) return moveCard(list, 'Choisis le site de destination.');
      const w = store.canWrite(to); if (!w.ok) return moveCard(list, w.why);
      const clash = list.filter((m) => st.meters.some((o) => o.clientId === to && hn(o.name) === hn(m.name)));
      if (clash.length) return moveCard(list, `${clash.length} compteur(s) portent déjà le même nom sur ${to} (ex. ${clash[0].name}) : rien n'a été déplacé.`);
      const b = D.querySelector('#kGo'); b.disabled = true; b.textContent = 'Déplacement…';
      setSp('load');
      try { const r = await store.moveMeters(list, to); setSp(r.ko.length ? 'err' : 'ok'); toast(`${r.ok} compteur(s) déplacé(s) vers ${to}${r.ko.length ? `, ${r.ko.length} erreur(s)` : ''}`); document.querySelector('#drawer').classList.remove('open'); draw(); }
      catch (e) { setSp('err'); moveCard(list, e.message); }
    };
  }

  /* Compteurs déplacés sous le général `to` : retirés de leurs anciens généraux (une écriture par ancien général),
     après l'enregistrement du nouveau lien pour ne jamais laisser un compteur sans général */
  async function detach(ids, to) {
    const ok = [], ko = [], nm = (id) => (st.meters.find((o) => o.id === id) || {}).name || id;
    for (const p of st.meters.filter((o) => o.id !== to && linkedOf(o).some((k) => ids.includes(k)))) {
      const out = linkedOf(p).filter((k) => ids.includes(k)), rest = linkedOf(p).filter((k) => !ids.includes(k));
      try { await store.saveMeter(p, rest.length ? { linkedMeters: rest } : { linkedMeters: [], isCalculated: false }); ok.push(`${out.map(nm).join(', ')} retiré de ${p.name}.`); }
      catch (e) { ko.push(`${out.map(nm).join(', ')} dans ${p.name} (${e.message})`); }
    }
    return { ok, ko };
  }

  /* Fiche : infos modifiables + historique des index */
  function card(m, msg = '') {
    const isNew = !m;
    const base = m || { id: '', clientId: st.site, name: bat !== 'all' && bat !== NO_BAT ? `${bat} – ` : '', energyType: energy !== 'all' ? energy : 'ELECTRICITE', unit: DEFAULT_UNIT[energy !== 'all' ? energy : 'ELECTRICITE'], isGeneral: false, isDecreasing: false, isCalculated: false, linkedMeters: [] };
    const w = store.canWrite(base.clientId);
    const can = isAdmin && w.ok;
    const x = X();
    const above = ancestorsOf(st.meters, base.id);
    const peers = st.meters.filter((o) => o.clientId === base.clientId && o.id !== base.id && o.energyType === base.energyType && !above.has(o.id));
    const linked = new Set(linkedOf(base));
    const takenBy = (id) => parentsOf(st.meters, id).filter((p) => p.id !== base.id);
    const takenTxt = (id) => { const t = takenBy(id); return t.length ? ` <small class="muted">· ${linked.has(id) ? 'aussi' : 'déjà'} rattaché à ${t.map((p) => esc(p.name)).join(', ')}</small>` : ''; };
    const ps = isNew ? [] : st.readings.filter((r) => r.meterId === base.id).map((r) => r.period).sort().reverse();
    const cur = periodOf(new Date());
    openDrawer(`<h2 style="margin:0 0 4px">${isNew ? 'Nouveau compteur' : esc(base.name)}</h2><p class="muted" style="margin:0 0 14px">${esc(base.clientId)}${isNew ? '' : ` · ${ps.length} relevé(s)`}</p>
      ${msg ? `<p class="${/^Erreur/.test(msg) ? 'ferr' : 'muted'}" style="font-size:12.5px">${esc(msg)}</p>` : ''}
      <div class="f"><label for="k_name"><span class="req">*</span>Nom</label><input id="k_name" value="${esc(base.name)}" ${can ? '' : 'disabled'}></div>
      <div style="display:flex;gap:10px"><div class="f" style="flex:2"><label for="k_en">Énergie</label>${sel(ENERGY_TYPES.map((e) => [e, ENERGY_LABEL[e] || e]), base.energyType, `id="k_en"${can ? '' : ' disabled'}`)}</div>
        <div class="f" style="flex:1"><label for="k_un">Unité</label>${sel(UNITS.includes(base.unit) ? UNITS : [base.unit, ...UNITS], base.unit, `id="k_un"${can ? '' : ' disabled'}`)}</div></div>
      <div class="f" id="k_flbox" style="${base.energyType === CF ? '' : 'display:none'}"><label for="k_fl">Chaud ou froid</label>${sel([['', 'Non précisé'], 'Chaud', 'Froid'], base.fluide || '', `id="k_fl"${can ? '' : ' disabled'}`)}${can && !base.fluide && guessFluide(base.name) ? `<small class="muted">D'après le nom : ${guessFluide(base.name)}</small>` : ''}</div>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="k_dec"${base.isDecreasing ? ' checked' : ''}${can ? '' : ' disabled'}> Index décroissant (cuve, jauge…)</label>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="k_gen"${base.isGeneral ? ' checked' : ''}${can ? '' : ' disabled'}> Compteur général</label>
      <div id="k_genbox" style="${base.isGeneral ? '' : 'display:none;'}margin:4px 0 8px 24px">
        <label style="display:flex;gap:8px;align-items:center;margin:4px 0"><input type="checkbox" id="k_calc"${base.isGeneral && base.isCalculated !== false ? ' checked' : ''}${can ? '' : ' disabled'}> Calculé = somme des sous-compteurs (pas de relevé)</label>
        <small class="muted">Sous-compteurs (${ENERGY_LABEL[base.energyType] || base.energyType}) : <span id="k_lnn"></span></small>
        ${peers.length > 5 ? '<input id="k_lnq" class="hsearch" type="search" placeholder="Rechercher un sous-compteur" aria-label="Rechercher un sous-compteur" autocomplete="off" style="width:100%;margin-top:4px">' : ''}
        <div style="max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 8px;margin-top:4px">${peers.length ? peers.map((o) => `<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:3px 0"><input type="checkbox" data-ln="${esc(o.id)}"${linked.has(o.id) ? ' checked' : ''}${can ? '' : ' disabled'}> <span>${esc(o.name)}${o.isGeneral ? ' <span class="tag okk">Général</span>' : ''}${takenTxt(o.id)}</span></label>`).join('') : '<span class="muted" style="font-size:12.5px">Aucun autre compteur de cette énergie.</span>'}<span id="k_ln0" class="muted" style="font-size:12.5px;display:none">Aucun compteur pour cette recherche.</span></div>
        ${can && peers.some((o) => !linked.has(o.id) && takenBy(o.id).length) ? '<small class="muted">Cocher un compteur déjà rattaché le déplace sous ce général.</small>' : ''}
      </div>
      ${can ? `<div style="display:flex;gap:8px;justify-content:flex-end;margin:12px 0 4px"><button class="btn pri" id="kSave">${ic('check')}${isNew ? 'Créer le compteur' : 'Enregistrer la fiche'}</button></div>` : `<p class="muted" style="font-size:12px">${esc(isAdmin ? w.why : 'Modification réservée aux administrateurs.')}</p>`}
      ${isNew ? '' : `<h3 style="margin:18px 0 6px">Index</h3>
      ${can ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input type="month" id="k_np" value="${cur.slice(0, 7)}" style="${F.input};width:auto"><input id="k_nv" inputmode="decimal" placeholder="Index" style="${F.input};width:140px"><button class="btn" id="kAddR">${ic('plus')}Ajouter / remplacer</button></div>` : ''}
      <div style="overflow:auto;max-height:360px"><table><thead><tr><th>Relevé</th><th class="num">Index</th><th class="num">Conso</th>${can ? '<th></th>' : ''}</tr></thead><tbody>
      ${ps.map((p) => { const v = indexOf(x, base.id, p); const c = chartConso(x, base, prevPeriod(p)); return `<tr><td style="white-space:nowrap">${ml(p)}</td><td class="num">${can ? `<input data-rp="${p}" value="${v ?? ''}" inputmode="decimal" style="width:104px;text-align:right;min-height:30px;border:1px solid var(--line);border-radius:6px;padding:0 8px;background:var(--surf);color:var(--ink);font:inherit">` : nf(v)}</td><td class="num">${c == null ? '—' : `<span class="${c < 0 ? 'ferr' : ''}">${nf(c)}</span> <small class="muted">${MC[Number(prevPeriod(p).slice(5, 7)) - 1]}</small>`}</td>${can ? `<td><button class="btn ghost icon" data-rs="${p}" title="Enregistrer cet index" aria-label="Enregistrer cet index" style="min-height:30px">${ic('check')}</button></td>` : ''}</tr>`; }).join('') || '<tr><td colspan="4" class="muted">Aucun relevé.</td></tr>'}
      </tbody></table></div>`}`);
    const D = document.querySelector('#drawer');
    const g = D.querySelector('#k_gen');
    if (g) g.onchange = () => { D.querySelector('#k_genbox').style.display = g.checked ? '' : 'none'; };
    // Recherche : les lignes sont seulement masquées, une case cochée le reste et part à l'enregistrement
    const lns = [...D.querySelectorAll('[data-ln]')], lnq = D.querySelector('#k_lnq');
    const countLn = () => { const n = lns.filter((i) => i.checked).length; D.querySelector('#k_lnn').textContent = n ? `${n} coché${n > 1 ? 's' : ''}` : ''; };
    lns.forEach((i) => i.addEventListener('change', countLn));
    countLn();
    if (lnq) lnq.oninput = () => {
      const words = hn(lnq.value).split(' ').filter(Boolean);
      let n = 0;
      lns.forEach((i) => { const t = hn(st.meters.find((o) => o.id === i.dataset.ln)?.name), ok = words.every((k) => t.includes(k)); i.closest('label').style.display = ok ? 'flex' : 'none'; if (ok) n++; });
      D.querySelector('#k_ln0').style.display = n ? 'none' : '';
    };
    const en = D.querySelector('#k_en');
    if (en) en.onchange = () => { if (isNew) D.querySelector('#k_un').value = DEFAULT_UNIT[en.value] || 'kWh'; D.querySelector('#k_flbox').style.display = en.value === CF ? '' : 'none'; };
    const sv = D.querySelector('#kSave');
    if (sv) sv.onclick = async () => {
      const name = D.querySelector('#k_name').value.trim();
      if (!name) return card(m, 'Erreur : le nom est obligatoire.');
      const dupe = st.meters.find((o) => o.clientId === base.clientId && o.id !== base.id && hn(o.name) === hn(name));
      if (dupe) return card(m, 'Erreur : un compteur porte déjà ce nom sur ce site.');
      const shown = new Set(peers.map((o) => o.id));
      const checked = [...D.querySelectorAll('[data-ln]:checked')].map((i) => i.dataset.ln);
      // Liens non affichés (autre énergie, autre site) : gardés, l'utilisateur ne les a pas vus
      const kids = g.checked ? [...linkedOf(base).filter((id) => !shown.has(id) || checked.includes(id)), ...checked.filter((id) => !linked.has(id))] : [];
      const moved = kids.filter((id) => !linked.has(id));
      const patch = { name, energyType: D.querySelector('#k_en').value, unit: D.querySelector('#k_un').value, isDecreasing: D.querySelector('#k_dec').checked, isGeneral: g.checked,
        isCalculated: g.checked && D.querySelector('#k_calc').checked, linkedMeters: kids,
        fluide: D.querySelector('#k_en').value === CF ? D.querySelector('#k_fl').value : '' };
      if (isNew) patch.id = meterIdFor(base.clientId, name, new Set(st.meters.map((o) => o.id)));
      sv.disabled = true; setSp('load');
      try { const saved = await store.saveMeter(base, patch);
        const r = await detach(moved, saved.id);
        setSp(r.ko.length ? 'err' : 'ok'); toast(isNew ? 'Compteur créé' : 'Fiche enregistrée'); draw();
        const done = isNew ? 'Compteur créé. Tu peux saisir ses index.' : 'Fiche enregistrée.';
        card(saved, r.ko.length ? `Erreur : fiche enregistrée, mais ancien rattachement non retiré : ${r.ko.join(' ; ')}. Décoche-le dans la fiche de l'ancien général.` : [done, ...r.ok].join(' ')); }
      catch (e) { setSp('err'); card(m, 'Erreur : ' + e.message); }
    };
    const saveR = async (p, raw) => {
      const v = num(raw);
      if (v == null) return card(base, 'Erreur : index illisible.');
      const chk = checkIndex(X(), base, p, v);
      if (chk.state === 'incoherent' && !confirmIncoh(p, v)) return;
      setSp('load');
      try { await store.upsertReading(base, p, v); setSp('ok'); toast(`Index ${ml(p)} enregistré`); draw(); card(base, `Index ${ml(p)} enregistré${chk.state === 'incoherent' ? ' (incohérent, confirmé)' : chk.state === 'drift' ? ' (dérive signalée)' : ''}.`); }
      catch (e) { setSp('err'); card(base, 'Erreur : ' + e.message); }
    };
    // Confirmation d'un index incohérent : 2e clic sur le même bouton
    const pend = new Set();
    const confirmIncoh = (p, v) => { const k = `${p}|${v}`; if (pend.has(k)) return true; pend.add(k); const t = D.querySelector('h3'); if (t) t.insertAdjacentHTML('afterend', `<p class="ferr" style="font-size:12.5px">Index ${ml(p)} plus bas que le précédent : reclique pour confirmer (remise à zéro, changement de compteur).</p>`); return false; };
    D.querySelectorAll('[data-rs]').forEach((b) => (b.onclick = () => saveR(b.dataset.rs, D.querySelector(`[data-rp="${b.dataset.rs}"]`).value)));
    const ar = D.querySelector('#kAddR');
    if (ar) ar.onclick = () => { const mo = D.querySelector('#k_np').value; if (!mo) return; saveR(mo + '-01', D.querySelector('#k_nv').value); };
  }

  draw();
}
