/* Suivi des contrôles réglementaires : un rapport = une ligne, état calculé, observations dépliables.
   Attestation de levée : le RA coche les réserves levées d'un rapport et génère la page à imprimer. */
import { esc, frDate, safeUrl } from '../ui/dom.js';
import { isoLocal } from '../core/lists.js';
import { ic } from '../ui/icons.js';
import { readOnly } from '../core/roles.js';
import { ORGS, STATUTS, etatRapport, etatEcheance, prochaineVisite } from '../cr/model.js';
import { crFor } from '../cr/session.js';
import { buildAttestationHtml } from '../cr/attestation.js';

/* Lit une ressource (logo) en data URL pour l'inclure dans le PDF */
async function dataUrlDe(url) {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('logo illisible'));
    fr.readAsDataURL(blob);
  });
}
import { getSignature, saveSignature, removeSignature, lireImageSignature } from '../core/signature-store.js';

const ETAT_TAG = { Conforme: 'okk', Soldé: 'okk', 'En cours': 'wip', 'À traiter': 'urg' };
const ECH_TAG = { 'À jour': 'okk', 'À planifier': 'wip', 'En retard': 'urg' };
const ORDER = { 'En retard': 0, 'À traiter': 1, 'À planifier': 2, 'En cours': 3 };
const today = () => isoLocal();
const flt = { site: '', org: '', type: '', etat: '' };
let open = null;
const sel = new Set(); // observations cochées pour l'attestation (id d'observation)
let sigOpen = false;

/* Attestation : réserve levée et non reprise dans un rapport plus récent */
const attestable = (o) => o.statut === 'Levé' && !o.reprise;

