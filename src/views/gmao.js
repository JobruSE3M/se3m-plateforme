/* Données › Envoi GMAO : exports NouvelAtrium (O.E.P., DI) et Sellsy (devis) -> listes SharePoint.
   1) lecture locale du fichier, 2) comparaison avec la liste (lecture seule), 3) envoi confirmé, ligne par ligne.
   Rien n'est jamais supprimé ; « Type devis » n'est jamais écrasé. */
import { esc } from '../ui/dom.js';
import { LISTS } from '../config.js';
import { ic } from '../ui/icons.js';
import { readWorkbook, loadXlsx } from '../core/xlsx-load.js';
import { GMAO_TYPES, detectKind, toSpRows, sheetRecords } from '../core/gmao.js';

const files = []; // { name, kind, rows, warn, err, plan, state, msg, confirm }

export function gmao(ctx) {
  const { store, el, toast } = ctx;

  function draw() {
    const w = store.canWriteGmao();
    el.innerHTML = `<div class="card" style="max-width:980px">
      <h3>Envoi GMAO<span class="sp"></span></h3>
      <p class="muted" style="margin:0 0 12px;font-size:13px">Dépose les exports .xlsx : DI (« hotline_request »), préventif O.E.P. (« gmai_report ») ou devis Sellsy. Le type est reconnu tout seul. Une ligne déjà présente est mise à jour (seulement les champs qui changent), jamais dupliquée. Rien n'est supprimé. Le « Type devis » que tu as classé n'est jamais écrasé.</p>
      <label class="drop" id="gDrop" tabindex="0"><input type="file" id="gIn" accept=".xlsx,.xls" multiple hidden>${ic('up')}<span><b>Glisse tes fichiers Excel ici</b><small class="muted">ou clique pour choisir</small></span></label>
      ${w.ok ? '' : `<div class="note" style="margin-top:12px">${ic('lock')}${esc(w.why)} La lecture et la comparaison fonctionnent.</div>`}
      ${files.map((f, i) => `<div class="card" style="margin-top:12px;box-shadow:none">
        <div style="display:flex;gap:8px;align-items:center"><b>${esc(f.name)}</b><span class="sp"></span>${f.kind ? `<span class="tag okk">${esc(GMAO_TYPES[f.kind].label)}</span>` : ''}<button class="btn ghost icon" data-x="${i}" title="Retirer">${ic('x')}</button></div>
        ${f.err ? `<p class="ferr">${esc(f.err)}</p>` : `<p class="muted" style="font-size:12.5px;margin:6px 0">${f.rows.length} lignes lues → ${esc(GMAO_TYPES[f.kind].label)} (${esc(LISTS[GMAO_TYPES[f.kind].list].name)})</p>`}
        ${(f.warn || []).map((x) => `<p class="muted" style="font-size:12px;margin:2px 0">⚠ ${esc(x)}</p>`).join('')}
        ${f.plan ? `<div class="stats" style="margin:8px 0"><div class="stat"><small>Nouvelles</small><b>${f.plan.creates.length}</b></div><div class="stat"><small>Modifiées</small><b>${f.plan.updates.length}</b></div><div class="stat"><small>Identiques</small><b>${f.plan.same}</b></div><div class="stat"><small>Déjà dans la liste</small><b>${f.plan.total}</b></div></div>
          ${f.plan.missing.length ? `<p class="muted" style="font-size:12px">Colonnes absentes de ${esc(f.plan.name)} (non envoyées) : ${esc(f.plan.missing.join(', '))}</p>` : ''}
          ${f.plan.dupFile ? `<p class="muted" style="font-size:12px">${f.plan.dupFile} doublon(s) dans le fichier ignoré(s).</p>` : ''}` : ''}
        ${f.msg ? `<p style="font-size:13px">${f.msg}</p>` : ''}
        <div style="display:flex;gap:8px;justify-content:flex-end">
          ${f.kind && !f.plan && f.state !== 'cmp' ? `<button class="btn" data-cmp="${i}">${ic('refresh')}Comparer avec SharePoint</button>` : ''}
          ${f.plan && (f.plan.creates.length || f.plan.updates.length) && f.state !== 'sent' ? (f.confirm
            ? `<button class="btn" data-no="${i}">Annuler</button><button class="btn pri" data-go2="${i}">Confirmer : ${f.plan.creates.length} créations + ${f.plan.updates.length} mises à jour</button>`
            : `<button class="btn pri" data-send="${i}"${w.ok && f.state !== 'send' ? '' : ` disabled title="${esc(w.why || '')}"`}>${ic('up')}Envoyer dans ${esc(f.plan.name)}</button>`) : ''}
        </div></div>`).join('')}
    </div>`;

    const dz = el.querySelector('#gDrop');
    el.querySelector('#gIn').onchange = (e) => add([...e.target.files]);
    ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('over'); }));
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); add([...(e.dataTransfer.files || [])]); });
    el.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => { files.splice(+b.dataset.x, 1); draw(); }));
    el.querySelectorAll('[data-cmp]').forEach((b) => (b.onclick = () => compare(files[+b.dataset.cmp])));
    el.querySelectorAll('[data-send]').forEach((b) => (b.onclick = () => { files[+b.dataset.send].confirm = true; draw(); }));
    el.querySelectorAll('[data-no]').forEach((b) => (b.onclick = () => { files[+b.dataset.no].confirm = false; draw(); }));
    el.querySelectorAll('[data-go2]').forEach((b) => (b.onclick = () => send(files[+b.dataset.go2])));
  }

  async function add(list) {
    for (const file of list) {
      const f = { name: file.name, rows: [], warn: [] };
      files.push(f);
      try {
        const X = await loadXlsx();
        const wb = await readWorkbook(file);
        const recs = sheetRecords(X, wb.Sheets[wb.SheetNames[0]]);
        f.kind = detectKind(recs.length ? Object.keys(recs[0]) : []);
        if (!f.kind) f.err = "Type d'export non reconnu (ni O.E.P., ni DI, ni devis Sellsy).";
        else { const r = toSpRows(f.kind, recs); f.rows = r.rows; f.warn = r.warn; if (!r.rows.length) f.err = r.warn[0] || 'Aucune ligne utilisable.'; }
      } catch (e) { f.err = 'Lecture impossible : ' + e.message; }
      draw();
      if (f.kind && !f.err) compare(f);
    }
  }

  async function compare(f) {
    f.state = 'cmp'; f.msg = 'Lecture de la liste SharePoint…'; draw();
    try { f.plan = await store.gmaoPrepare(f.kind, f.rows); f.msg = f.plan.creates.length || f.plan.updates.length ? '' : 'Tout est déjà à jour : rien à envoyer.'; }
    catch (e) { f.msg = `<span class="ferr">SharePoint : ${esc(e.message)}</span>`; }
    f.state = ''; draw();
  }

  async function send(f) {
    f.confirm = false; f.state = 'send'; f.msg = 'Envoi…'; draw();
    try {
      const r = await store.gmaoApply(f.plan, (d, n) => { f.msg = `Envoi : ${d} / ${n}…`; if (d % 10 === 0 || d === n) draw(); });
      f.state = 'sent';
      f.msg = `${r.ok} ligne(s) envoyée(s)${r.ko.length ? `, ${r.ko.length} erreur(s) :<br>${r.ko.slice(0, 10).map(esc).join('<br>')}<br>Relance l'envoi : les lignes déjà passées seront reconnues.` : '.'}`;
      toast(`${f.plan.name} : ${r.ok} ligne(s) envoyée(s)`);
    } catch (e) { f.state = ''; f.msg = `<span class="ferr">${esc(e.message)}</span>`; }
    draw();
  }

  draw();
}
