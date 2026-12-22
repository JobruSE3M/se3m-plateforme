/* Données › Import compteurs (lot 4b) : historique d'index (une ligne par compteur, une colonne par mois)
   -> GS_Meters (compteurs manquants) + GS_Readings (relevés). Ajout seulement ; les valeurs différentes
   ne sont remplacées que si on coche la case. Énergie, unité et nom modifiables avant l'envoi. */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { readWorkbook, loadXlsx } from '../core/xlsx-load.js';
import { ENERGY_TYPES, ENERGY_LABEL } from '../core/meters.js';
import { sheetAoa, detectMeters, planMeterImport } from '../core/meter-import.js';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const ml = (p) => `${MOIS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const S = { wb: null, file: '', sheet: '', site: '', det: null, edits: {}, overwrite: false, prefix: '', msg: '', sending: false, confirm: false, showAll: false, keepEmpty: false };
const UNITS = ['kWh', 'MWh', 'kVArh', 'm³', 'Litres', 'h'];
const sel = (opts, val, attrs = '') => `<select ${attrs}>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;

/* Import complet (aucune erreur, aucun relevé laissé de côté) : les corrections saisies peuvent être oubliées */
export const importDone = (r) => !!r && !r.ko.length && !r.skippedReadings;

export async function meterImport(ctx) {
  const { store, st, el, setSp, isCurrent, toast } = ctx;
  setSp('load');
  try { await Promise.all([store.load('meters'), store.load('readings')]); setSp('ok'); }
  catch (e) { setSp('err'); el.innerHTML = `<div class="card empty"><b>Compteurs illisibles</b>${esc(e.message)}</div>`; return; }
  if (!isCurrent()) return;
  S.site = st.site || ''; // toujours le site choisi en haut de l'écran
  const isAdmin = store.role === 'admin';

  function readSheet() {
    const aoa = sheetAoa(window.XLSX, S.wb.Sheets[S.sheet]);
    S.det = detectMeters(aoa); S.keepEmpty = !S.det.error && !S.det.meters.some((m) => m.readings.length); S.edits = {}; S.confirm = false; S.msg = '';
    draw();
  }

  function draw() {
    let h = `<div class="card" style="max-width:1200px"><h3>Import d'un historique de compteurs → GS_Meters + GS_Readings</h3>
      <p class="muted" style="font-size:13px;margin-top:0">Tableau Excel avec une ligne par compteur et une colonne par mois (formats ERIA, ALEGESSEC…). Les compteurs absents sont créés ; les relevés sont ajoutés. Rien n'est supprimé.</p>
      <label class="drop" id="mDrop" tabindex="0"><input type="file" id="mIn" accept=".xlsx,.xls,.xlsm,.csv" hidden>${ic('down')}<span><b>${esc(S.file || 'Glisse le fichier ici')}</b><small class="muted">${S.file ? 'clique pour en choisir un autre' : 'ou clique pour le choisir (.xlsx, .csv)'}</small></span></label>`;
    if (S.wb) {
      h += `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0">Feuille ${sel(S.wb.SheetNames, S.sheet, 'id="mSheet" class="pill"')}
        Site <b>${esc(S.site || '—')}</b> <small class="muted">(sélecteur du haut)</small>
        Préfixe bâtiment <input id="mPre" value="${esc(S.prefix)}" placeholder="ex. ALEGESSEC (optionnel)" title="Ajouté devant le nom des compteurs créés : sert au filtre Bâtiment" style="min-height:34px;width:200px;border:1px solid var(--line);border-radius:8px;padding:0 10px;background:var(--surf);color:var(--ink);font:inherit"></div>`;
      const d = S.det;
      if (d && d.error) h += `<p class="ferr">${esc(d.error)}</p>`;
      else if (d) h += body(d);
    }
    if (S.msg) h += `<p style="margin-top:10px">${S.msg}</p>`;
    el.innerHTML = h + '</div>';
    wire();
  }

  function body(d) {
    if (!S.site) return '<p class="ferr">Choisis le site des compteurs.</p>';
    const P = planMeterImport(d, { site: S.site, meters: st.meters, readings: st.readings, edits: S.edits, overwrite: S.overwrite, prefix: S.prefix, keepEmpty: S.keepEmpty });
    S.plan = P;
    const w = store.canWrite(S.site);
    const nUpd = P.updates.length;
    const total = P.newMeters.length + P.creates.length + nUpd;
    const rows = S.showAll ? P.rows : P.rows.filter((r) => !r.skip || true);
    let h = `<p class="muted" style="font-size:12.5px">Structure lue : ${d.meters.length} compteur(s), ${d.periods.length} mois (${ml(d.periods[0])} → ${ml(d.periods[d.periods.length - 1])})${d.twoRows ? ', mois = ligne « Date du relevé »' : ''}${d.groups.length ? `, bâtiments : ${d.groups.map(esc).join(', ')}` : ''}.</p>
      <label class="muted" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="mKeep"${S.keepEmpty ? ' checked' : ''}> Créer aussi les compteurs sans relevé (liste de compteurs seule)${d.meters.some((m) => m.readings.length) ? '' : ' <b class="ferr">Ce fichier ne contient aucun index : seule la liste des compteurs peut être importée.</b>'}</label>
      <div class="stats" style="margin:10px 0"><div class="stat"><small>Compteurs à créer</small><b>${P.newMeters.length}</b></div><div class="stat"><small>Relevés à ajouter</small><b>${nf(P.creates.length)}</b></div><div class="stat"><small>Déjà identiques</small><b>${nf(P.same)}</b></div><div class="stat"><small>Valeurs différentes</small><b>${P.diffs.length}</b></div></div>
      ${P.incoh.length ? `<details class="warnbox" open><summary><b class="ferr">Index incohérents (index qui baisse) sur ${P.incoh.length} compteur(s)</b> : vérifie le fichier avant d'importer</summary><p style="font-size:12.5px;margin:6px 0">${P.incoh.slice(0, 40).map((x) => `${esc(x.name)} : ${x.list.slice(0, 4).map((i) => `${ml(i.period)} ${nf(i.prev)} → ${nf(i.value)}`).join(' ; ')}${x.list.length > 4 ? ' …' : ''}`).join('<br>')}</p></details>` : ''}
      ${P.diffs.length ? `<details><summary>${P.diffs.length} relevé(s) déjà dans SharePoint avec une autre valeur</summary><p style="font-size:12.5px">${P.diffs.slice(0, 60).map((x) => `${esc(x.name)} · ${ml(x.period)} : ${nf(x.from)} (SharePoint) / ${nf(x.to)} (fichier)`).join('<br>')}</p></details>
        <label class="muted" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="mOver"${S.overwrite ? ' checked' : ''}> Remplacer ces ${P.diffs.length} valeur(s) par celles du fichier</label>` : ''}
      <div style="overflow:auto;max-height:520px;margin-top:8px"><table><thead><tr><th>Ligne</th><th>Compteur</th><th>Énergie</th><th>Unité</th><th>État</th><th class="num">Relevés</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr${r.skip ? ' style="opacity:.45"' : ''}><td class="num">${r.line}</td>
        <td>${r.isNew && !r.skip ? `<input data-nm="${esc(r.key)}" value="${esc(r.name)}" style="width:100%;min-width:420px;min-height:30px;border:1px solid var(--line);border-radius:6px;padding:0 8px;background:var(--surf);color:var(--ink);font:inherit">` : esc(r.name)}</td>
        <td>${r.isNew && !r.skip ? sel(ENERGY_TYPES.map((e) => [e, ENERGY_LABEL[e] || e]), r.energyType, `data-en="${esc(r.key)}"`) : esc(ENERGY_LABEL[r.energyType] || r.energyType || '')}</td>
        <td>${r.isNew && !r.skip ? sel(UNITS.includes(r.unit) ? UNITS : [r.unit, ...UNITS], r.unit, `data-un="${esc(r.key)}"`) : esc(r.unit || '')}</td>
        <td>${r.skip ? '<span class="tag neu">Ignoré</span>' : r.empty ? '<span class="tag neu">Sans relevé, non créé</span>' : r.isNew ? '<span class="tag wip">Nouveau</span>' : '<span class="tag okk">Existant</span>'}${r.incoh && r.incoh.length ? ' <span class="tag urg">Incohérent</span>' : ''}${r.zeros ? ` <span class="muted" title="0 ignorés (non relevés)">${r.zeros} × 0</span>` : ''}</td>
        <td class="num">${r.skip ? '' : `${r.nCreate} <span class="muted">+</span>${r.nSame ? ` <span class="muted">${r.nSame} =</span>` : ''}${r.nDiff ? ` <span class="ferr">${r.nDiff} ≠</span>` : ''}`}</td>
        <td><button class="btn ghost" data-sk="${esc(r.key)}" style="min-height:28px;padding:0 8px;font-size:12px">${r.skip ? 'Reprendre' : 'Ignorer'}</button></td></tr>`).join('')}
      </tbody></table></div>
      ${!w.ok ? `<p class="ferr">${esc(w.why)}</p>` : ''}
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px">
        ${S.confirm ? `<button class="btn" id="mNo">Annuler</button><button class="btn pri" id="mGo">Confirmer : ${P.newMeters.length} compteur(s), ${nf(P.creates.length)} relevé(s) sur ${esc(S.site)}${nUpd ? `, ${nUpd} remplacement(s)` : ''}</button>`
          : `<button class="btn pri" id="mSend"${isAdmin && w.ok && total > 0 && !S.sending ? '' : ' disabled'} title="${isAdmin ? '' : 'Réservé aux administrateurs'}">${ic('up')}Importer dans SharePoint</button>`}
      </div>`;
    return h;
  }

  function wire() {
    const q = (s) => el.querySelector(s);
    const dz = q('#mDrop');
    q('#mIn').onchange = (e) => e.target.files[0] && load(e.target.files[0]);
    ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('over'); }));
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) load(f); });
    if (q('#mSheet')) q('#mSheet').onchange = (e) => { S.sheet = e.target.value; readSheet(); };
    if (q('#mPre')) q('#mPre').onchange = (e) => { S.prefix = e.target.value.trim(); S.edits = {}; draw(); };
    if (q('#mKeep')) q('#mKeep').onchange = (e) => { S.keepEmpty = e.target.checked; draw(); };
    if (q('#mOver')) q('#mOver').onchange = (e) => { S.overwrite = e.target.checked; draw(); };
    const ed = (k) => (S.edits[k] = S.edits[k] || {});
    el.querySelectorAll('[data-nm]').forEach((i) => (i.onchange = () => { ed(i.dataset.nm).name = i.value; draw(); }));
    el.querySelectorAll('[data-en]').forEach((i) => (i.onchange = () => { ed(i.dataset.en).energyType = i.value; draw(); }));
    el.querySelectorAll('[data-un]').forEach((i) => (i.onchange = () => { ed(i.dataset.un).unit = i.value; draw(); }));
    el.querySelectorAll('[data-sk]').forEach((b) => (b.onclick = () => { const e = ed(b.dataset.sk); e.skip = !e.skip; draw(); }));
    if (q('#mSend')) q('#mSend').onclick = () => { S.confirm = true; draw(); };
    if (q('#mNo')) q('#mNo').onclick = () => { S.confirm = false; draw(); };
    if (q('#mGo')) q('#mGo').onclick = send;
  }

  async function load(file) {
    try {
      await loadXlsx();
      S.wb = await readWorkbook(file);
      S.file = file.name; S.sheet = S.wb.SheetNames[0];
      readSheet();
    } catch (e) { S.wb = null; S.msg = `<span class="ferr">Lecture impossible : ${esc(e.message)}</span>`; draw(); }
  }

  async function send() {
    const plan = S.plan;
    let res = null;
    S.confirm = false; S.sending = true; S.msg = 'Envoi…'; draw();
    try {
      const r = await store.importMeters(S.site, plan, (d, n) => { if (d % 20 === 0 || d === n) { const p = el.querySelector('.card > p:last-child'); if (p) p.textContent = `Envoi : ${d} / ${n}…`; } });
      S.msg = `${r.meters} compteur(s) créé(s), ${r.readings} relevé(s) ajouté(s)${r.updates ? `, ${r.updates} remplacé(s)` : ''}.${r.skippedReadings ? ` ${r.skippedReadings} relevé(s) non envoyé(s) (compteur non créé).` : ''}${r.ko.length ? `<br><span class="ferr">${r.ko.length} erreur(s) :</span><br>${r.ko.slice(0, 15).map(esc).join('<br>')}` : ''} Relance le même fichier pour reprendre : ce qui est déjà envoyé est reconnu.`;
      res = r;
      toast(`${r.readings} relevé(s) importé(s)`);
    } catch (e) { S.msg = `<span class="ferr">Arrêt : ${esc(e.message)}. Relance : ce qui est déjà envoyé sera reconnu.</span>`; }
    S.sending = false;
    if (importDone(res)) S.edits = {};
    draw();
  }

  draw();
}
