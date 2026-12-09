/* Nouvel événement : 4 types, tous les champs du type, correctif Impact, une création dans GS_Entries. */
import { esc } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { EVENT_TYPES, EVENT_FIELDS, hhmmDiff, validateEntry } from '../core/lists.js';

const TYPE_IC = { 'Fait marquant': 'alert', Information: 'info', Astreinte: 'phone', 'Sous-traitant': 'key' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let draft = null;
let proof = null; // fichier de preuve déposé (mail, PDF, photo), envoyé à l'enregistrement
const fresh = (type = 'Fait marquant') => ({ type, dateDebut: today(), dateFin: today(), localisation: '', impact: 'Non', avisRecu: 'Non', lienAvis: '' });

export function newEvent(ctx) {
  const { store, st, el, toast } = ctx;
  if (!draft) draft = fresh();
  const w = store.canWrite(st.site);

  function field([k, label, req, t], err) {
    const v = draft[k] ?? '';
    const cls = err[k] ? ' class="err"' : '';
    let inp;
    if (t === 'ta') inp = `<textarea id="f_${k}" rows="2"${cls}>${esc(v)}</textarea>`;
    else if (t === 'oui-non') inp = `<select id="f_${k}"${cls}><option${v !== 'Oui' ? ' selected' : ''}>Non</option><option${v === 'Oui' ? ' selected' : ''}>Oui</option></select>`;
    else inp = `<input id="f_${k}" type="${t}" value="${esc(v)}"${cls}>`;
    return `<div class="f"><label for="f_${k}">${req ? '<span class="req">*</span>' : ''}${esc(label)}</label>${inp}${err[k] ? `<small class="ferr">${esc(err[k])}</small>` : ''}</div>`;
  }

  function draw(err = {}) {
    const F = EVENT_FIELDS[draft.type].slice();
    if (draft.type === 'Sous-traitant' && st.entryCols && st.entryCols.AvisRecu) F.push(['avisRecu', 'Avis de passage reçu', 0, 'oui-non']);
    const link = draft.type === 'Sous-traitant' && st.entryCols && st.entryCols.LienAvis === 'text';
    const big = F.filter((f) => f[3] === 'ta'), small = F.filter((f) => f[3] !== 'ta');
    const calc = draft.type === 'Astreinte'
      ? [['Délai (arrivée − appel)', hhmmDiff(draft.heureAppel, draft.heureArrivee)], ['Durée (départ − arrivée)', hhmmDiff(draft.heureArrivee, draft.heureDepart)]]
      : draft.type === 'Sous-traitant' ? [['Durée (départ − arrivée)', hhmmDiff(draft.heureArrivee, draft.heureDepart)]] : [];
    el.innerHTML = `<div class="form">
     ${w.ok ? '' : `<div class="note">${ic('lock')}${esc(w.why)} Tu peux remplir le formulaire, l'enregistrement sera refusé.</div>`}
     <div class="card">
      <div class="row2"><div class="f"><label><span class="req">*</span>Site</label><input value="${esc(st.site || '')}" disabled title="Change le site dans la barre du haut"></div>
       <div class="f"><label for="f_localisation">Localisation</label><input id="f_localisation" value="${esc(draft.localisation)}" placeholder="ex. Bâtiment M, Local GE"></div></div>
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
     </div></div>`;

    el.querySelectorAll('.types button').forEach((b) => (b.onclick = () => { read(); draft.type = b.dataset.t; draw(); }));
    el.querySelectorAll('input[id^=f_],textarea[id^=f_],select[id^=f_]').forEach((i) => i.addEventListener('change', () => { read(); if (/heure/.test(i.id)) draw(); }));
    el.querySelector('#resetE').onclick = () => { draft = fresh(draft.type); proof = null; draw(); };
    el.querySelector('#saveE').onclick = save;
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

  function read() {
    el.querySelectorAll('[id^=f_]').forEach((i) => { draft[i.id.slice(2)] = i.value; });
  }

  async function save() {
    read();
    const e = { ...draft, client: st.site, dateFin: draft.dateFin || draft.dateDebut };
    if (e.type === 'Sous-traitant' && String(e.lienAvis || '').trim()) e.avisRecu = 'Oui'; // un lien = avis reçu
    const err = validateEntry(e);
    if (Object.keys(err).length) { draw(err); toast('Champ obligatoire manquant'); return; }
    const b = el.querySelector('#saveE');
    b.disabled = true;
    b.textContent = proof && e.type === 'Sous-traitant' ? 'Envoi de la preuve…' : 'Enregistrement…';
    try {
      await store.createEntry(e, e.type === 'Sous-traitant' ? proof : null);
      proof = null;
      draft = fresh(draft.type);
      draw();
      toast(`${e.type} enregistré`);
    } catch (x) {
      b.disabled = false;
      b.innerHTML = `${ic('check')}Enregistrer`;
      toast('Non enregistré : ' + x.message);
    }
  }

  draw();
}
