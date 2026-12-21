/* Nouvel événement : 4 types, tous les champs du type, correctif Impact, une création dans GS_Entries. */
import { esc, safeUrl } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { EVENT_TYPES, EVENT_FIELDS, LOC_REQUIRED, hhmmDiff, validateEntry, SST_CODES, sstWeekKey } from '../core/lists.js';

const TYPE_IC = { 'Fait marquant': 'alert', Information: 'info', Astreinte: 'phone', 'Sous-traitant': 'key' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let draft = null;
let proof = null; // fichier de preuve déposé (mail, PDF, photo), envoyé à l'enregistrement
const fresh = (type = 'Fait marquant') => ({ type, dateDebut: today(), dateFin: today(), localisation: '', impact: 'Non', avisRecu: 'Non', lienAvis: '' });

/* Pré-remplissage depuis un autre écran (ex. Cohérence SST › Saisir le passage) */
export function prefillEvent(v) { draft = { ...fresh(v.type || 'Sous-traitant'), dateFin: v.dateDebut || today(), ...v }; proof = null; }

export function newEvent(ctx) {
  const { store, st, el, toast } = ctx;
  if (!draft) draft = fresh();
  // site changé en cours de saisie : la ligne choisie au planning SST est celle de l'ancien site, on l'oublie
  if (draft.pour && draft.pour !== st.site && draft.sstName) {
    delete draft.sstName; delete draft.markF;
    toast('Site changé : choisis à nouveau le sous-traitant dans le planning SST');
  }
  draft.pour = st.site;
  const w = store.canWrite(st.site);

  function field([k, label, req, t], err) {
    const v = draft[k] ?? '';
    const cls = err[k] ? ' class="err"' : '';
    let inp;
    if (t === 'ta') inp = `<textarea id="f_${k}" rows="2"${cls}>${esc(v)}</textarea>`;
    else if (t === 'nature') inp = `<select id="f_${k}"${cls}><option value="">— à choisir —</option><option${v === 'Préventif' ? ' selected' : ''}>Préventif</option><option${v === 'Correctif' ? ' selected' : ''}>Correctif</option></select>`;
    else if (t === 'oui-non') inp = `<select id="f_${k}"${cls}><option${v !== 'Oui' ? ' selected' : ''}>Non</option><option${v === 'Oui' ? ' selected' : ''}>Oui</option></select>`;
    else inp = `<input id="f_${k}" type="${t}" value="${esc(v)}"${cls}>`;
    return `<div class="f"><label for="f_${k}">${req ? '<span class="req">*</span>' : ''}${esc(label)}</label>${inp}${err[k] ? `<small class="ferr">${esc(err[k])}</small>` : ''}</div>`;
  }

  /* PC : planning SST du site à gauche du formulaire Sous-traitant (4 semaines avant, 1 après) */
  const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width:1100px)').matches;
  const dOf = (iso) => { const [y, m, d] = (iso || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : new Date(); };
  const splitSst = (n) => { const i = n.lastIndexOf(' - '); return i === -1 ? { lot: '', societe: n.trim() } : { lot: n.slice(0, i).trim(), societe: n.slice(i + 3).trim() }; };
  // retour de lecture : garde la saisie en cours, et ne dessine rien si on a changé d'écran entre-temps
  const redrawSst = () => { if (ctx.isCurrent && !ctx.isCurrent()) return; read(); draw(); };
  let sstErr = ''; // échec de lecture du planning SST : message + Réessayer (pas de relance automatique)
  function sstPanel() {
    if (sstErr) return `<aside class="card sstp"><b>Planning SST illisible</b><p class="muted">${esc(sstErr)}</p><button type="button" class="btn" id="sstRetry">Réessayer</button></aside>`;
    const ok = (k) => store.st.status[k] && store.st.status[k].state === 'ok';
    if (!ok('planningSst') || !ok('entries')) {
      Promise.all([store.load('planningSst'), store.load('entries')]).then(() => { if (draft.type === 'Sous-traitant') redrawSst(); }, (e) => { sstErr = e.message || 'Lecture impossible'; if (draft.type === 'Sous-traitant') redrawSst(); });
      return '<aside class="card sstp"><div class="sk"></div><div class="sk"></div></aside>';
    }
    const plan = st.planningSst[st.site] || { ssts: [], cells: {} };
    const ref = dOf(draft.dateDebut);
    const weeks = (innerWidth >= 1700 ? [-8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4] : innerWidth >= 1400 ? [-6, -5, -4, -3, -2, -1, 0, 1, 2] : [-4, -3, -2, -1, 0, 1]).map((k) => { const d = new Date(ref); d.setDate(d.getDate() + 7 * k); const key = sstWeekKey(d); return { key, n: key.split('_S')[1], cur: k === 0 }; });
    const cell = (i, key) => (plan.cells || {})[i + '_' + key] || '';
    return `<aside class="sstp">${lastPassages()}<div class="card" style="padding:0;margin-top:14px"><h3 style="padding:14px 14px 4px">Planning SST<span class="sp"></span><a data-go="site:sst">Ouvrir</a></h3>
      <p class="muted" style="margin:0 14px 8px;font-size:12px">Clique un nom pour remplir la société et le lot, une case pour changer son code.</p>
      ${plan.ssts.length ? `<div style="overflow:auto"><table><thead><tr><th>Sous-traitant</th>${weeks.map((w) => `<th class="num${w.cur ? ' cur' : ''}">S${w.n}</th>`).join('')}</tr></thead><tbody>
      ${plan.ssts.map((n, i) => `<tr class="ck${draft.sstName === n ? ' on' : ''}" data-sst="${esc(n)}"><td>${esc(n)}</td>${weeks.map((w) => { const c = cell(i, w.key); const x = SST_CODES[c]; return `<td class="cell${w.cur ? ' cur' : ''}" data-n="${esc(n)}" data-k="${w.key}" title="Modifier">${x ? `<span class="code" style="background:${x[1]};color:${x[2]}" title="${esc(x[0])}">${c}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div>` : '<div class="empty"><b>Aucun sous-traitant au planning</b>Ajoute-les dans Planning SST.</div>'}</div></aside>`;
  }

  /* Sous le planning : derniers passages SST saisis sur le site, avec l'état de l'avis */
  function lastPassages() {
    const L = (st.entries || []).filter((e) => e.client === st.site && e.type === 'Sous-traitant').slice(0, 8);
    const avis = (e) => safeUrl(e.lienAvis) ? `<a href="${esc(safeUrl(e.lienAvis))}" target="_blank" rel="noopener" class="tag okk">Avis</a>` : e.avisRecu === 'Oui' ? '<span class="tag okk">Reçu</span>' : '<span class="tag wip">Manquant</span>';
    return `<div class="card" style="padding:0"><h3 style="padding:14px 14px 8px">Derniers passages saisis<span class="sp"></span><a data-go="data:hist">Historique</a></h3>
      ${L.length ? `<table><thead><tr><th>Date</th><th>Société</th><th>Avis</th></tr></thead><tbody>
      ${L.map((e) => `<tr><td class="num">${esc(e.dateDebut.split('-').reverse().join('/'))}</td><td>${esc(e.societe || '—')}</td><td>${avis(e)}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty"><b>Aucun passage saisi</b>Les passages enregistrés ici apparaîtront dans cette liste.</div>'}</div>`;
  }

  function draw(err = {}) {
    const F = EVENT_FIELDS[draft.type].slice();
    if (draft.type === 'Sous-traitant' && st.entryCols && st.entryCols.AvisRecu) F.push(['avisRecu', 'Avis de passage reçu', 0, 'oui-non']);
    if (draft.type === 'Sous-traitant' && st.entryCols && st.entryCols.NaturePassage) F.push(['nature', 'Nature de la visite', 1, 'nature']);
    const link = draft.type === 'Sous-traitant' && st.entryCols && st.entryCols.LienAvis === 'text';
    const big = F.filter((f) => f[3] === 'ta'), small = F.filter((f) => f[3] !== 'ta');
    const calc = draft.type === 'Astreinte'
      ? [['Délai (arrivée − appel)', hhmmDiff(draft.heureAppel, draft.heureArrivee)], ['Durée (départ − arrivée)', hhmmDiff(draft.heureArrivee, draft.heureDepart)]]
      : draft.type === 'Sous-traitant' ? [['Durée (départ − arrivée)', hhmmDiff(draft.heureArrivee, draft.heureDepart)]] : [];
    const side = draft.type === 'Sous-traitant' && wide() ? sstPanel() : '';
    const wk = draft.sstName ? sstWeekKey(dOf(draft.dateDebut)).split('_S')[1] : '';
    el.innerHTML = `<div class="${side ? 'evgrid' : ''}">${side}<div class="form">
     ${w.ok ? '' : `<div class="note">${ic('lock')}${esc(w.why)} Tu peux remplir le formulaire, l'enregistrement sera refusé.</div>`}
     <div class="card">
      <div class="row2"><div class="f"><label><span class="req">*</span>Site</label><input value="${esc(st.site || '')}" disabled title="Change le site dans la barre du haut"></div>
       <div class="f"><label for="f_localisation">${LOC_REQUIRED.includes(draft.type) ? '<span class="req">*</span>' : ''}Localisation</label><input id="f_localisation" value="${esc(draft.localisation)}" placeholder="ex. Bâtiment M, Local GE">${err.localisation ? `<small class="ferr">${esc(err.localisation)}</small>` : ''}</div></div>
      <div class="f"><label><span class="req">*</span>Type d'événement</label></div>
      <div class="types" role="radiogroup">${EVENT_TYPES.map((t) => `<button type="button" role="radio" aria-checked="${t === draft.type}" data-t="${t}" class="${t === draft.type ? 'on' : ''}">${ic(TYPE_IC[t], 22)}${t}</button>`).join('')}</div>
      <div class="row2">${field(['dateDebut', 'Date de début', 1, 'date'], err)}${field(['dateFin', 'Date de fin', 0, 'date'], err)}</div>
      ${big.map((f) => field(f, err)).join('')}
      ${link ? `<div class="f"><label>Preuve de passage (facultatif)</label>
        <label class="drop${proof ? ' has' : ''}${err.proof ? ' err' : ''}" id="drop" tabindex="0">
          <input type="file" id="proofIn" accept=".msg,.eml,.pdf,.png,.jpg,.jpeg,.heic,image/*,application/pdf" hidden>
          ${proof ? `${ic('check')}<span><b>${esc(proof.name)}</b><small class="muted">${Math.max(1, Math.round(proof.size / 1024))} Ko · rangé dans SharePoint à l'enregistrement</small></span><button type="button" class="btn ghost icon" id="proofX" title="Retirer" aria-label="Retirer">${ic('x')}</button>`
            : `${ic('down')}<span><b>Glisse ici le mail ou le PDF de l'avis</b><small class="muted">ou clique pour choisir un fichier (.msg, .eml, PDF, photo)</small></span>`}
        </label>${err.proof ? `<small class="ferr">${esc(err.proof)}</small>` : ''}</div>
      ${proof ? '' : field(['lienAvis', 'ou colle un lien (Dropbox, SharePoint, Outlook)', 0, 'url'], err).replace('<input', '<input placeholder="https://…" inputmode="url"')}` : ''}
      <div class="row3">${small.map((f) => field(f, err)).join('')}${calc.map(([l, v]) => `<div class="f"><label>${l}</label><input value="${esc(v || '—')}" disabled class="num"></div>`).join('')}</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button class="btn" id="resetE">Annuler</button><button class="btn pri" id="saveE">${ic('check')}Enregistrer</button></div>
     ${draft.type === 'Sous-traitant' && draft.sstName ? `<label class="wk" style="display:flex;gap:8px;align-items:center;margin:4px 0 0;font-size:12.5px;color:var(--muted)"><input type="checkbox" id="markF"${draft.markF !== false ? ' checked' : ''} style="accent-color:var(--pri);width:16px;height:16px"> Passer « ${esc(draft.sstName)} » en F au planning SST (semaine ${wk})</label>` : ''}
     </div></div></div>`;

    el.querySelectorAll('.types button').forEach((b) => (b.onclick = () => { read(); draft.type = b.dataset.t; draw(); }));
    el.querySelectorAll('input[id^=f_],textarea[id^=f_],select[id^=f_]').forEach((i) => i.addEventListener('change', () => { read(); if (/heure/.test(i.id)) draw(); }));
    el.querySelector('#resetE').onclick = () => { draft = { ...fresh(draft.type), pour: st.site }; proof = null; draw(); };
    el.querySelector('#saveE').onclick = save;
    const rt = el.querySelector('#sstRetry');
    if (rt) rt.onclick = () => { read(); sstErr = ''; draw(); };
    el.querySelectorAll('tr[data-sst]').forEach((tr) => (tr.onclick = () => {
      read();
      const n = tr.dataset.sst, x = splitSst(n);
      draft.sstName = n; draft.societe = x.societe; draft.lot = x.lot; draft.markF = true;
      draw();
    }));
    el.querySelectorAll('.sstp td.cell').forEach((td) => (td.onclick = (ev) => { ev.stopPropagation(); read(); cellPicker(td); }));
    const mf = el.querySelector('#markF');
    if (mf) mf.onchange = () => { draft.markF = mf.checked; };
    const dz = el.querySelector('#drop');
    if (dz) {
      const take = (f) => { if (!f) return; read(); const bad = store.checkProof(f); if (bad) { draw({ proof: bad }); return; } proof = f; draft.lienAvis = ''; draw(); };
      el.querySelector('#proofIn').onchange = (e) => take(e.target.files[0]);
      ['dragenter', 'dragover'].forEach((t) => dz.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('over'); }));
      dz.addEventListener('dragleave', () => dz.classList.remove('over'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault(); dz.classList.remove('over');
        const f = e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) take(f); else draw({ proof: "Aucun fichier reçu. Depuis Outlook, glisse d'abord le mail sur le bureau, puis dépose le fichier ici." });
      });
      const x = el.querySelector('#proofX');
      if (x) x.onclick = (e) => { e.preventDefault(); proof = null; draw(); };
    }
    const first = el.querySelector('.err');
    if (first) first.focus();
  }

  /* Case du panneau SST : choix P / F / R / vide, enregistré tout de suite (ligne du site relue et fusionnée) */
  function cellPicker(td) {
    document.querySelectorAll('.picker').forEach((x) => x.remove());
    const name = td.dataset.n, key = td.dataset.k;
    const pw = store.canWrite(st.site, 'planning');
    if (!pw.ok) { toast(pw.why); return; }
    const plan = st.planningSst[st.site] || { ssts: [], cells: {} };
    const cur = (plan.cells || {})[plan.ssts.indexOf(name) + '_' + key] || '';
    const pop = document.createElement('div');
    pop.className = 'picker';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = `<div class="ph"><b title="${esc(name)}">${esc(name)}</b><small class="muted">${esc(key.replace('_S', ' · semaine '))}</small></div>
      <div class="pg2">${Object.entries(SST_CODES).map(([c, [l, bg, fg]]) => `<button data-c="${c}" class="${c === cur ? 'on' : ''}"><span class="code" style="background:${bg};color:${fg}">${c}</span>${esc(l)}</button>`).join('')}</div>
      <div class="pf"><button class="btn ghost" data-c="">${ic('trash')}Vider</button><span class="sp"></span><button class="btn ghost" data-x>Fermer</button></div>`;
    document.body.appendChild(pop);
    const r = td.getBoundingClientRect(), w2 = pop.offsetWidth, h2 = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w2 / 2, innerWidth - w2 - 8)) + 'px';
    pop.style.top = (r.bottom + h2 + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h2 - 6)) + 'px';
    const close = () => pop.remove();
    pop.onclick = async (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-x]')) return close();
      const b = e.target.closest('[data-c]');
      if (!b) return;
      close();
      const code = b.dataset.c;
      if (code === cur) return;
      try {
        await store.savePlanning('planningSst', st.site, { add: [], cells: [{ name, key, code }] });
        draw();
        toast(code ? `${name} : ${code} semaine ${key.split('_S')[1]}` : 'Case vidée');
      } catch (x) { toast('Planning SST non mis à jour : ' + x.message); }
    };
    setTimeout(() => document.addEventListener('click', close, { once: true }));
    (pop.querySelector('button.on') || pop.querySelector('[data-c]')).focus();
  }

  function read() {
    el.querySelectorAll('[id^=f_]').forEach((i) => { draft[i.id.slice(2)] = i.value; });
  }

  async function save() {
    read();
    const e = { ...draft, client: st.site, dateFin: draft.dateFin || draft.dateDebut };
    if (e.type === 'Sous-traitant' && String(e.lienAvis || '').trim()) e.avisRecu = 'Oui'; // un lien = avis reçu
    const err = validateEntry(e);
    if (e.type === 'Sous-traitant' && st.entryCols && st.entryCols.NaturePassage && !e.nature) err.nature = 'Nature de la visite : champ obligatoire.';
    if (Object.keys(err).length) { draw(err); toast('Champ obligatoire manquant'); return; }
    const b = el.querySelector('#saveE');
    b.disabled = true;
    b.textContent = proof && e.type === 'Sous-traitant' ? 'Envoi de la preuve…' : 'Enregistrement…';
    try {
      await store.createEntry(e, e.type === 'Sous-traitant' ? proof : null);
      let dit = `${e.type} enregistré`;
      if (e.type === 'Sous-traitant' && e.sstName && e.markF !== false) {
        try {
          await store.savePlanning('planningSst', e.client, { add: [], cells: [{ name: e.sstName, key: sstWeekKey(dOf(e.dateDebut)), code: 'F' }] });
          dit = 'Passage enregistré et passé en F au planning';
        } catch (x) { dit = 'Événement enregistré, mais planning SST non mis à jour : ' + x.message; }
      }
      proof = null;
      draft = { ...fresh(draft.type), pour: st.site };
      if (el.querySelector('#saveE')) draw(); // formulaire encore à l'écran
      toast(dit);
    } catch (x) {
      b.disabled = false;
      b.innerHTML = `${ic('check')}Enregistrer`;
      toast('Non enregistré : ' + x.message);
    }
  }

  draw();
}