export async function crSuivi(ctx) {
  const { store, st, el, toast, graph, route } = ctx;
  const crs = crFor(graph, store);
  const ro = readOnly(store.role, route, store.rights);
  const peutAttester = ['ra', 'admin'].includes(store.role);
  el.innerHTML = '<div class="sk"></div><div class="sk"></div>';
  try { await crs.loadCR(); } catch (e) {
    el.innerHTML = `<div class="msg err">${ic('alert')}<div><b>Listes CR introuvables.</b> ${esc(e.message)}</div></div>`;
    return;
  }
  const { cr } = crs;
  if (!flt.site && st.site) flt.site = st.site;
  let sig = null;
  try { sig = (await getSignature(st.email)) || null; } catch (e) { sig = null; }

  function rows() {
    const t = today();
    /* Une réserve reprise dans un rapport plus récent (RefOrigine) n'est plus comptée sur l'ancien rapport */
    const repris = new Set(cr.observations.map((o) => o.refOrigine).filter(Boolean));
    const eff = cr.observations.map((o) => (repris.has(o.refObs) && o.statut !== 'Levé' ? { ...o, statut: 'Levé', reprise: true } : o));
    return cr.rapports.filter((r) => st.sites.includes(r.client)).map((r) => {
      const obs = eff.filter((o) => o.rapportKey === r.key);
      return { r, obs, etat: etatRapport(r, eff), ech: etatEcheance(r, cr.rapports, t), pv: prochaineVisite(r), open: obs.filter((o) => o.statut !== 'Levé').length };
    });
  }

  function draw() {
    const all = rows();
    const uniq = (f) => [...new Set(all.map(f).filter(Boolean))].sort();
    const sel_ = (k, label, vals) => `<div class="f"><label>${label}</label><select data-f="${k}"><option value="">Tous</option>${vals.map((v) => `<option${flt[k] === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>`;
    const list = all.filter((x) => (!flt.site || x.r.client === flt.site) && (!flt.org || ORGS[x.r.org] === flt.org) && (!flt.type || x.r.typeControle === flt.type)
      && (!flt.etat || x.etat === flt.etat || x.ech === flt.etat))
      .sort((a, b) => Math.min(ORDER[a.ech] ?? 9, ORDER[a.etat] ?? 9) - Math.min(ORDER[b.ech] ?? 9, ORDER[b.etat] ?? 9) || (a.pv || '').localeCompare(b.pv || ''));
    const nb = (f) => all.filter(f).length;
    el.innerHTML = `<div style="max-width:1200px">
      <div class="stats" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
        <div class="card" style="flex:1"><small class="muted">Rapports suivis</small><h2>${all.length}</h2></div>
        <div class="card" style="flex:1"><small class="muted">Observations ouvertes</small><h2>${all.reduce((s, x) => s + x.open, 0)}</h2></div>
        <div class="card" style="flex:1"><small class="muted">Contrôles en retard</small><h2>${nb((x) => x.ech === 'En retard')}</h2></div>
        <div class="card" style="flex:1"><small class="muted">À planifier (60 j)</small><h2>${nb((x) => x.ech === 'À planifier')}</h2></div>
      </div>
      ${peutAttester ? signaturePanel() : ''}
      <div class="card"><div class="row3">${sel_('site', 'Site', uniq((x) => x.r.client))}${sel_('org', 'Organisme', uniq((x) => ORGS[x.r.org]))}${sel_('type', 'Type de contrôle', uniq((x) => x.r.typeControle))}${sel_('etat', 'État', ['À traiter', 'En cours', 'Soldé', 'Conforme', 'En retard', 'À planifier', 'À jour'])}</div></div>
      ${list.length ? `<div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>Site</th><th>Contrôle</th><th>Visite</th><th>État</th><th>Obs. ouvertes</th><th>Prochaine visite</th><th></th></tr></thead><tbody>
      ${list.map((x) => `<tr data-k="${esc(x.r.key)}" style="cursor:pointer"><td><b>${esc(x.r.client)}</b></td><td>${esc(x.r.typeControle)}<br><small class="muted">${esc(ORGS[x.r.org] || x.r.org)} · ${esc(x.r.numRapport)}</small></td><td>${frDate(x.r.dateVisite)}</td>
        <td><span class="tag ${ETAT_TAG[x.etat]}">${x.etat}</span></td><td class="num">${x.open}/${x.obs.length}</td><td>${frDate(x.pv) || '—'} <span class="tag ${ECH_TAG[x.ech]}">${x.ech}</span></td>
        <td>${safeUrl(x.r.pdfUrl) ? `<a href="${esc(safeUrl(x.r.pdfUrl))}" target="_blank" rel="noopener" title="Ouvrir le PDF">${ic('eye')}</a>` : ''}</td></tr>
        ${open === x.r.key ? `<tr><td colspan="7">${attestationBar(x)}${obsTable(x)}</td></tr>` : ''}`).join('')}
      </tbody></table></div>` : `<div class="empty card"><p>Aucun rapport pour ces filtres.</p>${ro ? '' : '<p class="muted">Importe des rapports depuis « Importer des rapports ».</p>'}</div>`}
    </div>`;
    el.querySelectorAll('[data-f]').forEach((s) => (s.onchange = () => { flt[s.dataset.f] = s.value; draw(); }));
    el.querySelectorAll('tr[data-k]').forEach((tr) => (tr.onclick = (e) => { if (e.target.closest('a, input, button, select')) return; open = open === tr.dataset.k ? null : tr.dataset.k; draw(); }));
    el.querySelectorAll('[data-obs]').forEach((s) => (s.onchange = async () => {
      const f = s.dataset.field;
      try { await crs.updateObs(s.dataset.obs, { [f]: s.value }); toast('Enregistré'); } catch (e) { toast(e.message); }
      draw();
    }));
    el.querySelectorAll('[data-sel]').forEach((c) => (c.onchange = () => { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); draw(); }));
    el.querySelectorAll('[data-selall]').forEach((c) => (c.onchange = () => {
      const x = all.find((a) => a.r.key === c.dataset.selall);
      if (x) x.obs.filter(attestable).forEach((o) => (c.checked ? sel.add(o.id) : sel.delete(o.id)));
      draw();
    }));
    el.querySelectorAll('[data-gen]').forEach((b) => (b.onclick = () => generer(all.find((a) => a.r.key === b.dataset.gen))));
    el.querySelectorAll('[data-pdf]').forEach((b) => (b.onclick = () => telecharger(all.find((a) => a.r.key === b.dataset.pdf))));
    el.querySelectorAll('[data-sigtoggle]').forEach((b) => (b.onclick = () => { sigOpen = !sigOpen; draw(); }));
    el.querySelectorAll('[data-sigsave]').forEach((b) => (b.onclick = enregistrerSignature));
    el.querySelectorAll('[data-sigdel]').forEach((b) => (b.onclick = retirerSignature));
  }

  function signaturePanel() {
    const bouton = `<button class="btn" data-sigtoggle>${sigOpen ? 'Fermer' : 'Ma signature'}</button>`;
    if (!sigOpen) return `<div style="display:flex;justify-content:flex-end;margin-bottom:8px">${bouton}</div>`;
    return `<div class="card" style="margin-bottom:12px">
      <h3>Ma signature pour les attestations</h3>
      <p class="muted"><small>Reste sur cet appareil : elle n'est jamais envoyée à SharePoint. Pour un autre PC, il faut la charger à nouveau.</small></p>
      ${sig ? `<p>${esc(sig.nom)}${sig.fonction ? ' · ' + esc(sig.fonction) : ''}${sig.image ? `<br><img src="${esc(sig.image)}" alt="Signature" style="max-height:70px;margin-top:6px;border:1px solid var(--line, #ddd)">` : ''}</p>` : '<p class="muted">Aucune signature enregistrée sur cet appareil.</p>'}
      <div class="row3">
        <div class="f"><label>Nom du signataire</label><input id="sigNom" value="${esc(sig ? sig.nom : '')}" placeholder="Prénom NOM"></div>
        <div class="f"><label>Fonction</label><input id="sigFonc" value="${esc(sig ? sig.fonction : '')}" placeholder="Responsable d'affaires"></div>
        <div class="f"><label>Signature et cachet (PNG ou JPG)</label><input type="file" id="sigFile" accept="image/png,image/jpeg"></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <button class="btn" data-sigsave>Enregistrer</button>
        ${sig ? '<button class="btn" data-sigdel>Retirer de cet appareil</button>' : ''}
        ${bouton}
      </div>
    </div>`;
  }

  function attestationBar(x) {
    if (!peutAttester) return '';
    const levees = x.obs.filter(attestable);
    if (!levees.length) return '';
    const n = levees.filter((o) => sel.has(o.id)).length;
    return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
      <small class="muted">${n} réserve${n > 1 ? 's' : ''} levée${n > 1 ? 's' : ''} sélectionnée${n > 1 ? 's' : ''}</small>
      <span class="sp"></span>
      <button class="btn" data-gen="${esc(x.r.key)}"${n ? '' : ' disabled'}>Attestation de levée</button>
      <button class="btn" data-pdf="${esc(x.r.key)}"${n ? '' : ' disabled'}>Télécharger le PDF</button>
    </div>`;
  }

  function obsTable(x) {
    const obs = x.obs;
    if (!obs.length) return '<p class="muted">Aucune observation : contrôle conforme.</p>';
    const levees = obs.filter(attestable);
    const tousCoches = levees.length > 0 && levees.every((o) => sel.has(o.id));
    const colSel = peutAttester ? `<th>${levees.length ? `<input type="checkbox" data-selall="${esc(x.r.key)}" title="Tout cocher"${tousCoches ? ' checked' : ''}>` : ''}</th>` : '';
    return `<table><thead><tr>${colSel}<th>Réf.</th><th>Localisation</th><th>Constat</th><th>1er signal.</th><th>Statut</th><th>Devis</th></tr></thead><tbody>${obs.map((o) => `<tr>
      ${peutAttester ? `<td>${attestable(o) ? `<input type="checkbox" data-sel="${esc(o.id)}"${sel.has(o.id) ? ' checked' : ''}>` : ''}</td>` : ''}
      <td><small>${esc(o.refObs)}</small>${o.recurrente ? '<br><span class="tag urg">Récurrente</span>' : ''}</td><td>${esc(o.localisation)}</td>
      <td>${esc(o.constat)}${o.preconisation ? `<br><small class="muted">${esc(o.preconisation)}</small>` : ''}</td><td>${frDate(o.datePremierSignalement) || '—'}</td>
      <td>${o.reprise ? '<span class="tag neu">Reprise au rapport suivant</span>' : ro ? esc(o.statut) + (o.dateLevee ? `<br><small class="muted">${frDate(o.dateLevee)}</small>` : '') : `<select data-obs="${o.id}" data-field="statut">${STATUTS.map((s) => `<option${s === o.statut ? ' selected' : ''}>${s}</option>`).join('')}</select>${o.dateLevee ? `<br><small class="muted">levée le ${frDate(o.dateLevee)}</small>` : ''}`}</td>
      <td>${ro ? esc(o.devisRef || '—') : `<input data-obs="${o.id}" data-field="devisRef" value="${esc(o.devisRef)}" placeholder="n° devis" style="width:110px">`}</td></tr>`).join('')}</tbody></table>`;
  }

  async function enregistrerSignature() {
    const nom = document.getElementById('sigNom').value.trim();
    const fonction = document.getElementById('sigFonc').value.trim();
    const fichier = document.getElementById('sigFile').files[0];
    if (!nom) { toast('Indique ton nom'); return; }
    try {
      const image = fichier ? await lireImageSignature(fichier) : (sig && sig.image) || '';
      if (!image) { toast('Charge l\'image de la signature et du cachet'); return; }
      sig = { nom, fonction, image };
      await saveSignature(st.email, sig);
      sigOpen = true; // le panneau reste ouvert pour voir la signature enregistrée
      toast('Signature enregistrée sur cet appareil');
    } catch (e) { toast(e.message); }
    draw();
  }

  async function retirerSignature() {
    if (!window.confirm('Retirer ta signature de cet appareil ?')) return;
    try {
      await removeSignature(st.email);
      sig = null;
      toast('Signature retirée de cet appareil');
    } catch (e) { toast(e.message); }
    draw();
  }

  const logoUrl = () => new URL('attestation/logo-se3m.png', document.baseURI).href;

  async function telecharger(x) {
    if (!x) return;
    if (!sig || !sig.image) { sigOpen = true; toast('Enregistre d\'abord ta signature'); draw(); return; }
    const chosen = x.obs.filter((o) => attestable(o) && sel.has(o.id));
    if (!chosen.length) { toast('Coche au moins une réserve levée'); return; }
    try {
      const logoDataUrl = await dataUrlDe(logoUrl());
      const { genererAttestationPdf } = await import('../cr/attestation-pdf.js'); // outil PDF lourd : chargé seulement ici
      await genererAttestationPdf({ rapport: x.r, observations: chosen, signataire: sig, date: today(), logoDataUrl });
    } catch (e) { toast('PDF impossible : ' + e.message); }
  }

  function generer(x) {
    if (!x) return;
    if (!sig || !sig.image) { sigOpen = true; toast('Enregistre d\'abord ta signature'); draw(); return; }
    const chosen = x.obs.filter((o) => attestable(o) && sel.has(o.id));
    if (!chosen.length) { toast('Coche au moins une réserve levée'); return; }
    const html = buildAttestationHtml({ rapport: x.r, observations: chosen, signataire: sig, date: today(), logoUrl: logoUrl() });
    const w = window.open('', '_blank');
    if (!w) { toast('Autorise les fenêtres pop-up pour afficher l\'attestation'); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  draw();
}
