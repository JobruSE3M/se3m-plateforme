/* Nouvel événement : 4 types, tous les champs du type, correctif Impact, une création dans GS_Entries. */
import { esc } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { EVENT_TYPES, EVENT_FIELDS, hhmmDiff, validateEntry } from '../core/lists.js';

const TYPE_IC = { 'Fait marquant': 'alert', Information: 'info', Astreinte: 'phone', 'Sous-traitant': 'key' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let draft = null;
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
      ${link ? field(['lienAvis', "Lien de l'avis de passage (facultatif)", 0, 'url'], err).replace('<input', '<input placeholder="https://www.dropbox.com/…" inputmode="url"') : ''}
      <div class="row3">${small.map((f) => field(f, err)).join('')}${calc.map(([l, v]) => `<div class="f"><label>${l}</label><input value="${esc(v || '—')}" disabled class="num"></div>`).join('')}</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button class="btn" id="resetE">Annuler</button><button class="btn pri" id="saveE">${ic('check')}Enregistrer</button></div>
     </div></div>`;

    el.querySelectorAll('.types button').forEach((b) => (b.onclick = () => { read(); draft.type = b.dataset.t; draw(); }));
    el.querySelectorAll('input[id^=f_],textarea[id^=f_],select[id^=f_]').forEach((i) => i.addEventListener('change', () => { read(); if (/heure/.test(i.id)) draw(); }));
    el.querySelector('#resetE').onclick = () => { draft = fresh(draft.type); draw(); };
    el.querySelector('#saveE').onclick = save;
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
    b.textContent = 'Enregistrement…';
    try {
      await store.createEntry(e);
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
