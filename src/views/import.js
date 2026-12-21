/* Données › Import historique : ancien historique d'événements (Excel / CSV) -> GS_Entries.
   Étapes : fichier, colonnes, valeurs à faire correspondre, contrôle, envoi. AJOUT seulement, sans doublon. */
import { esc, ls } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { readWorkbook, loadXlsx } from '../core/xlsx-load.js';
import { H_TYPES, H_FIELDS, HF, hnorm, toDate, toTime, autoType, headerRow, guessMap, convertHist } from '../core/import-hist.js';

const S = { wb: null, file: '', sheet: '', hdr: 0, all: [], rows: [], cols: [], map: {}, defType: 'Fait marquant', defClient: '', copyEnd: true, valType: {}, valClient: {}, valBat: {}, out: null, msg: '', sending: false, confirm: false, confirmLoc: false };
const memKey = () => 'histo-map:' + S.cols.map(hnorm).join('|');
const remember = () => ls.set(memKey(), { map: S.map, defType: S.defType, defClient: S.defClient, copyEnd: S.copyEnd, valType: S.valType, valClient: S.valClient, valBat: S.valBat });
const empty = (v) => v == null || (typeof v === 'string' && v.trim() === '');
const sel = (opts, val, attrs = '') => `<select ${attrs}>${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;

export async function importHist(ctx) {
  const { store, st, el, setSp, isCurrent, toast } = ctx;
  setSp('load');
  await store.load('entries');
  setSp('ok');
  if (!isCurrent()) return;
  if (!S.defClient && st.site) S.defClient = st.site;

  const sp = () => ({ clients: st.clients, existing: st.entries.map((e) => ({ spId: e.spId, Title: e.id, DateDebut: e.dateDebut, Client: e.client, EntryType: e.type, Operations: e.operations, Localisation: e.localisation })) });

  function readSheet(autoHdr) {
    const X = window.XLSX;
    S.all = X.utils.sheet_to_json(S.wb.Sheets[S.sheet], { header: 1, raw: true, defval: null, blankrows: true });
    if (autoHdr) S.hdr = headerRow(S.all);
    const hd = S.all[S.hdr] || [];
    const width = Math.max(hd.length, ...S.all.slice(S.hdr + 1, S.hdr + 50).map((r) => r.length), 0);
    const names = {};
    S.cols = Array.from({ length: width }, (_, i) => { let n = String(hd[i] == null || hd[i] === '' ? 'Colonne ' + (i + 1) : hd[i]).trim(); if (names[n]) n += ' (' + (++names[n]) + ')'; else names[n] = 1; return n; });
    S.rows = S.all.slice(S.hdr + 1).map((r) => S.cols.map((_, i) => (r[i] == null ? null : r[i])));
    Object.assign(S, { valBat: {} }, ls.get(memKey(), null) || guessMap(S.cols));
    if (!S.defClient && st.site) S.defClient = st.site;
    draw();
  }

  function draw() {
    const isAdmin = store.role === 'admin';
    let h = `<div class="card" style="max-width:1100px"><h3>Import d'un historique d'événements → GS_Entries</h3>
      <p class="muted" style="margin:0 0 12px;font-size:13px">Anciens tableaux de faits marquants, astreintes, sous-traitants, historique fusionné ou export GSite (.xlsx, .xls, .csv). Ajout seulement : rien n'est modifié ni supprimé, et un réimport du même fichier ne crée pas de doublon.</p>
      <label class="drop" id="iDrop" tabindex="0"><input type="file" id="iIn" accept=".xlsx,.xls,.xlsm,.csv" hidden>${ic('down')}<span><b>${esc(S.file || 'Glisse le fichier ici')}</b><small class="muted">${S.file ? 'clique pour en choisir un autre' : 'ou clique pour choisir'}</small></span></label>`;
    if (S.wb) {
      h += `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0">Feuille ${sel(S.wb.SheetNames, S.sheet, 'id="iSheet" class="pill"')} Ligne des en-têtes <input id="iHdr" type="number" min="1" value="${S.hdr + 1}" style="width:70px" class="hsearch"> <span class="muted">${S.rows.length} lignes lues</span></div>`;
      const opts = [['', '— Ignorer —'], ...H_FIELDS.map((f) => [f[0], f[1]])];
      h += `<h4>Colonnes du fichier → champs GS_Entries</h4><div style="overflow:auto"><table><thead><tr><th>Colonne du fichier</th><th>Exemple</th><th>Champ</th></tr></thead><tbody>
        ${S.cols.map((c, i) => { const ex = S.rows.map((r) => r[i]).find((v) => !empty(v)); const k = S.map[c] && HF[S.map[c]][2]; const shown = k === 'date' ? (toDate(ex) || ex) : k === 'time' ? (toTime(ex) || ex) : ex; return `<tr><td>${esc(c)}</td><td class="muted ell">${esc(String(shown == null ? '' : shown).slice(0, 50))}</td><td>${sel(opts, S.map[c] || '', `data-col="${i}"`)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px 0">Type par défaut ${sel(H_TYPES, S.defType, 'id="iType" class="pill"')}
        Client par défaut ${sel([['', '— (colonne du fichier) —'], ...st.clients], S.defClient, 'id="iClient" class="pill"')}
        <label class="muted" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="iCopy"${S.copyEnd ? ' checked' : ''}> Date de fin vide = date de début</label></div>
      <p class="muted" style="font-size:12px">Les choix sont mémorisés pour les fichiers qui ont les mêmes colonnes.</p>`;
      const o = (S.out = convertHist(S, sp()));
      const tv = Object.keys(o.typeVals).filter((v) => !autoType(v));
      const cv = Object.keys(o.clientVals).filter((v) => !st.clients.some((c) => hnorm(c) === hnorm(v)));
      if (tv.length || cv.length) {
        h += `<h4>Valeurs à faire correspondre</h4><table><tbody>
          ${tv.map((v) => `<tr><td>Type « ${esc(v)} » (${o.typeVals[v]})</td><td>${sel([['', `défaut (${S.defType})`], ...H_TYPES], S.valType[v] || '', `data-vt="${esc(v)}"`)}</td></tr>`).join('')}
          ${cv.map((v) => `<tr><td>Client « ${esc(v)} » (${o.clientVals[v]})</td><td>${sel([['', '— garder tel quel (invisible dans les écrans) —'], ...st.clients], S.valClient[v] || '', `data-vc="${esc(v)}"`)}</td><td><input data-vb="${esc(v)}" value="${esc(S.valBat[v] || '')}" placeholder="Bâtiment (optionnel)" title="Ajouté à la localisation de ces lignes" style="min-height:32px;width:180px;border:1px solid var(--line);border-radius:6px;padding:0 8px;background:var(--surf);color:var(--ink);font:inherit"></td></tr>`).join('')}
        </tbody></table>`;
      }
      const blocked = o.ok.filter((r) => !store.canWrite(r.Client).ok).length;
      h += `<h4>Contrôle</h4><div class="stats"><div class="stat"><small>À importer</small><b>${o.ok.length}</b></div><div class="stat"><small>Déjà dans SharePoint</small><b>${o.dupSp}</b></div><div class="stat"><small>Doublons du fichier</small><b>${o.dupFile}</b></div><div class="stat"><small>Rejetées</small><b>${o.bad.length}</b></div></div>
        ${o.warn.clientUnknown ? `<p class="ferr">${o.warn.clientUnknown} ligne(s) avec un client absent de GS_Clients : fais-les correspondre ci-dessus.</p>` : ''}
        ${o.near.length ? `<p class="ferr">${o.near.length} ligne(s) non importée(s) car presque identiques à une ligne déjà dans SharePoint (même date, même site, même début de texte) : ligne(s) ${o.near.slice(0, 50).join(', ')}${o.near.length > 50 ? '…' : ''}. À vérifier à la main.</p>` : ''}
        ${o.warn.ops ? `<p class="muted">${o.warn.ops} ligne(s) sans « Opérations ».</p>` : ''}
        ${o.warn.endBefore ? `<p class="muted">${o.warn.endBefore} ligne(s) avec une date de fin avant la date de début.</p>` : ''}
        ${blocked ? `<p class="muted">${blocked} ligne(s) sur un site où l'écriture n'est pas ouverte : elles ne seront pas envoyées.</p>` : ''}
        ${o.bad.length ? `<details><summary>Lignes rejetées (${o.bad.length})</summary><p class="muted" style="font-size:12px">${o.bad.slice(0, 200).map((x) => `Ligne ${x.line} : ${esc(x.why)}`).join('<br>')}</p></details>` : ''}
        ${o.upd.length ? (() => { const ub = o.upd.filter((u) => !store.canWrite(u.client).ok).length, un = o.upd.length - ub; return `<div class="card" style="margin:12px 0;background:var(--surf2)">
          <b>Localisation à compléter sur ${o.upd.length} ligne(s) déjà dans SharePoint</b>
          <p class="muted" style="font-size:12.5px;margin:4px 0 8px">Seule la colonne Localisation est modifiée, ligne par ligne, et seulement si elle est vide ou contenue dans la nouvelle valeur.${o.locDiff ? ` ${o.locDiff} ligne(s) avec une autre localisation ne sont pas touchées.` : ''}${ub ? ` ${ub} ligne(s) sur un site fermé à l'écriture ne seront pas modifiées.` : ''}</p>
          <div style="overflow:auto;max-height:220px"><table><thead><tr><th>Ligne</th><th>Opérations</th><th>Actuelle</th><th>Nouvelle</th></tr></thead><tbody>
          ${o.upd.slice(0, 30).map((u) => `<tr><td class="num">${u.line}</td><td class="ell">${esc(u.ops.slice(0, 60))}</td><td>${u.from ? esc(u.from) : '<span class="muted">vide</span>'}</td><td><b>${esc(u.to)}</b></td></tr>`).join('')}</tbody></table></div>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">${S.confirmLoc ? `<button class="btn" id="iLocNo">Annuler</button><button class="btn pri" id="iLocGo">Confirmer : compléter ${un} localisation(s)</button>`
            : `<button class="btn" id="iLoc"${isAdmin && un > 0 && !S.sending ? '' : ' disabled'}>${ic('check')}Compléter ${un} localisation(s)</button>`}</div></div>`; })() : ''}
        <div style="overflow:auto;max-height:320px;margin-top:8px"><table><thead><tr><th>Ligne</th>${['DateDebut', 'Client', 'EntryType', 'Localisation', 'Operations', 'Actions', 'Societe', 'HeureAppel'].map((c) => `<th>${esc(HF[c][1])}</th>`).join('')}</tr></thead><tbody>
          ${o.ok.slice(0, 30).map((r) => `<tr><td class="num">${r._line}</td>${['DateDebut', 'Client', 'EntryType', 'Localisation', 'Operations', 'Actions', 'Societe', 'HeureAppel'].map((c) => `<td class="ell">${esc(String(r[c] == null ? '' : r[c]).slice(0, 80))}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div><p class="muted" style="font-size:12px">Aperçu des 30 premières lignes sur ${o.ok.length}.</p>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px">
          ${S.confirm ? `<button class="btn" id="iNo">Annuler</button><button class="btn pri" id="iGo">Confirmer l'ajout de ${o.ok.length - blocked} ligne(s)</button>`
            : `<button class="btn pri" id="iSend"${isAdmin && o.ok.length - blocked > 0 && !S.sending ? '' : ' disabled'} title="${isAdmin ? '' : 'Réservé aux administrateurs'}">${ic('up')}Ajouter ${o.ok.length - blocked} ligne(s) dans GS_Entries</button>`}
        </div>`;
    }
    if (S.msg) h += `<p style="margin-top:10px">${S.msg}</p>`;
    h += '</div>';
    el.innerHTML = h;
    wire();
  }

  function wire() {
    const q = (s) => el.querySelector(s);
    const dz = q('#iDrop');
    q('#iIn').onchange = (e) => e.target.files[0] && load(e.target.files[0]);
    ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('over'); }));
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) load(f); });
    if (q('#iSheet')) q('#iSheet').onchange = (e) => { S.sheet = e.target.value; readSheet(true); };
    if (q('#iHdr')) q('#iHdr').onchange = (e) => { S.hdr = Math.max(0, (+e.target.value || 1) - 1); readSheet(false); };
    el.querySelectorAll('[data-col]').forEach((s) => (s.onchange = () => { S.map[S.cols[+s.dataset.col]] = s.value; remember(); draw(); }));
    el.querySelectorAll('[data-vt]').forEach((s) => (s.onchange = () => { S.valType[s.dataset.vt] = s.value; remember(); draw(); }));
    el.querySelectorAll('[data-vb]').forEach((i) => (i.onchange = () => { S.valBat[i.dataset.vb] = i.value.trim(); remember(); draw(); }));
    el.querySelectorAll('[data-vc]').forEach((s) => (s.onchange = () => { S.valClient[s.dataset.vc] = s.value; remember(); draw(); }));
    if (q('#iType')) q('#iType').onchange = (e) => { S.defType = e.target.value; remember(); draw(); };
    if (q('#iClient')) q('#iClient').onchange = (e) => { S.defClient = e.target.value; remember(); draw(); };
    if (q('#iCopy')) q('#iCopy').onchange = (e) => { S.copyEnd = e.target.checked; remember(); draw(); };
    if (q('#iSend')) q('#iSend').onclick = () => { S.confirm = true; draw(); };
    if (q('#iNo')) q('#iNo').onclick = () => { S.confirm = false; draw(); };
    if (q('#iGo')) q('#iGo').onclick = send;
    if (q('#iLoc')) q('#iLoc').onclick = () => { S.confirmLoc = true; draw(); };
    if (q('#iLocNo')) q('#iLocNo').onclick = () => { S.confirmLoc = false; draw(); };
    if (q('#iLocGo')) q('#iLocGo').onclick = sendLoc;
  }

  async function load(file) {
    try {
      await loadXlsx();
      S.wb = await readWorkbook(file);
      S.file = file.name; S.sheet = S.wb.SheetNames[0]; S.msg = ''; S.confirm = false;
      readSheet(true);
    } catch (e) { S.wb = null; S.msg = `<span class="ferr">Lecture impossible : ${esc(e.message)}</span>`; draw(); }
  }

  async function send() {
    S.confirm = false; S.sending = true; S.msg = 'Envoi…'; draw();
    try {
      const r = await store.importEntries(S.out.ok, (d, n) => { if (d % 10 === 0 || d === n) { S.msg = `Envoi : ${d} / ${n}…`; const p = el.querySelector('.card > p:last-child'); if (p) p.textContent = S.msg; } });
      S.msg = `${r.ok} ligne(s) ajoutée(s) dans GS_Entries.${r.refused ? ` ${r.refused} ligne(s) non envoyée(s) (site fermé à l'écriture).` : ''}${r.ko.length ? `<br>${r.ko.length} erreur(s) :<br>${r.ko.slice(0, 15).map(esc).join('<br>')}` : ''}`;
      toast(`${r.ok} événement(s) importé(s)`);
    } catch (e) { S.msg = `<span class="ferr">Arrêt : ${esc(e.message)}. Relance : les lignes déjà envoyées seront reconnues.</span>`; }
    S.sending = false;
    draw();
  }

  async function sendLoc() {
    S.confirmLoc = false; S.sending = true; S.msg = 'Mise à jour…'; draw();
    try {
      const r = await store.fixLocalisations(S.out.upd, (d, n) => { if (d % 10 === 0 || d === n) { const p = el.querySelector('.card > p:last-child'); if (p) p.textContent = `Mise à jour : ${d} / ${n}…`; } });
      S.msg = `${r.ok} localisation(s) complétée(s) dans GS_Entries.${r.refused ? ` ${r.refused} non modifiée(s) (site fermé à l'écriture).` : ''}${r.ko.length ? `<br>${r.ko.length} erreur(s) :<br>${r.ko.slice(0, 15).map(esc).join('<br>')}` : ''}`;
      toast(`${r.ok} localisation(s) complétée(s)`);
    } catch (e) { S.msg = `<span class="ferr">Arrêt : ${esc(e.message)}. Relance : les lignes déjà faites ne seront plus proposées.</span>`; }
    S.sending = false;
    draw();
  }

  draw();
}
