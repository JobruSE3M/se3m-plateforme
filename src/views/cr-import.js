/* Import des rapports de contrôles réglementaires : fichiers ou dossier entier -> lecture -> vérification -> enregistrement. */
import { esc, frDate } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { pdfToLines } from '../cr/pdf-text.js';
import { parseReport } from '../cr/parse.js';
import { ORGS, normText, prochaineVisite } from '../cr/model.js';
import { matchObs, resolveSite } from '../cr/match.js';
import { crFor } from '../cr/session.js';

let batch = [];   // { id, name, path, state: 'lecture'|'pret'|'inconnu'|'fait'|'erreur', parsed, client, pdfUrl, links, matches, msg }

/* Site deviné depuis le chemin du dossier (dossier Dropbox du site) */
export function siteFromPath(path, sites) {
  const segs = String(path || '').split('/').slice(0, -1).map(normText).filter(Boolean);
  return sites.find((s) => segs.some((g) => g && (g === normText(s) || g.includes(normText(s)) || normText(s).includes(g)))) || '';
}

export async function crImport(ctx) {
  const { store, st, el, toast, graph } = ctx;
  const crs = crFor(graph, store);
  if (!crs.cr.loaded) {
    el.innerHTML = '<div class="sk"></div><div class="sk"></div>';
    try { await crs.loadCR(); } catch (e) {
      el.innerHTML = `<div class="msg err">${ic('alert')}<div><b>Listes CR introuvables.</b> ${esc(e.message)}<br>Les listes GS_CR_Rapports, GS_CR_Observations et GS_CR_Sites doivent exister sur le site GestionDeSite.</div></div>`;
      return;
    }
  }
  const { cr } = crs;

  function computeMatches(b) {
    b.matches = {};
    b.links = b.links || {};
    for (const o of b.parsed.observations) {
      const m = matchObs(o, { client: b.client, typeControle: b.parsed.typeControle }, cr.observations);
      b.matches[o.n] = m;
      if ((m.kind === 'code' || m.kind === 'sur') && !(o.n in b.links)) b.links[o.n] = { refOrigine: m.candidate.refObs, datePremierSignalement: m.candidate.datePremierSignalement };
    }
  }
  const pendingDoubt = (b) => b.parsed.observations.some((o) => b.matches[o.n] && b.matches[o.n].kind === 'doute' && !(o.n in b.links));
  // Relecture obligatoire : le lecteur propose, l'humain confirme les observations contre le PDF.
  const reviewed = (b) => !b.parsed || !b.parsed.observations.length || !!b.relu;
  const ready = (b) => b.state === 'pret' && b.client && !pendingDoubt(b) && reviewed(b);
  const dup = (b) => cr.rapports.some((r) => r.key === `${b.parsed.org}|${b.parsed.numRapport}`);

  async function addFiles(files) {
    const pdfs = [...files].filter((f) => /\.pdf$/i.test(f.name));
    if (!pdfs.length) { toast('Aucun PDF dans la sélection'); return; }
    const items = pdfs.map((f) => ({ id: Math.random().toString(36).slice(2), name: f.name, path: f.webkitRelativePath || f.name, file: f, state: 'lecture' }));
    batch = [...items, ...batch];
    draw();
    for (const b of items) {
      try {
        const { lines, hasText } = await pdfToLines(await b.file.arrayBuffer());
        const p = parseReport(lines, { hasText });
        if (p.format === 'inconnu') { b.state = 'inconnu'; b.msg = p.reason; }
        else {
          b.parsed = p;
          b.client = resolveSite(p.nomRapport, cr.sites) || siteFromPath(b.path, st.sites);
          b.state = dup(b) ? 'fait' : 'pret';
          if (b.state === 'fait') b.msg = 'Déjà importé : ignoré.';
          computeMatches(b);
        }
      } catch (e) { b.state = 'erreur'; b.msg = e.message; }
      delete b.file;
      draw();
    }
  }

  async function save(b) {
    try {
      const r = await crs.importReport(b.parsed, { client: b.client, pdfUrl: b.pdfUrl || '', links: b.links });
      b.state = 'fait';
      b.msg = r.created.rapport ? `Enregistré : 1 rapport, ${r.created.obs} observation${r.created.obs > 1 ? 's' : ''}.` : r.skipped.join(' ');
    } catch (e) { b.msg = e.message; toast(e.message); }
    draw();
  }

  const TAG = { lecture: ['neu', 'Lecture…'], pret: ['wip', 'À vérifier'], inconnu: ['urg', 'Format inconnu'], erreur: ['urg', 'Erreur'], fait: ['okk', 'Fait'] };
  const MK = { code: ['okk', 'Même réserve (code)'], sur: ['okk', 'Récurrente'], doute: ['wip', 'À confirmer'], aucun: ['neu', 'Nouvelle'] };

  function card(b) {
    const [tc, tl] = TAG[b.state];
    const head = `<h3 style="display:flex;gap:8px;align-items:center">${ic('folder')}<span>${esc(b.path)}</span><span class="sp"></span><span class="tag ${tc}">${tl}</span></h3>`;
    if (!b.parsed) return `<div class="card">${head}${b.msg ? `<p class="muted">${esc(b.msg)}</p>` : ''}</div>`;
    const p = b.parsed;
    const opts = `<option value="">Choisir le site GMAO…</option>` + st.sites.map((s) => `<option${s === b.client ? ' selected' : ''}>${esc(s)}</option>`).join('');
    const rows = p.observations.map((o) => {
      const m = b.matches[o.n] || { kind: 'aucun' };
      const linked = b.links[o.n];
      const [mc, ml] = m.kind === 'doute' && o.n in b.links ? (linked ? ['okk', 'Récurrente (confirmée)'] : ['neu', 'Nouvelle (confirmée)']) : MK[m.kind];
      const doubt = m.kind === 'doute' && !(o.n in b.links)
        ? `<div class="muted" style="margin-top:4px">Ressemble à : « ${esc(m.candidate.constat)} » (${esc(m.candidate.refObs)})<br><button class="btn" data-same="${b.id}:${o.n}">Même réserve</button> <button class="btn" data-new="${b.id}:${o.n}">Nouvelle</button></div>` : '';
      return `<tr><td class="num">${o.n}</td><td>${esc(o.localisation)}<br><small class="muted">${esc(o.pointVerifie)}</small></td><td>${esc(o.constat)}${o.preconisation ? `<br><small class="muted">${esc(o.preconisation)}</small>` : ''}${doubt}</td><td>${frDate((linked && linked.datePremierSignalement) || o.datePremierSignalement) || '—'}</td><td><span class="tag ${mc}">${ml}</span></td></tr>`;
    }).join('');
    const pv = prochaineVisite(p);
    return `<div class="card">${head}
      ${p.warnings.map((w) => `<div class="msg warn">${ic('alert')}<div>${esc(w)}</div></div>`).join('')}
      <div class="row3">
        <div class="f"><label>Organisme</label><input disabled value="${esc(ORGS[p.org])}"></div>
        <div class="f"><label>Type de contrôle</label><input disabled value="${esc(p.typeControle)}"></div>
        <div class="f"><label>N° rapport</label><input disabled value="${esc(p.numRapport)}"></div>
        <div class="f"><label>Date de visite</label><input disabled value="${frDate(p.dateVisite)}"></div>
        <div class="f"><label>Avis</label><input disabled value="${esc(p.avisGeneral)}"></div>
        <div class="f"><label>Prochaine visite</label><input disabled value="${frDate(pv) || 'à saisir'}"></div>
      </div>
      <div class="row2">
        <div class="f"><label><span class="req">*</span>Site GMAO <small class="muted">(lu : ${esc(p.nomRapport)})</small></label><select data-site="${b.id}"${b.state === 'fait' ? ' disabled' : ''}>${opts}</select></div>
        <div class="f"><label>Lien Dropbox du PDF (facultatif)</label><input data-url="${b.id}" value="${esc(b.pdfUrl || '')}" placeholder="https://www.dropbox.com/…"${b.state === 'fait' ? ' disabled' : ''}></div>
      </div>
      ${p.observations.length ? `<div style="overflow:auto"><table><thead><tr><th>N°</th><th>Localisation / point</th><th>Constat / préconisation</th><th>1er signalement</th><th>Suivi</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Aucune observation : le rapport sera enregistré comme conforme.</p>'}
      ${p.observations.length && b.state === 'pret' ? `<label style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" data-relu="${b.id}"${b.relu ? ' checked' : ''}> J'ai relu chaque observation contre le PDF</label>` : ''}
      <div style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:8px"><small class="muted">${esc(b.msg || (!b.client ? 'Choisis le site pour pouvoir enregistrer.' : pendingDoubt(b) ? 'Tranche les observations « À confirmer ».' : !reviewed(b) ? 'Coche « J\'ai relu » après avoir vérifié les observations.' : ''))}</small>
      ${b.state === 'pret' ? `<button class="btn pri" data-save="${b.id}"${ready(b) ? '' : ' disabled'}>${ic('check')}Enregistrer</button>` : ''}</div>
    </div>`;
  }

  function draw() {
    const nReady = batch.filter(ready).length;
    const w = store.canWrite(st.site);
    el.innerHTML = `<div class="form" style="max-width:1100px">
      ${w.ok ? '' : `<div class="note">${ic('lock')}${esc(w.why)}</div>`}
      <div class="card" id="drop" style="text-align:center;border-style:dashed">
        <p>${ic('up', 22)}<br>Glisse ici des rapports PDF (Bureau Veritas, Socotec, Qualiconsult), ou :</p>
        <label class="btn">${ic('plus')}Choisir des fichiers<input type="file" id="fFiles" accept=".pdf,application/pdf" multiple hidden></label>
        <label class="btn">${ic('folder')}Choisir un dossier<input type="file" id="fDir" webkitdirectory multiple hidden></label>
        <p class="muted"><small>Les PDF restent sur ton PC : ils sont lus dans le navigateur, seules les données sont enregistrées. Un rapport déjà importé est ignoré.</small></p>
      </div>
      ${batch.length ? `<div style="display:flex;gap:8px;align-items:center;margin:10px 0"><b>${batch.length} fichier${batch.length > 1 ? 's' : ''}</b><span class="sp"></span><button class="btn" id="clr">Vider la liste</button><button class="btn pri" id="saveAll"${nReady ? '' : ' disabled'}>${ic('check')}Enregistrer les ${nReady} prêts</button></div>` : ''}
      ${batch.map(card).join('')}
    </div>`;

    el.querySelector('#fFiles').onchange = (e) => addFiles(e.target.files);
    el.querySelector('#fDir').onchange = (e) => addFiles(e.target.files);
    const drop = el.querySelector('#drop');
    drop.ondragover = (e) => { e.preventDefault(); };
    drop.ondrop = (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); };
    const byId = (id) => batch.find((x) => x.id === id);
    el.querySelectorAll('[data-site]').forEach((s) => (s.onchange = () => { const b = byId(s.dataset.site); b.client = s.value; b.links = {}; computeMatches(b); draw(); }));
    el.querySelectorAll('[data-url]').forEach((i) => (i.onchange = () => { byId(i.dataset.url).pdfUrl = i.value.trim(); }));
    el.querySelectorAll('[data-relu]').forEach((c) => (c.onchange = () => { byId(c.dataset.relu).relu = c.checked; draw(); }));
    el.querySelectorAll('[data-same]').forEach((x) => (x.onclick = () => { const [id, n] = x.dataset.same.split(':'); const b = byId(id); const c = b.matches[n].candidate; b.links[n] = { refOrigine: c.refObs, datePremierSignalement: c.datePremierSignalement }; draw(); }));
    el.querySelectorAll('[data-new]').forEach((x) => (x.onclick = () => { const [id, n] = x.dataset.new.split(':'); byId(id).links[n] = null; draw(); }));
    el.querySelectorAll('[data-save]').forEach((x) => (x.onclick = () => save(byId(x.dataset.save))));
    const all = el.querySelector('#saveAll');
    if (all) all.onclick = async () => { for (const b of batch.filter(ready)) await save(b); };
    const clr = el.querySelector('#clr');
    if (clr) clr.onclick = () => { batch = batch.filter((b) => b.state === 'lecture'); draw(); };
  }

  draw();
}
