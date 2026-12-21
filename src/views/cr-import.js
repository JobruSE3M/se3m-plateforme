/* Import des rapports de contrôles réglementaires : fichiers ou dossier entier -> lecture -> vérification -> enregistrement. */
import { esc, frDate } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { pdfToLines } from '../cr/pdf-text.js';
import { parseReport } from '../cr/parse.js';
import { ORGS, normText, prochaineVisite, obsRef } from '../cr/model.js';
import { matchObs, resolveSite } from '../cr/match.js';
import { crFor } from '../cr/session.js';
import { loadXlsx, readWorkbook } from '../core/xlsx-load.js';
import { isBvLinkHeaders, parseBvLinkRows } from '../cr/parse-bv-xlsx.js';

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
  // Observations introuvables dans le PDF : vérification et avis obligatoires aussi.
  const reviewed = (b) => !b.parsed || !(b.parsed.observations.length || b.parsed.obsNonLues) || !!b.relu;
  const avisOk = (b) => !b.parsed || !b.parsed.obsNonLues || !!b.parsed.avisGeneral;
  // Saisie manuelle : organisme, numéro et date de visite obligatoires avant l'enregistrement.
  // Le type de contrôle est obligatoire : il fixe la périodicité (prochaine visite) et le rapprochement des observations.
  // Un rapport déjà enregistré (même organisme et même N°) ne peut pas être ressaisi.
  const dupManual = (b) => !!(b.manual && b.parsed.org && b.parsed.numRapport && cr.rapports.some((r) => r.key === `${b.parsed.org}|${b.parsed.numRapport}`));
  const manualOk = (b) => !b.manual || !!(b.parsed.org && b.parsed.typeControle && b.parsed.numRapport && b.parsed.dateVisite && !dupManual(b));
  const ready = (b) => b.state === 'pret' && !b.saving && b.client && !pendingDoubt(b) && reviewed(b) && avisOk(b) && manualOk(b);

  function refreshRefs(b) {
    for (const o of b.parsed.observations) o.refObs = obsRef(b.parsed.org || 'Autre', b.parsed.numRapport, o.n);
    computeMatches(b);
  }
  const dup = (b) => cr.rapports.some((r) => r.key === `${b.parsed.org}|${b.parsed.numRapport}`);

  function receive(b, p, client) {
    b.parsed = p;
    b.client = client;
    b.state = dup(b) ? 'fait' : 'pret';
    if (b.state === 'fait') {
      const n = crs.missingObs(p).length;
      if (n) { // rapport incomplet dans SharePoint : on peut ajouter ce qui manque
        b.state = 'pret';
        b.client = cr.rapports.find((r) => r.key === `${p.org}|${p.numRapport}`).client || client;
        p.warnings = [...(p.warnings || []), `Rapport déjà importé, mais ${n} observation${n > 1 ? 's' : ''} sur ${p.observations.length} ${n > 1 ? 'manquent' : 'manque'} dans SharePoint. Relis puis enregistre : seules les manquantes seront ajoutées.`];
      } else b.msg = 'Déjà importé : ignoré.';
    }
    computeMatches(b);
  }

  async function addFiles(files) {
    const pdfs = [...files].filter((f) => /\.pdf$/i.test(f.name));
    const xlsx = [...files].filter((f) => /\.xlsx$/i.test(f.name));
    if (!pdfs.length && !xlsx.length) { toast('Aucun PDF ni export Excel dans la sélection'); return; }
    const items = pdfs.map((f) => ({ id: Math.random().toString(36).slice(2), name: f.name, path: f.webkitRelativePath || f.name, file: f, state: 'lecture' }));
    batch = [...items, ...batch];
    draw();
    for (const f of xlsx) await addXlsx(f);
    for (const b of items) {
      try {
        const { lines, hasText } = await pdfToLines(await b.file.arrayBuffer());
        const p = parseReport(lines, { hasText });
        if (p.format === 'inconnu') { b.state = 'inconnu'; b.msg = p.reason; }
        else {
          // Site = celui affiché en haut (le portail sur lequel on est). Le site lu dans le rapport ne sert qu'à avertir en cas d'écart.
          const guess = resolveSite(p.nomRapport, cr.sites) || siteFromPath(b.path, st.sites);
          receive(b, p, st.site || guess);
          b.siteWarn = guess && st.site && guess !== st.site ? guess : null;
        }
      } catch (e) { b.state = 'erreur'; b.msg = e.message; }
      delete b.file;
      draw();
    }
  }

  /* Export Excel BV Link : un export = plusieurs rapports (un par N° d'intervention), chacun avec son site lu dans la colonne Site. */
  async function addXlsx(file) {
    const base = { id: Math.random().toString(36).slice(2), name: file.name, path: file.name };
    try {
      const X = await loadXlsx();
      const wb = await readWorkbook(file);
      const rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null });
      if (!rows.length || !isBvLinkHeaders(Object.keys(rows[0]))) {
        batch.unshift({ ...base, state: 'inconnu', msg: 'Excel non reconnu : seuls les exports BV Link (Liste des observations et réserves) sont lus.' });
        draw();
        return;
      }
      const { reports, skipped } = parseBvLinkRows(rows);
      const nouveaux = reports.map((p) => {
        const b = { ...base, id: Math.random().toString(36).slice(2), path: `${file.name} · ${p.numRapport} · ${p.nomRapport}`, state: 'lecture' };
        receive(b, p, resolveSite(p.nomRapport, cr.sites) || '');
        if (!b.client) b.msg = `Site « ${p.nomRapport} » introuvable dans les sites GMAO : choisis-le.`;
        return b;
      });
      batch.unshift(...nouveaux);
      if (skipped) toast(`${skipped} ligne${skipped > 1 ? 's' : ''} écartée${skipped > 1 ? 's' : ''} (KO - Doublon ou ligne vide)`);
    } catch (e) {
      batch.unshift({ ...base, state: 'erreur', msg: e.message });
    }
    draw();
  }

  async function save(b) {
    if (b.saving) return; // double clic : un seul enregistrement
    b.saving = true; draw();
    try {
      const r = await crs.importReport(b.parsed, { client: b.client, pdfUrl: b.pdfUrl || '', links: b.links });
      b.state = 'fait';
      b.msg = r.created.rapport ? `Enregistré : 1 rapport, ${r.created.obs} observation${r.created.obs > 1 ? 's' : ''}.`
        : r.created.obs ? `Rapport complété : ${r.created.obs} observation${r.created.obs > 1 ? 's' : ''} manquante${r.created.obs > 1 ? 's' : ''} ajoutée${r.created.obs > 1 ? 's' : ''}.` : r.skipped.join(' ');
    } catch (e) { b.msg = e.message; toast(e.message); }
    b.saving = false;
    draw();
  }

  const TAG = { lecture: ['neu', 'Lecture…'], pret: ['wip', 'À vérifier'], inconnu: ['urg', 'Format inconnu'], erreur: ['urg', 'Erreur'], fait: ['okk', 'Fait'] };
  const MK = { code: ['okk', 'Même réserve (code)'], sur: ['okk', 'Récurrente'], doute: ['wip', 'À confirmer'], aucun: ['neu', 'Nouvelle'] };

  const MANUAL_ORGS = ['BV', 'Socotec', 'Qualiconsult'];
  const AVIS = ['', 'Satisfaisant', 'Non satisfaisant', 'Vérification partielle'];

  /* Carte de saisie manuelle : pour les rapports dont le modèle n'est pas lu (ex. Franklin). */
  function manualCard(b) {
    const p = b.parsed;
    const head = `<h3 style="display:flex;gap:8px;align-items:center">${ic('folder')}<span>${esc(b.path)}</span><span class="sp"></span><span class="tag wip">Saisie manuelle</span></h3>`;
    const orgOpts = `<option value="">Choisir…</option>` + MANUAL_ORGS.map((o) => `<option value="${o}"${p.org === o ? ' selected' : ''}>${esc(ORGS[o])}</option>`).join('');
    const avisOpts = AVIS.map((a) => `<option value="${a}"${p.avisGeneral === a ? ' selected' : ''}>${a || 'Choisir…'}</option>`).join('');
    const siteOpts = `<option value="">Choisir le site GMAO…</option>` + st.sites.map((s) => `<option${s === b.client ? ' selected' : ''}>${esc(s)}</option>`).join('');
    const obsRows = p.observations.map((o, i) => `<tr><td class="num">${o.n}</td>
      <td><input data-mo="${b.id}|${i}|localisation" value="${esc(o.localisation)}"></td>
      <td><input data-mo="${b.id}|${i}|constat" value="${esc(o.constat)}"></td>
      <td><input type="date" data-mo="${b.id}|${i}|datePremierSignalement" value="${o.datePremierSignalement || ''}"></td>
      <td><button class="btn" data-mdel="${b.id}|${i}">Retirer</button></td></tr>`).join('');
    return `<div class="card">${head}
      <div class="row3">
        <div class="f"><label><span class="req">*</span>Organisme</label><select data-m="${b.id}|org">${orgOpts}</select></div>
        <div class="f"><label><span class="req">*</span>Type de contrôle <small class="muted">(fixe la périodicité)</small></label><input list="crTypes" data-m="${b.id}|typeControle" value="${esc(p.typeControle)}" placeholder="ex. Gaz, Chauffage, Électricité, Levage, Sécurité incendie">
          <datalist id="crTypes"><option value="Gaz"></option><option value="Chauffage"></option><option value="Électricité"></option><option value="Levage"></option><option value="Sécurité incendie"></option><option value="Aération et assainissement"></option><option value="Ventilation"></option><option value="Portes et portails"></option></datalist></div>
        <div class="f"><label><span class="req">*</span>N° rapport</label><input data-m="${b.id}|numRapport" value="${esc(p.numRapport)}"></div>
      </div>
      <div class="row3">
        <div class="f"><label><span class="req">*</span>Date de visite</label><input type="date" data-m="${b.id}|dateVisite" value="${p.dateVisite || ''}"></div>
        <div class="f"><label>Avis</label><select data-m="${b.id}|avisGeneral">${avisOpts}</select></div>
        <div class="f"><label>Nom du rapport</label><input data-m="${b.id}|nomRapport" value="${esc(p.nomRapport)}"></div>
      </div>
      <div class="row2">
        <div class="f"><label><span class="req">*</span>Site GMAO</label><select data-site="${b.id}">${siteOpts}</select></div>
        <div class="f"><label>Lien Dropbox du PDF (facultatif)</label><input data-url="${b.id}" value="${esc(b.pdfUrl || '')}" placeholder="https://www.dropbox.com/…"></div>
      </div>
      ${p.observations.length ? `<div style="overflow:auto"><table><thead><tr><th>N°</th><th>Localisation / point</th><th>Constat</th><th>1er signalement</th><th></th></tr></thead><tbody>${obsRows}</tbody></table></div>` : '<p class="muted">Aucune observation : le rapport sera enregistré comme conforme.</p>'}
      <button class="btn" data-madd="${b.id}">${ic('plus')}Ajouter une observation</button>
      ${p.observations.length ? `<label style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" data-relu="${b.id}"${b.relu ? ' checked' : ''}> J'ai relu chaque observation contre le PDF</label>` : ''}
      <div style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:8px"><small class="muted">${esc(!b.client ? 'Choisis le site pour pouvoir enregistrer.' : dupManual(b) ? 'Ce rapport (même organisme et même N°) est déjà enregistré.' : !manualOk(b) ? 'Organisme, type de contrôle, N° de rapport et date de visite sont obligatoires.' : !reviewed(b) ? 'Coche « J\'ai relu » après avoir saisi les observations.' : '')}</small>
      <button class="btn pri" data-save="${b.id}"${ready(b) ? '' : ' disabled'}>${ic('check')}Enregistrer</button></div>
    </div>`;
  }

  function card(b) {
    const [tc, tl] = TAG[b.state];
    const head = `<h3 style="display:flex;gap:8px;align-items:center">${ic('folder')}<span>${esc(b.path)}</span><span class="sp"></span><span class="tag ${tc}">${tl}</span></h3>`;
    if (!b.parsed) return `<div class="card">${head}${b.msg ? `<p class="muted">${esc(b.msg)}</p>` : ''}${b.state === 'inconnu' ? `<div style="margin-top:8px"><button class="btn" data-manual="${b.id}">${ic('plus')}Saisir à la main</button></div>` : ''}</div>`;
    if (b.manual && b.state !== 'fait') return manualCard(b);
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
      ${b.siteWarn ? `<div class="msg warn">${ic('alert')}<div>Ce rapport semble être du site « ${esc(b.siteWarn)} », mais tu es sur « ${esc(st.site)} ». Il sera enregistré pour « ${esc(b.client)} » : change le site si ce n'est pas le bon.</div></div>` : ''}
      <div class="row3">
        <div class="f"><label>Organisme</label><input disabled value="${esc(ORGS[p.org])}"></div>
        <div class="f"><label>Type de contrôle</label><input data-m="${b.id}|typeControle" value="${esc(p.typeControle)}"${b.state === 'fait' ? ' disabled' : ''}></div>
        <div class="f"><label>N° rapport</label><input data-m="${b.id}|numRapport" value="${esc(p.numRapport)}"${b.state === 'fait' ? ' disabled' : ''}></div>
        <div class="f"><label>Date de visite</label><input type="date" data-m="${b.id}|dateVisite" value="${p.dateVisite || ''}"${b.state === 'fait' ? ' disabled' : ''}></div>
        <div class="f"><label>Avis</label><select data-m="${b.id}|avisGeneral"${b.state === 'fait' ? ' disabled' : ''}>${AVIS.map((a) => `<option value="${a}"${p.avisGeneral === a ? ' selected' : ''}>${a || 'Choisir…'}</option>`).join('')}</select></div>
        <div class="f"><label>Prochaine visite</label><input disabled value="${frDate(pv) || 'à saisir'}"></div>
      </div>
      <div class="row2">
        <div class="f"><label><span class="req">*</span>Site GMAO <small class="muted">(lu : ${esc(p.nomRapport)})</small></label><select data-site="${b.id}"${b.state === 'fait' ? ' disabled' : ''}>${opts}</select></div>
        <div class="f"><label>Lien Dropbox du PDF (facultatif)</label><input data-url="${b.id}" value="${esc(b.pdfUrl || '')}" placeholder="https://www.dropbox.com/…"${b.state === 'fait' ? ' disabled' : ''}></div>
      </div>
      ${p.observations.length ? `<div style="overflow:auto"><table><thead><tr><th>N°</th><th>Localisation / point</th><th>Constat / préconisation</th><th>1er signalement</th><th>Suivi</th></tr></thead><tbody>${rows}</tbody></table></div>` : p.obsNonLues ? `<div class="msg warn">${ic('alert')}<div>Aucune observation n'a pu être lue dans ce PDF. Ouvre-le : s'il contient des observations, ne l'enregistre pas ici.</div></div>` : '<p class="muted">Aucune observation : le rapport sera enregistré comme conforme.</p>'}
      ${(p.observations.length || p.obsNonLues) && b.state === 'pret' ? `<label style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" data-relu="${b.id}"${b.relu ? ' checked' : ''}> ${p.obsNonLues ? 'J\'ai vérifié dans le PDF : il n\'y a aucune observation' : 'J\'ai relu chaque observation contre le PDF'}</label>` : ''}
      <div style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:8px"><small class="muted">${esc(b.msg || (!b.client ? 'Choisis le site pour pouvoir enregistrer.' : pendingDoubt(b) ? 'Tranche les observations « À confirmer ».' : !reviewed(b) ? (b.parsed.obsNonLues ? 'Vérifie le PDF, puis coche la case.' : 'Coche « J\'ai relu » après avoir vérifié les observations.') : !avisOk(b) ? 'Choisis l\'avis écrit dans le PDF.' : ''))}</small>
      ${b.state === 'pret' ? `<button class="btn pri" data-save="${b.id}"${ready(b) ? '' : ' disabled'}>${ic('check')}Enregistrer</button>` : ''}</div>
    </div>`;
  }

  function draw() {
    const nReady = batch.filter(ready).length;
    const w = store.canWrite(st.site);
    el.innerHTML = `<div class="form" style="max-width:1100px">
      ${w.ok ? '' : `<div class="note">${ic('lock')}${esc(w.why)}</div>`}
      <div class="card" id="drop" style="text-align:center;border-style:dashed">
        <p>${ic('up', 22)}<br>Glisse ici des rapports PDF (Bureau Veritas, Socotec, Qualiconsult) ou un export Excel BV Link, ou :</p>
        <label class="btn">${ic('plus')}Choisir des fichiers<input type="file" id="fFiles" accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple hidden></label>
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
    el.querySelectorAll('[data-manual]').forEach((x) => (x.onclick = () => {
      const b = byId(x.dataset.manual);
      b.manual = true; b.state = 'pret'; b.msg = ''; b.links = {}; b.relu = false; b.client = st.site || b.client;
      b.parsed = { org: '', typeControle: '', numRapport: '', dateVisite: null, dateRapport: null, avisGeneral: '', nomRapport: '', prochaineVisite: null, observations: [], warnings: [] };
      b.matches = {};
      draw();
    }));
    el.querySelectorAll('[data-m]').forEach((i) => (i.onchange = () => {
      const [id, f] = i.dataset.m.split('|'); const b = byId(id);
      b.parsed[f] = i.value; if (f === 'dateVisite' && !i.value) b.parsed[f] = null;
      if (f === 'org' || f === 'numRapport') refreshRefs(b);
      draw();
    }));
    el.querySelectorAll('[data-mo]').forEach((i) => (i.onchange = () => {
      const [id, idx, f] = i.dataset.mo.split('|'); const b = byId(id);
      const o = b.parsed.observations[Number(idx)];
      o[f] = f === 'datePremierSignalement' ? (i.value || null) : i.value;
      if (f === 'localisation') o.pointVerifie = i.value;
      refreshRefs(b); draw();
    }));
    el.querySelectorAll('[data-madd]').forEach((x) => (x.onclick = () => {
      const b = byId(x.dataset.madd);
      b.parsed.observations.push({ n: b.parsed.observations.length + 1, codeObs: null, refObs: null, localisation: '', pointVerifie: '', constat: '', preconisation: '', datePremierSignalement: null, dejaSignale: null });
      refreshRefs(b); draw();
    }));
    el.querySelectorAll('[data-mdel]').forEach((x) => (x.onclick = () => {
      const [id, idx] = x.dataset.mdel.split('|'); const b = byId(id);
      b.parsed.observations.splice(Number(idx), 1);
      b.parsed.observations.forEach((o, k) => { o.n = k + 1; });
      refreshRefs(b); draw();
    }));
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
