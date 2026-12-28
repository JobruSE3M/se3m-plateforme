/* Éditeur de rapport (copie de la maquette Atelier) : données réelles.
   Lit les listes SharePoint du site via window.StudioAPI (webapi.js du studio, jeton de la plateforme),
   calcule les blocs (tableaux, graphiques, KPI, plannings) et enregistre le rapport dans GS_StudioConfigs. */
(function () {
  // En-tête : menus déroulants au-dessus de la page et des volets ; SharePoint, Exporter, Enregistrer à droite.
  document.head.insertAdjacentHTML('beforeend', '<style>header{position:relative;z-index:30}.acts{flex:1 1 auto}.acts [data-pop=spPop],body.rs .acts [data-pop=expPop]{margin-left:auto}#perPop{left:0;right:auto}.pop.g{background:var(--on)}@media(max-width:760px){.acts [data-pop=perPop]{flex:1 1 calc(100% - 100px)}}</style>');
  const API = (p, o) => window.StudioAPI(p, o);
  let HOST = null; try { HOST = window.parent !== window && window.parent.SE3M_HOST; } catch (e) { HOST = null; }
  const q = new URLSearchParams(location.search);
  // Export présentation : rapport et données figés, embarqués dans le fichier (pas de SharePoint)
  const SNAP = window.SE3M_SNAPSHOT_TXT ? JSON.parse(window.SE3M_SNAPSHOT_TXT, (k, v) => (v && typeof v === 'object' && '__d' in v ? new Date(v.__d) : v)) : null;
  const MOISL = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOISC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const pad = (n) => String(n).padStart(2, '0');
  const fd = (d) => d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '';
  const hn = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const num = (v) => { if (v == null || v === '') return null; const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
  const fr = (v, dec = 1) => (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('fr-FR');
  const parisFmt = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  function pdate(v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    const s = String(v);
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (m) return new Date(+m[1], m[2] - 1, +m[3]);
    m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s); if (m) return new Date(+m[3], m[2] - 1, +m[1]);
    const d = new Date(s); if (isNaN(d)) return null;
    const [y, mo, da] = parisFmt.format(d).split('-'); return new Date(+y, mo - 1, +da);
  }
  function weekMonday(y, w) { const j4 = new Date(y, 0, 4), d = (j4.getDay() || 7); const mon = new Date(y, 0, 4 - d + 1); mon.setDate(mon.getDate() + (w - 1) * 7); return mon; }
  function isoWeek(date) { const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())); const day = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return [d.getUTCFullYear(), Math.ceil(((d - y0) / 864e5 + 1) / 7)]; }

  /* ---------- site et périodes ---------- */
  const site = SNAP ? SNAP.site || '' : q.get('site') || (HOST && HOST.site) || '';
  const shortSite = String(site).replace(/\s*-\s*\d{3,6}\s*$/, '').trim();
  const code = (/(\d{3,6})\s*$/.exec(site) || [])[1] || '';
  const mEnd = (y, m) => new Date(y, m + 1, 0);
  const PER = {}, opts = { formats: {}, cumStart: 0, dju: null };
  let today = new Date();
  function computePer(ref) {
    today = ref;
    const Y = ref.getFullYear(), M = ref.getMonth();
    { const p = new Date(Y, M - 1, 1); PER.prev = ['Mois précédent (auto)', `${MOISL[p.getMonth()]} ${p.getFullYear()}`, p, mEnd(p.getFullYear(), p.getMonth())]; }
    PER.cur = ['Mois en cours', `${MOISL[M]} ${Y}`, new Date(Y, M, 1), mEnd(Y, M)];
    { const q0 = Math.floor(M / 3) - 1, y = q0 < 0 ? Y - 1 : Y, qq = (q0 + 4) % 4; PER.q = ['Trimestre précédent', `T${qq + 1} ${y}`, new Date(y, qq * 3, 1), mEnd(y, qq * 3 + 2)]; }
    PER.y = ['Année précédente', String(Y - 1), new Date(Y - 1, 0, 1), new Date(Y - 1, 11, 31)];
    PER.all = ['Toutes les données', 'toutes périodes', null, null];
    Object.values(PER).forEach((p) => { p.splice(2, 0, p[2] ? `${fd(p[2])} → ${fd(p[3])}` : 'toutes les données'); });
  }
  computePer(new Date());
  function setOptions(R) {
    opts.formats = (R && R.formats) || {};
    opts.cumStart = +((R && R.cumStart) || 0);
    opts.dju = (R && R.dju) || null;
    computePer((R && R.refDate && pdate(R.refDate)) || new Date());
  }
  /* PER[k] = [libellé, nom, texte plage, début, fin] */
  const endOf = (per) => PER[per][4] || today;
  const cumulFrom = (e) => new Date(e.getFullYear() - (opts.cumStart > e.getMonth() ? 1 : 0), opts.cumStart, 1);
  const cumulTxt = (per) => { const e = endOf(per); return `${fd(cumulFrom(e))} → ${fd(e)}`; };
  function rangeOf(per, range, shift = 0) {
    const p = PER[per]; let a = p[3], b = p[4];
    if (range === 'all') return [null, null];
    if (range === 'cumul') { b = endOf(per); a = cumulFrom(b); }
    if (!a) return [null, null];
    if (shift) { a = new Date(a.getFullYear() + shift, a.getMonth(), a.getDate()); b = new Date(b.getFullYear() + shift, b.getMonth(), b.getDate()); }
    return [a, b];
  }

  /* ---------- sources ---------- */
  const yn = (v) => (v === true || /^(oui|true|1|yes)$/i.test(String(v ?? '').trim()) ? 'Oui' : 'Non');
  const SRC = {
    GS_Devis: { col: 'Site', date: 'Date', mine: (f) => String(f.Site || '').trim() === site, row: (f) => ({ 'Numéro': f.Numero || f['Numéro'] || f.Title || '', Objet: f.Objet || '', Statut: f.Statut || '', Date: pdate(f.DateDevis || f.Date), 'Montant HT': num(f.MontantHT ?? f['Montant HT']), 'Type devis': f.Typedevis || f['Type devis'] || '', Client: f.Client || f['Client/Prospect'] || '' }) },
    GS_Entries: { col: 'Client', date: 'Date', mine: (f) => String(f.Client || '').trim() === site, row: (f) => ({ Date: pdate(f.DateDebut), 'Date fin': pdate(f.DateFin), Type: f.EntryType || '', Localisation: f.Localisation || '', 'Opérations': f.Operations || '', Operations: f.Operations || '', Actions: f.Actions || '', Commentaire: f.Commentaire || '', 'Impact énergétique': yn(f.Impact), HeureAppel: f.HeureAppel || '', HeureArrivee: f.HeureArrivee || '', HeureDepart: f.HeureDepart || '', Societe: f.Societe || '', Lot: f.Lot || f.LotTechnique || '', Intervenant: f.Intervenant || '' }) },
    GS_Gmao_Corr: { col: 'EnsembleImmobilier', date: 'Créé le', mine: (f) => gm(f.EnsembleImmobilier), row: (f) => ({ id: f.Title || '', 'Créé le': pdate(f.CreeLe), 'Catégorie de motif': f.CategorieMotif || '', Motif: f.Motif || '', Localisation: f.Localisation || '', Etat: f.Etat || '', 'Priorité': f.Priorite || '', Demandeur: f.Demandeur || '', 'Équipement': f.Equipement || '', "Durée d'intervention effective": num(f.DureeInterventionEffective) }) },
    GS_Gmao_Prev: { col: 'EnsembleImmobilier', date: 'Date prévue', mine: (f) => gm(f.EnsembleImmobilier), row: (f) => { const m = /(\d{1,2})\D+(\d{4})/.exec(f.Semaine || ''); return { id: f.Title || '', Semaine: f.Semaine || '', 'Date prévue': m ? weekMonday(+m[2], +m[1]) : pdate(f.DateRealisation), Etat: f.Etat || '', Gamme: f.NomGamme || '', 'Code gamme': f.CodeGamme || '', Famille: f.Famille || '', Localisation: f.Localisation || '', 'Équipement': f.LibelleEquipement || '', 'Temps prévu': num(f.TempsPrevu), 'Temps réel': num(f.TempsReel), 'Date de réalisation': pdate(f.DateRealisation) }; } },
  };
  function gm(v) { const s = String(v || '').trim(); if (!s) return false; if (code) return new RegExp('\\b' + code + '\\s*$').test(s); return hn(s).includes(hn(shortSite)); }
  /* Consommations : pas une liste lue telle quelle, mais calculée par la plateforme (compteurs + relevés), à la demande */
  const CONSO = 'Consommations';
  SRC[CONSO] = { calc: true, date: 'Mois', mine: () => true, row: (f) => ({ id: f.id || '', Mois: pdate(f.mois), Compteur: f.compteur || '', 'Bâtiment': f.batiment || '', totalBat: f.totalBat || '', 'Énergie': f.energie || '', 'Unité': f.unite || '', Type: f.type || '', 'Dans le total': f.total || '', fluide: f.fluide || '', totalFluide: f.totalFluide || '', totalFluideBat: f.totalFluideBat || '', Conso: num(f.conso), Alerte: f.alerte || '', ajout: f.ajout || '', sur: f.sur || '' }) };
  const LABEL = { GS_Devis: 'Devis', GS_Entries: 'Événements', GS_Gmao_Corr: 'DI (correctif)', GS_Gmao_Prev: 'Préventif' };
  const srcName = (n) => LABEL[n] || n;
  const DATA = { [CONSO]: [] }, ERR = {};
  let PLANS = { plan: {}, sst: {} };
  /* Données gardées dans la plateforme (SE3M_HOST) : à la réouverture, affichage immédiat puis relecture en fond. */
  const keep = HOST ? (HOST.editorCache || (HOST.editorCache = {})) : {};
  const PLANS_PATH = 'sp/plannings?fresh=1';
  const rowsPath = (n) => 'rows?list=' + encodeURIComponent(n) + '&col=' + SRC[n].col + '&site=' + encodeURIComponent(site);
  /* lecture anticipée (preload.html) : les lectures en cours sont partagées avec l'éditeur ouvert entre-temps */
  const early = q.has('preload');
  const fetchText = (path) => API(path).then((d) => JSON.stringify(d));
  const read = (path) => {
    const shared = !early && HOST && HOST.editorPreload && HOST.editorPreload[path];
    const text = shared ? shared.catch(() => fetchText(path)) : fetchText(path);
    if (early && HOST) {
      const pending = HOST.editorPreload || (HOST.editorPreload = {});
      pending[path] = text;
      const done = () => { delete pending[path]; };
      text.then(done, done);
    }
    return text.then((s) => { keep[path] = s; return JSON.parse(s); });
  };
  const put = (n, all) => { DATA[n] = all.filter(SRC[n].mine).map(SRC[n].row); delete ERR[n]; };
  const putPlans = (p) => { PLANS = p; };
  async function loadSrc(n) {
    if (SRC[n].calc) { synoRead = null; return loadSyno(); }
    try { put(n, await read(rowsPath(n))); }
    catch (e) { DATA[n] = []; ERR[n] = e.message; }
  }
  const PARTS = [
    ...Object.keys(SRC).filter((n) => !SRC[n].calc).map((n) => ({ path: rowsPath(n), use: (d) => put(n, d), get: () => loadSrc(n) })),
    { path: PLANS_PATH, use: putPlans, get: () => read(PLANS_PATH).then(putPlans).catch(() => {}) },
  ];
  async function refresh(parts) {
    let changed = false, failed = false;
    await Promise.all(parts.map(async (x) => {
      const before = keep[x.path];
      try { const d = await read(x.path); if (keep[x.path] !== before) { x.use(d); changed = true; } }
      catch (e) { failed = true; }
    }));
    return { changed, failed };
  }
  let opened = false, pressed = false;
  if (document.addEventListener) {
    document.addEventListener('pointerdown', () => { pressed = true; }, true);
    document.addEventListener('pointerup', () => { pressed = false; }, true);
    document.addEventListener('pointercancel', () => { pressed = false; }, true);
  }
  /* redessine quand le rapport est prêt et que personne n'est en train de saisir ou de déplacer un bloc.
     La page n'expose que render (son état est dans un bloc) : tant que le rapport n'est pas prêt, render échoue et on réessaie. */
  function showFresh(r, tries = 0) {
    if (!(r.changed || r.failed) || tries > 600) return;
    const again = () => void setTimeout(() => showFresh(r, tries + 1), 500);
    const el = document.activeElement;
    if (pressed || (el && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)))) return again();
    try { if (r.changed) window.render(); } catch (e) { return again(); }
    const t = document.getElementById('toast');
    t.textContent = r.failed ? 'Actualisation impossible : données de la dernière lecture' : 'Données mises à jour';
    t.classList?.add('on'); setTimeout(() => t.classList?.remove('on'), 2200);
  }
  function applySnap() {
    Object.keys(SNAP.SRC).forEach((n) => { SRC[n] = { ...SNAP.SRC[n], mine: () => true, row: (r) => r }; });
    Object.keys(SNAP.DATA).forEach((n) => { DATA[n] = SNAP.DATA[n]; });
    putPlans(SNAP.PLANS);
  }
  async function load() {
    if (SNAP) { applySnap(); return; }
    if (opened) return void await Promise.all(PARTS.map((x) => x.get()));
    opened = true;
    const known = PARTS.filter((x) => keep[x.path]);
    known.forEach((x) => x.use(JSON.parse(keep[x.path])));
    await Promise.all(PARTS.filter((x) => !known.includes(x)).map((x) => x.get()));
    if (known.length && !early) { window.LIVE.fresh = refresh(known); window.LIVE.fresh.then(showFresh); }
  }
  const isDate = (v) => v instanceof Date;
  const show = (v, b) => v == null ? '' : isDate(v) ? (b && b.df === 'm' ? `${MOISC[v.getMonth()]} ${v.getFullYear()}` : fd(v)) : typeof v === 'number' ? fr(v, 2) + (b && b.nf === 'e' ? ' €' : '') : String(v);
  const CACHE = /^(id|ajout|sur|totalBat|fluide|totalFluide|totalFluideBat)$/; // colonnes de calcul, pas proposées
  function colsOf(n) { const r = DATA[n] && DATA[n][0]; return r ? Object.keys(r).filter((c) => !(n === 'GS_Entries' && c === 'Operations') && !(n === CONSO && CACHE.test(c))) : Object.keys(SRC[n].row({})).filter((c) => !(n === CONSO && CACHE.test(c))); }
  function get(r, c) {
    if (c in r) return r[c];
    let m = /^(.*) \(niv\. (\d)\)$/.exec(c); if (m) { const v = String(r[m[1]] ?? '').split(/\s*,\s*/)[+m[2] - 1]; return v ? v.toUpperCase() : '∅'; }
    m = /^(.*) \(mois\)$/.exec(c); if (m) { const d = r[m[1]]; return isDate(d) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : '∅'; }
    return '';
  }
  const monthLbl = (k) => { const [y, m] = k.split('-'); return m ? `${MOISC[m - 1]} ${y}` : k; };
  /* condition « Col = a|b », « Col != a », « Col ~ regex », « Col !~ regex » */
  function cond(s) {
    const m = /^(.+?)\s*(!=|!~|=|~)\s*(.*)$/.exec(String(s || '')); if (!m) return () => true;
    const [, c, op, v] = m, alts = v.split('|').map(hn), re = new RegExp(hn(v), 'i');
    return (r) => { const x = hn(show(get(r, c.trim()))); const ok = op.includes('~') ? re.test(x) : alts.includes(x); return op.startsWith('!') ? !ok : ok; };
  }
  /* Consommations : une seule énergie à la fois (unités différentes) ; compteurs cochés, sinon ceux « Dans le total » */
  /* CHAUD et FROID : parties de « Chaud / froid », selon le choix fait sur chaque compteur */
  const FLUIDE = { CHAUD: 'Chaud', FROID: 'Froid' };
  const consoEnergy = (b) => (FLUIDE[b.energy] ? EN['CHALEUR/FROID'] : b.energy ? EN[b.energy] || b.energy : (DATA[CONSO].find((r) => !b.bat || r['Bâtiment'] === b.bat) || {})['Énergie']);
  function consoPick(b) {
    const e = consoEnergy(b), ids = new Set(b.meters || []), fl = FLUIDE[b.energy];
    /* répartition du RE (b.sous) : rien de coché = les sous-compteurs, sans les généraux ; aucun sous-compteur = règle habituelle */
    if (b.sous && !ids.size) {
      const sub = (r) => r['Énergie'] === e && !r.Alerte && (!fl || r.fluide === fl) && (!b.bat || r['Bâtiment'] === b.bat) && r.Type === 'Sous-compteur';
      if ((DATA[CONSO] || []).some(sub)) return sub;
    }
    return (r) => r['Énergie'] === e && !r.Alerte && (!fl || r.fluide === fl) && (ids.size ? ids.has(r.id) : fl ? (b.bat ? r['Bâtiment'] === b.bat && r.totalFluideBat === 'Oui' : r.totalFluide === 'Oui') : b.bat ? r['Bâtiment'] === b.bat && r.totalBat === 'Oui' : r['Dans le total'] === 'Oui');
  }
  /* compteurs suivis les 12 mois d'avant mais sans conso un mois de la période : le total affiché est partiel */
  function consoMissing(b, per, shift = 0) {
    const [a, z] = rangeOf(per, b.range, shift); if (!a) return 0;
    const ok = (DATA[CONSO] || []).filter(consoPick(b)), last = new Date(Math.min(z, today)), names = new Set();
    for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= last; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const from = new Date(d.getFullYear() - 1, d.getMonth(), 1), has = new Set(ok.filter((r) => +r.Mois === +d).map((r) => r.id));
      ok.forEach((r) => { if (r.Mois >= from && r.Mois < d && !has.has(r.id)) names.add(r.id); });
    }
    return names.size;
  }
  /* N comparé à N-1 : compteurs qui n'ont pas les mêmes mois relevés les deux années (l'évolution serait faussée) */
  function consoUneven(r0, r1) {
    const now = new Set(r0.map((r) => r.id + '|' + r.Mois.getFullYear() + '|' + r.Mois.getMonth())), old = new Set(r1.map((r) => r.id + '|' + (r.Mois.getFullYear() + 1) + '|' + r.Mois.getMonth())), ids = new Set();
    now.forEach((k) => { if (!old.has(k)) ids.add(k.slice(0, k.lastIndexOf('|', k.lastIndexOf('|') - 1))); });
    old.forEach((k) => { if (!now.has(k)) ids.add(k.slice(0, k.lastIndexOf('|', k.lastIndexOf('|') - 1))); });
    return ids.size;
  }
  /* énergies qui ont une conso dans le total sur les 12 mois de la période */
  function consoEnergies(per) {
    const z = endOf(per), a = new Date(z.getFullYear() - 1, z.getMonth() + 1, 1);
    const on = new Set((DATA[CONSO] || []).filter((r) => r['Dans le total'] === 'Oui' && !r.Alerte && r.Conso && r.Mois >= a && r.Mois <= z).map((r) => r['Énergie']));
    return Object.entries(EN).filter(([, l]) => on.has(l));
  }
  function rowsFor(b, per, pageFilters, shift = 0) {
    const n = b.src; if (!SRC[n]) return [];
    const [a, z] = rangeOf(per, b.range, shift), dc = SRC[n].date;
    const wh = Array.isArray(b.where) ? b.where : String(b.where || '').split('\n');
    const conds = [...(pageFilters || []), ...wh].filter((x) => String(x).trim()).map(cond);
    if (n === CONSO) conds.push(consoPick(b));
    return (DATA[n] || []).filter((r) => { const d = r[dc]; if (a && dc && (!d || d < a || d > z)) return false; return conds.every((f) => f(r)); });
  }
  const agg = (rows, a, col) => { if (!a || a === 'count') return rows.length; const v = rows.map((r) => num(get(r, col))).filter((x) => x != null); const s = v.reduce((t, x) => t + x, 0); return a === 'avg' ? (v.length ? s / v.length : 0) : s; };
  function groups(rows, col) { const m = new Map(); rows.forEach((r) => { const k = String(show(get(r, col)) || '∅'); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; }

  /* ---------- filtrage au clic, seuils, formats ---------- */
  const keyOf = (r, col) => String(show(get(r, col)) || '∅');
  const pred = (col, keys) => (r) => keys.includes(keyOf(r, col));
  function ruleColor(rules, v) {
    if (v == null || isNaN(v)) return '';
    const hit = (rules || []).find((r) => r.op === '<' ? v < +r.v : r.op === '<=' ? v <= +r.v : r.op === '>' ? v > +r.v : r.op === '>=' ? v >= +r.v : r.op === 'between' ? v >= +r.v && v <= +r.v2 : false);
    return hit ? hit.color : '';
  }
  function fmtCell(v, f, b) {
    if (!f) return show(v, b);
    if (v == null || v === '') return '';
    if (f === 'date') { const d = pdate(v); return d ? fd(d) : String(v); }
    const n = typeof v === 'number' ? v : num(v);
    if (f === 'text' || n == null) return String(show(v));
    return fr(n, 2) + (f === 'eur' ? ' €' : f === 'pct' ? ' %' : f === 'dur' ? ' h' : '');
  }
  const round2 = (v) => Math.round(v * 100) / 100;
  const cumulate = (v) => { let t = 0; return v.map((x) => round2(t += x)); };
  const cmpRaw = (x, y) => (typeof x === 'number' && typeof y === 'number') || (isDate(x) && isDate(y)) ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'fr', { numeric: true });

  /* DJU gardés dans le rapport (R.dju) : { id, nom, base, mois: { 'AAAA-MM': { v, manque, main } } } */
  const djuOf = (k) => { const m = opts.dju && opts.dju.mois && opts.dju.mois[k]; return m && m.v != null ? m : null; };
  const yearBack = (k) => `${+k.slice(0, 4) - 1}${k.slice(4)}`;
  /* mois de DJU utiles au rapport : cumul et période, N et N-1 */
  const djuKeys = (per) => { const n = [...monthsOf(per, 'cumul', []), ...(PER[per][3] ? monthsOf(per, '', []) : [])]; return [...new Set([...n, ...n.map(yearBack)])].sort(); };
  /* mois de la période, sans ceux à venir ; toutes les données : mois présents dans les lignes */
  function monthsOf(per, range, rows) {
    const [a, z] = rangeOf(per, range), keys = [];
    if (!a) return [...groups(rows, 'Mois (mois)').keys()].filter((k) => k !== '∅').sort();
    for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= z && d <= today; d.setMonth(d.getMonth() + 1)) keys.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
    return keys;
  }
  /* Tableaux du RE. vue 'evo' : un mois par ligne, N, N-1, évolution (et DJU). vue 'compteurs' : une colonne par compteur,
     sans total entre compteurs, sauf avec b.evol (total, N-1, évolution de l'ensemble). Mois sans relevé : tiret, jamais 0. */
  const TOTAUX = ['Ensemble · N', 'Ensemble · N-1', 'Ensemble · évolution'];
  function tableConso(b, per, pageFilters, mark) {
    const evo = b.vue === 'evo', notes = [];
    let rows, metersIn = [];
    if (evo) rows = rowsFor(b, per, pageFilters);
    else {
      const e = consoEnergy(b), fl = FLUIDE[b.energy], ticked = new Set(b.meters || []);
      const ids = new Set((DATA[CONSO] || []).filter((r) => r['Énergie'] === e && (!fl || r.fluide === fl) && (ticked.size ? ticked.has(r.id) : !b.bat || r['Bâtiment'] === b.bat)).map((r) => r.id));
      rows = ids.size ? rowsFor({ ...b, meters: [...ids] }, per, pageFilters) : [];
      metersIn = [...new Map(rows.map((r) => [r.id, r.Compteur]))];
    }
    const keys = monthsOf(per, b.range, rows), many = new Set(keys.map((k) => k.slice(0, 4))).size > 1;
    const label = (k) => (many || b.df === 'm' ? monthLbl(k) : MOISL[+k.slice(5) - 1]);
    const units = [...new Set(rows.map((r) => r['Unité']).filter(Boolean))], totalName = 'Total' + (units.length === 1 ? ` (${units[0]})` : '');
    const byMonth = (list) => new Map([...groups(list, 'Mois (mois)')].map(([k, l]) => [k, agg(l, 'sum', 'Conso')]));
    const val = (v, dec = 1) => (v == null ? '—' : fr(v, dec));
    /* somme d'une colonne ; étoile si un mois manque */
    const sum = (l, dec = 1, part = false) => { const ok = l.filter((v) => v != null); return ok.length ? fr(ok.reduce((t, v) => t + v, 0), dec) + (part || ok.length < l.length ? ' *' : '') : '—'; };
    const pct = (n, p) => { if (n == null || !p) return '—'; const e = Math.round((n - p) / Math.abs(p) * 10000) / 100; return (e > 0 ? '+' : '') + e.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %'; };
    b.heads = {};
    if (evo) {
      const old = rowsFor(b, per, pageFilters, -1), n = byMonth(rows), o = byMonth(old);
      const N = keys.map((k) => n.get(k) ?? null), P = keys.map((k) => o.get(yearBack(k)) ?? null);
      const both = keys.map((_, i) => i).filter((i) => N[i] != null && P[i] != null), add = (l) => both.reduce((t, i) => t + l[i], 0);
      const miss = rows.length ? consoMissing(b, per) : 0, uneven = rows.length && old.length ? consoUneven(rows, old) : 0;
      if (miss) notes.push(`* Total partiel : ${miss} compteur${miss > 1 ? 's' : ''} sans relevé`);
      if (uneven) notes.push(`Comparaison partielle : ${uneven} compteur${uneven > 1 ? 's' : ''} sans relevé une des deux années`);
      if (old.some((r) => r.ajout)) notes.push('N-1 : compteurs relevés à cette date, d’autres ont été ajoutés depuis');
      b.outCols = ['Mois', 'N', 'N-1', 'Évolution'];
      b.rows = keys.map((k, i) => [label(k), val(N[i]), val(P[i]), pct(N[i], P[i])]);
      b.total = [totalName, sum(N, 1, !!miss), sum(P), both.length ? pct(add(N), add(P)) : '—'];
      if (b.dju && opts.dju && opts.dju.id) {
        const cols = [keys.map(djuOf), keys.map((k) => djuOf(yearBack(k)))];
        b.outCols.push('DJU N', 'DJU N-1');
        b.rows.forEach((r, i) => cols.forEach((c) => r.push(c[i] ? fr(c[i].v, 0) + (c[i].manque ? ' *' : '') : '—')));
        cols.forEach((c) => b.total.push(sum(c.map((m) => (m ? m.v : null)), 0, c.some((m) => m && m.manque))));
        const days = cols.flat().reduce((t, m) => t + ((m && m.manque) || 0), 0), hand = cols.flat().some((m) => m && m.main);
        notes.push(`DJU base ${opts.dju.base || 18} · Météo-France, station ${opts.dju.nom}` + (days ? ` (* ${days} jour${days > 1 ? 's' : ''} manquant${days > 1 ? 's' : ''})` : '') + (hand ? ', valeurs corrigées à la main' : ''));
      }
    } else {
      const used = new Map(), col = metersIn.map(([, name]) => { const n = (used.get(name) || 0) + 1; used.set(name, n); return n > 1 ? `${name} (${n})` : name; });
      let parts = col.map((c) => c.split(' – '));
      while (parts.length > 1 && parts.every((p) => p.length > 1 && p[0] === parts[0][0])) parts = parts.map((p) => p.slice(1));
      col.forEach((c, i) => { b.heads[c] = parts[i].join(' – '); });
      const data = metersIn.map(([id]) => { const m = byMonth(rows.filter((r) => r.id === id)); return keys.map((k) => m.get(k) ?? null); });
      b.outCols = ['Mois', ...col];
      b.rows = keys.map((k, i) => [label(k), ...data.map((d) => val(d[i]))]);
      b.total = [totalName, ...data.map((d) => sum(d))];
      if (data.some((d) => d.includes(null) && d.some((v) => v != null))) notes.push('* total partiel : au moins un mois sans relevé');
      /* évolution de l'ensemble : total des compteurs affichés, N-1, évolution ; un sous-compteur dont le général est affiché n'est pas ajouté */
      if (b.evol && metersIn.length) {
        const shown = metersIn.filter((_, j) => !(b.hide || []).includes(col[j])).map(([id]) => id), up = new Map(rows.map((r) => [r.id, String(r.sur || '').split('|')]));
        const heads = new Set(shown.filter((id) => !up.get(id).some((g) => shown.includes(g))));
        const cur = rows.filter((r) => heads.has(r.id)), old = heads.size ? rowsFor({ ...b, meters: [...heads] }, per, pageFilters, -1) : [];
        const n = byMonth(cur), o = byMonth(old), N = keys.map((k) => n.get(k) ?? null), P = keys.map((k) => o.get(yearBack(k)) ?? null);
        const count = (l, k) => new Set(l.filter((r) => get(r, 'Mois (mois)') === k).map((r) => r.id)).size;
        const holeN = keys.map((k, i) => N[i] != null && count(cur, k) < heads.size), holeP = keys.map((k, i) => P[i] != null && count(old, yearBack(k)) < heads.size);
        const both = keys.map((_, i) => i).filter((i) => N[i] != null && P[i] != null), add = (l) => both.reduce((t, i) => t + l[i], 0);
        const star = (v, hole) => val(v) + (hole ? ' *' : '');
        TOTAUX.forEach((c, j) => { b.heads[c] = ['Total', 'Total N-1', 'Évolution'][j]; });
        b.outCols.push(...TOTAUX);
        b.rows.forEach((r, i) => r.push(star(N[i], holeN[i]), star(P[i], holeP[i]), pct(N[i], P[i])));
        b.total.push(sum(N, 1, holeN.includes(true)), sum(P, 1, holeP.includes(true)), both.length ? pct(add(N), add(P)) : '—');
        if (holeN.includes(true) || holeP.includes(true)) notes.push('* dans les totaux : au moins un compteur sans relevé ce mois-là');
        if (both.length && both.length < keys.length) notes.push('Évolution du total sur les mois relevés les deux années');
        if (heads.size < shown.length) notes.push('Total sans les sous-compteurs déjà comptés dans leur général');
        if (old.some((r) => r.ajout)) notes.push('N-1 : compteurs relevés à cette date, d’autres ont été ajoutés depuis');
      }
    }
    b.note = notes.join(' · ');
    if (mark) { const hit = new Set(rows.filter(mark).map((r) => get(r, 'Mois (mois)'))); b.marks = keys.map((k) => hit.has(k)); } else delete b.marks;
  }

  function table(b, rows, mark) {
    const cols = b.cols && b.cols.length ? b.cols : (b.cols = colsOf(b.src));
    const formats = opts.formats[b.src] || {}, cell = (c, v) => (c === 'Nombre' ? String(v) : fmtCell(v, formats[c], b));
    let out = cols, list;
    if (b.groupBy || cols.includes('Nombre')) {
      const keys = b.groupBy ? [b.groupBy, b.groupBy2].filter(Boolean) : cols.filter((c) => c !== 'Nombre');
      const sums = b.groupBy ? cols.filter((c) => !keys.includes(c) && c !== 'Nombre' && (DATA[b.src] || []).some((r) => typeof get(r, c) === 'number')) : [];
      if (b.groupBy) out = [...keys, ...sums, ...(b.addCount || cols.includes('Nombre') ? ['Nombre'] : [])];
      const m = new Map();
      rows.forEach((r) => { const id = JSON.stringify(keys.map((c) => show(get(r, c)))); if (!m.has(id)) m.set(id, []); m.get(id).push(r); });
      list = [...m.values()].map((rs) => {
        const raw = { Nombre: rs.length };
        keys.forEach((c) => { raw[c] = get(rs[0], c); });
        sums.forEach((c) => { raw[c] = round2(agg(rs, b.agg || 'sum', c)); });
        return { raw, mark: !mark || rs.some(mark) };
      });
      if (!b.sortCol) list.sort(b.groupBy ? (x, y) => cmpRaw(x.raw[keys[0]], y.raw[keys[0]]) : (x, y) => y.raw.Nombre - x.raw.Nombre);
    } else {
      const dc = SRC[b.src].date;
      list = rows.slice().sort((x, y) => (y[dc] || 0) - (x[dc] || 0)).map((r) => ({ raw: Object.fromEntries([...cols, b.sortCol].filter(Boolean).map((c) => [c, get(r, c)])), mark: !mark || mark(r) }));
    }
    if (b.sortCol) list.sort((x, y) => cmpRaw(x.raw[b.sortCol], y.raw[b.sortCol]) * (b.sortDir === 'desc' ? -1 : 1));
    b.outCols = out;
    b.rows = list.map((l) => out.map((c) => cell(c, l.raw[c])));
    if (mark) b.marks = list.map((l) => l.mark); else delete b.marks;
  }

  /* ---------- calcul d'un bloc (écrit rows / data / x / series / value) ----------
     sel = sélection d'un graphique cliqué : { src, from, pred } ; elle agit sur les autres blocs de la même source. */
  function fill(b, per, pageFilters, sel) {
    if (b.mode === 'manual' || !b.src || !SRC[b.src]) return;
    if (SRC[b.src].calc) needConso();
    const rows = rowsFor(b, per, pageFilters);
    const mark = sel && sel.src === b.src && sel.from !== b.id ? sel.pred : null;
    if (b.type === 'table' && b.vue && b.src === CONSO) tableConso(b, per, pageFilters, mark);
    else if (b.type === 'table') table(b, rows, mark);
    else if (b.type === 'chart' && b.kind === 'gauge') {
      b.gval = round2(agg(mark ? rows.filter(mark) : rows, b.agg || 'sum', b.val));
    } else if (b.type === 'chart' && b.kind === 'pie') {
      const col = b.cat || colsOf(b.src)[0], val = b.val === 'm' ? 'Montant HT' : b.val;
      const how = b.val ? (b.agg === 'count' ? 'count' : b.agg || 'sum') : 'count';
      b.data = [...groups(rows, col)].map(([k, rs]) => [k, round2(agg(rs, how, val))]).filter((x) => x[1]);
      if (mark) { const g = groups(rows.filter(mark), col); b.hl = Object.fromEntries(b.data.map(([k]) => [k, round2(agg(g.get(k) || [], how, val))])); } else delete b.hl;
    } else if (b.type === 'chart') {
      const col = b.xcol || colsOf(b.src)[0];
      const byMonth = /\(mois\)$/.test(col) || (b.gran === 'm' && isDate((DATA[b.src][0] || {})[col]));
      const xc = byMonth && !/\(mois\)$/.test(col) ? col + ' (mois)' : col;
      const series = b.series && b.series.length ? b.series : (b.series = [{ name: 'Nombre' }]);
      let keys;
      if (byMonth) { const [a, z] = rangeOf(per, b.range); keys = []; if (a) { for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= z; d.setMonth(d.getMonth() + 1)) keys.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); } else keys = [...groups(rows, xc).keys()].filter((k) => k !== '∅').sort(); }
      const g0 = groups(rows, xc);
      if (!byMonth) { keys = [...g0.keys()]; const s0 = series[0]; keys.sort(b.sort === 'alpha' ? (x, y) => x.localeCompare(y, 'fr') : (x, y) => agg(g0.get(y), s0.agg, s0.col) - agg(g0.get(x), s0.agg, s0.col)); }
      series.forEach((s) => {
        if (s.dju) { s.data = keys.map((k) => { const m = byMonth && djuOf(s.dju === 'n1' ? yearBack(k) : k); return m ? m.v : null; }); delete s.hl; return; }
        const shift = s.n1 ? -1 : -(+s.cmp || 0);
        let base = rows;
        if (shift) base = rowsFor(b, per, pageFilters, shift);
        const values = (list) => {
          let g = groups(list, xc);
          if (shift && byMonth) g = new Map([...g].map(([k, v]) => { const [y, m] = k.split('-'); return [`${+y - shift}-${m}`, v]; }));
          const v = keys.map((k) => round2(agg(g.get(k) || [], s.agg, s.col)));
          /* pages du RE (s.vide) : un mois sans relevé reste vide, le cumul s'arrête au dernier mois relevé */
          const last = s.vide ? keys.reduce((l, k, i) => (g.has(k) ? i : l), -1) : keys.length;
          return s.cum ? cumulate(v).map((x, i) => (i <= last ? x : null)) : s.vide ? v.map((x, i) => (g.has(keys[i]) ? x : null)) : v;
        };
        s.data = values(base);
        if (mark) s.hl = values(base.filter(mark)); else delete s.hl;
      });
      b.keys = keys;
      b.x = byMonth ? keys.map(monthLbl) : keys;
    } else if (b.type === 'kpi') {
      const a = b.agg || 'count', only = (list) => (mark ? list.filter(mark) : list), mine = only(rows); let v;
      if (a === 'pct') { const f = cond(b.pct); v = mine.length ? fr(mine.filter(f).length / mine.length * 100) + ' %' : '–'; }
      else { const x = agg(mine, a, b.col); v = fr(x, a === 'count' ? 0 : 1) + (b.unit ? ' ' + b.unit : ''); }
      const unit0 = b.unit;
      if (b.src === CONSO) {
        b.unit = b.unit || (a === 'sum' || a === 'avg' ? (rows[0] || (DATA[CONSO] || []).find(consoPick(b)) || {})['Unité'] : '') || '';
        if (a === 'sum' || a === 'avg') v = !SNAP && synoFail ? 'Compteurs indisponibles' : !SNAP && !synoOk ? '…' : mine.length ? fr(agg(mine, a, b.col), 1) + (b.unit ? ' ' + b.unit : '') : '—';
        const miss = a === 'sum' && mine.length ? consoMissing(b, per) : 0;
        b.note = miss ? `Total partiel : ${miss} compteur${miss > 1 ? 's' : ''} sans relevé` : '';
      }
      /* valeur à afficher : N (par défaut), N-1 ou évolution en % */
      delete b.evo;
      if (b.show && a !== 'pct') {
        if (b.cmp) delete b.sub;
        const old = only(rowsFor(b, per, pageFilters, -1)), wait = b.src === CONSO && !SNAP && !synoOk, many = (n) => (n > 1 ? 's' : '');
        if (b.src === CONSO) b.note = '';
        if (!wait && b.show === 'n1') {
          v = b.src === CONSO && !old.length ? '—' : fr(agg(old, a, b.col), a === 'count' ? 0 : 1) + (b.unit ? ' ' + b.unit : '');
          const n = b.src === CONSO && a === 'sum' && old.length ? consoMissing(b, per, -1) : 0;
          if (n) b.note = `Total partiel : ${n} compteur${many(n)} sans relevé`;
        } else if (!wait) {
          const x0 = agg(mine, a, b.col), x1 = agg(old, a, b.col);
          if (!mine.length || !old.length || !x1) v = '—';
          else { b.evo = Math.round((x0 - x1) / Math.abs(x1) * 10000) / 100; v = (b.evo > 0 ? '+' : '') + b.evo.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %'; }
          const n = b.src === CONSO && b.evo != null ? consoUneven(mine, old) : 0;
          if (n) b.note = `Comparaison partielle : ${n} compteur${many(n)} sans relevé une des deux années`;
        }
      }
      b.value = v;
      if (mark) b.selected = true; else delete b.selected;
      if (!(b.show && a !== 'pct') && (b.cmp === 'n1' || b.cmp === 'n2')) { const r1 = only(rowsFor(b, per, pageFilters, b.cmp === 'n1' ? -1 : -2)); b.sub = (b.cmp === 'n1' ? 'N-1 : ' : 'N-2 : ') + (a === 'pct' ? (r1.length ? fr(r1.filter(cond(b.pct)).length / r1.length * 100) + ' %' : '–') : fr(agg(r1, a, b.col), a === 'count' ? 0 : 1) + (b.unit ? ' ' + b.unit : '')); if (b.src === CONSO && !r1.length) b.sub = (b.cmp === 'n1' ? 'N-1 : ' : 'N-2 : ') + '—'; }
      if (unit0) b.unit = unit0; else delete b.unit;
    }
  }
  /* rien de calculé dans la config enregistrée */
  function strip(R) {
    const c = JSON.parse(JSON.stringify(R));
    // pages masquées (listes décochées) : gardées avec le rapport, nettoyées comme les autres
    const off = Object.values(c.off || {}).flat().map((x) => x.page);
    [...c.pages, ...off].forEach((p) => p.blocks.forEach((b) => { if (b.type === 'com') { delete b.html; delete b.ok; } if (b.mode === 'manual' || !b.src || !SRC[b.src]) return; delete b.rows; delete b.outCols; delete b.marks; if (b.type === 'table') { delete b.total; delete b.heads; delete b.note; } delete b.data; delete b.hl; delete b.x; delete b.keys; delete b.gval; delete b.selected; if (b.type === 'kpi') { delete b.value; delete b.note; delete b.evo; if (b.cmp) delete b.sub; } (b.series || []).forEach((s) => { delete s.data; delete s.hl; }); }));
    return c;
  }

  /* ---------- fichiers Excel / CSV importés (enregistrés avec le rapport) ---------- */
  const FILE_MAX = 3000;
  function parseSheet(grid) {
    const filled = (grid || []).filter((r) => r && r.some((v) => v != null && v !== ''));
    const cols = (filled[0] || []).map((c, i) => String(c ?? '').trim() || `Colonne ${i + 1}`);
    const body = filled.slice(1, FILE_MAX + 1);
    const dates = cols.filter((c, i) => body.some((r) => isDate(r[i])) && body.every((r) => r[i] == null || r[i] === '' || isDate(r[i])));
    const rows = body.map((r) => Object.fromEntries(cols.map((c, i) => [c, dates.includes(c) ? (isDate(r[i]) ? `${r[i].getFullYear()}-${pad(r[i].getMonth() + 1)}-${pad(r[i].getDate())}` : '') : (r[i] ?? '')])));
    return { cols, dates, rows, truncated: filled.length - 1 > FILE_MAX };
  }
  function addFile(name, file) {
    SRC[name] = { file: true, date: file.dates[0] || null, mine: () => true, row: (r) => r };
    DATA[name] = file.rows.map((r) => Object.fromEntries(file.cols.map((c) => [c, file.dates.includes(c) ? pdate(r[c]) : r[c]])));
  }

  /* ---------- plannings ---------- */
  const PLAN_CODES = { '0': ['Présent', '#3498db', '#fff'], '1': ['10H-18H', '#5dade2', '#fff'], '2': ['8H-16H', '#2e86c1', '#fff'], '3': ['12H-20H', '#1a5276', '#fff'], '4': ['09H-17H', '#5dade2', '#fff'], '5': ['15H-22H', '#1a5276', '#fff'], '6': ['07H-15H', '#1a5276', '#fff'], '7': ['11H-19H', '#1a5276', '#fff'], '8': ['08H-12H', '#2e86c1', '#fff'], '9': ['08H-10H', '#2e86c1', '#fff'], '10': ['Formation', '#f1c40f', '#333'], '20': ['Congés', '#e67e22', '#333'], '30': ['Maladie', '#27ae60', '#333'], '40': ['Repos', '#bdc3c7', '#333'] };
  const SST_CODES = { P: ['Prévu', '#4CAF50', '#fff'], F: ['Fait', '#2196F3', '#fff'], R: ['Replanifié', '#FFC107', '#000'] };
  function plan(per) {
    const e = endOf(per), y = e.getFullYear(), m = e.getMonth(), n = mEnd(y, m).getDate();
    const P = (PLANS.plan || {})[site] || {}, emp = P.employees || [], cells = P.cells || {}, used = new Set();
    const rows = emp.map((name, i) => `${name}|` + Array.from({ length: n }, (_, d) => { const v = cells[`${i}_${y}-${m + 1}-${d + 1}`]; if (v && PLAN_CODES[v]) { used.add(v); return v; } return ''; }).join(','));
    return { leg: Object.keys(PLAN_CODES).filter((k) => used.has(k)).map((k) => [k, ...PLAN_CODES[k]]), rows, n, y, m, title: `${site} — ${MOISL[m]} ${y}` };
  }
  function sst(per) {
    const y = endOf(per).getFullYear(), nW = isoWeek(new Date(y, 11, 28))[1];
    const S = (PLANS.sst || {})[site] || {}, names = S.ssts || [], cells = S.cells || {};
    const months = []; for (let w = 1; w <= nW; w++) { const th = weekMonday(y, w); th.setDate(th.getDate() + 3); const k = MOISC[th.getMonth()].replace('.', ''); const l = months[months.length - 1]; if (l && l[0] === k) l[1]++; else months.push([k[0].toUpperCase() + k.slice(1), 1]); }
    const rows = names.map((nm, i) => `${nm}|` + Array.from({ length: nW }, (_, w) => { const v = cells[`${i}_${y}_S${w + 1}`]; return v && SST_CODES[v] ? `${w}:${v}` : ''; }).filter(Boolean).join(','));
    return { leg: Object.entries(SST_CODES).map(([k, v]) => [k, ...v]), months, rows, nW, title: `${site} — ${y}` };
  }

  /* ---------- synoptique (calculé et dessiné par la plateforme) ---------- */
  // Compteurs lus seulement si un rapport contient un bloc Synoptique, sans retarder le reste
  let synoOk = false, synoFail = false, synoRead = null;
  function loadSyno() {
    if (SNAP || !HOST || !HOST.synoptic) return Promise.resolve();
    return synoRead || (synoRead = HOST.synoptic.load().then(() => {
      synoOk = true; synoFail = false;
      if (HOST.synoptic.rows) put(CONSO, HOST.synoptic.rows(site));
    }).catch((e) => { synoFail = true; ERR[CONSO] = (e && e.message) || 'lecture impossible'; }));
  }
  /* lecture demandée par un bloc ou le menu Données : redessine à l'arrivée, sans couper une saisie de texte */
  let consoAsked = false;
  function needConso() {
    if (consoAsked || SNAP || synoOk || synoFail || !HOST || !HOST.synoptic) return;
    consoAsked = true;
    const draw = (n = 0) => {
      const el = document.activeElement;
      if (n < 600 && (pressed || (el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName))))) return void setTimeout(() => draw(n + 1), 500);
      try { window.render(); } catch (e) { if (n < 600) setTimeout(() => draw(n + 1), 500); }
    };
    loadSyno().then(() => draw());
  }
  const synoBlocks = (R) => ((R && R.pages) || []).flatMap((p) => p.blocks.filter((b) => b.type === 'syno'));
  const consoBlocks = (R) => ((R && R.pages) || []).flatMap((p) => p.blocks.filter((b) => b.type === 'conso'));
  const synoReady = (R) => (synoBlocks(R).length || consoBlocks(R).length || ((R && R.pages) || []).some((p) => p.blocks.some((b) => b.src === CONSO)) ? loadSyno() : Promise.resolve());
  const synoMsg = (t) => `<div class="hint">${t}</div>`;
  function synoArgs(b, per) {
    const e = endOf(per);
    return { site, energy: b.energy || '', bat: b.bat || 'all', root: b.root || '', period: `${e.getFullYear()}-${pad(e.getMonth() + 1)}-01`,
      // place du dessin dans la page (1280 × 720), sans les marges ni le titre du bloc
      ...(b.w && b.h ? { w: Math.max(80, b.w - 18), h: Math.max(60, b.h - (b.title ? 42 : 18)) } : {}) };
  }
  // export : retrouvé par choix de période, pas par date (le fichier peut être ouvert un autre mois)
  const synoKey = (a, per) => JSON.stringify([a.energy, a.bat, a.root, per, ...(a.w ? [a.w, a.h] : [])]);
  function syno(b, per) {
    if (SNAP) return (SNAP.SYNO || {})[synoKey(synoArgs(b, per), per)] || synoMsg('Réglage non disponible dans l’export.');
    if (!HOST || !HOST.synoptic || synoFail) return synoMsg('Compteurs indisponibles.');
    if (!synoOk) { loadSyno().then(() => showFresh({ changed: true })); return synoMsg('Lecture des compteurs…'); }
    return HOST.synoptic.svg(synoArgs(b, per));
  }
  // noms trop petits pour être lus une fois le rapport imprimé
  const synoSmall = (b, per) => { const m = /data-txt="([\d.]+)"/.exec(syno(b, per)); return !!m && Number(m[1]) < 10; };
  const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const EN = { ELECTRICITE: 'Électricité', GAZ: 'Gaz', 'CHALEUR/FROID': 'Chaud / froid', CHAUD: 'Chaud', FROID: 'Froid', 'EAU FROIDE': 'Eau froide', 'EAU INCENDIE': 'Eau incendie', ECS: 'ECS', 'FIOUL/GNR': 'Fioul / GNR' };
  /* listes du panneau : [libellé, clé, valeur, options], tout échappé */
  function synoFields(b) {
    const o = synoOk ? HOST.synoptic.options(site) : { energies: [], bats: [], roots: [] };
    const list = (l) => l.map(([v, t]) => [esc(v), esc(t)]);
    return [
      ['Énergie', 'energy', esc(b.energy), list([['', 'Automatique'], ...o.energies.map((e) => [e, EN[e] || e])])],
      ['Bâtiment', 'bat', esc(b.bat || 'all'), list([['all', 'Tous les bâtiments'], ...o.bats.map((x) => [x, x]), ...(o.bats.length ? [['__none__', 'Sans bâtiment']] : [])])],
      ['Affichage', 'root', esc(b.root), list([['', 'Arbre complet'], ...o.roots.filter((r) => !b.energy || r.energy === b.energy).map((r) => [r.id, r.name + ' et ses sous-compteurs'])])],
    ];
  }
  /* consommations : compteurs cochés, 12 mois jusqu'à la fin de la période, comparés à N-1 */
  function consoArgs(b, per) {
    const e = endOf(per);
    return { site, energy: b.energy || '', meters: b.meters || [], view: b.view || 'courbe', period: `${e.getFullYear()}-${pad(e.getMonth() + 1)}-01` };
  }
  const consoKey = (a, per) => JSON.stringify(['conso', a.energy, a.meters, a.view, per]);
  function conso(b, per) {
    if (SNAP) return (SNAP.SYNO || {})[consoKey(consoArgs(b, per), per)] || synoMsg('Réglage non disponible dans l’export.');
    if (!HOST || !HOST.synoptic || synoFail) return synoMsg('Compteurs indisponibles.');
    if (!synoOk) { loadSyno().then(() => showFresh({ changed: true })); return synoMsg('Lecture des compteurs…'); }
    return HOST.synoptic.conso(consoArgs(b, per));
  }
  function consoChoices(b) {
    const batOf = (m) => (String(m.name).includes(' – ') && String(m.name).split(' – ')[0].trim()) || 'Sans bâtiment', inBat = (m) => !b.bat || batOf(m) === b.bat;
    let o = synoOk ? HOST.synoptic.meters(site, b.energy || '') : { energies: [], meters: [] };
    const bats = [...new Set(o.energies.flatMap((e) => HOST.synoptic.meters(site, e).meters.map(batOf)))].sort((x, y) => (x === 'Sans bâtiment') - (y === 'Sans bâtiment') || x.localeCompare(y, 'fr'));
    if (b.bat) {
      const energies = o.energies.filter((e) => e === b.energy || HOST.synoptic.meters(site, e).meters.some(inBat));
      o = { energies, meters: (b.energy || !energies[0] ? o : HOST.synoptic.meters(site, energies[0])).meters.filter(inBat) };
      if (!bats.includes(b.bat)) bats.push(b.bat);
    }
    return { bats: bats.map(esc), energies: [['', 'Automatique'], ...o.energies.map((e) => [e, EN[e] || e])].map(([v, t]) => [esc(v), esc(t)]), meters: o.meters.map((m) => [esc(m.id), esc(m.name)]) };
  }
  function synoSnap(R) {
    const out = {};
    synoBlocks(R).forEach((b) => Object.keys(PER).forEach((per) => { out[synoKey(synoArgs(b, per), per)] = syno(b, per); }));
    consoBlocks(R).forEach((b) => Object.keys(PER).forEach((per) => { out[consoKey(consoArgs(b, per), per)] = conso(b, per); }));
    return out;
  }

  /* ---------- configs ---------- */
  const cfgName = (SNAP && SNAP.cfgName) || q.get('cfg') || q.get('new') || (shortSite ? shortSite + ' – Rapport mensuel' : 'Rapport');
  /* ouverture : le rapport demandé (cfg) ; nouveau rapport : copie du rapport « from » s'il est demandé (modèle du site), sinon null → modèle de base */
  /* un rapport qui n'a pas pu être lu ne doit jamais être remplacé par le modèle de base : l'ouverture échoue et saveCfg refuse d'écrire */
  let cfgRead = false, nameOk = !!q.get('cfg');
  async function loadCfg() { if (SNAP) return SNAP.R; const n = q.get('cfg') || (q.get('new') && q.get('from')); if (!n) { cfgRead = true; return null; }
    let R;
    try { R = await API('configs/' + encodeURIComponent(n)); }
    catch (e) { throw e.message === 'inconnu' ? new Error('« ' + n + ' » n\'existe plus dans SharePoint (supprimé ou renommé).') : e; }
    if (!R) throw new Error('« ' + n + ' » est vide dans SharePoint.');
    cfgRead = true;
    return R;
  }
  async function saveCfg(R, auto) {
    if (!cfgRead) throw new Error('le rapport n\'a pas été lu');
    if (!nameOk) { /* nouveau rapport : premier enregistrement seulement si le nom est libre */
      const tpl = cfgName.startsWith('tpl§');
      if ((await API(tpl ? 'tpls' : 'configs')).includes(tpl ? cfgName.slice(4) : cfgName)) throw new Error('ce nom existe déjà, ouvre-le depuis Rapports');
      nameOk = true;
    }
    return API('configs/' + encodeURIComponent(cfgName), { method: 'PUT', body: JSON.stringify(strip(R)), auto: !!auto });
  }
  const deleteCfg = () => API('configs/' + encodeURIComponent(cfgName), { method: 'DELETE' });
  const configs = () => API('configs').catch(() => []);
  const comments = (per) => SNAP ? Promise.resolve((SNAP.COMS || {})[per] || {}) : API(`comments?rapport=${encodeURIComponent(cfgName)}&periode=${encodeURIComponent(PER[per][1])}`).catch(() => ({}));
  /* export : commentaires de chaque période ; une lecture en échec arrête l'export au lieu d'envoyer un rapport sans commentaire */
  const allComments = async () => { if (SNAP) return SNAP.COMS || {}; const keys = Object.keys(PER), l = await Promise.all(keys.map((per) => API(`comments?rapport=${encodeURIComponent(cfgName)}&periode=${encodeURIComponent(PER[per][1])}`))); return Object.fromEntries(keys.map((k, i) => [k, l[i] || {}])); };
  const saveComment = (per, bloc, texte, valide) => API('comments', { method: 'POST', body: JSON.stringify({ rapport: cfgName, periode: PER[per][1], bloc, texte, valide }) });
  const status = () => API('sp/status').catch(() => ({ connected: false }));

  // Photo des données pour l'export présentation (les fonctions ne sont pas copiées, les dates sont gardées)
  function snapshot(R) {
    const meta = {};
    Object.keys(SRC).forEach((n) => { meta[n] = JSON.parse(JSON.stringify(SRC[n])); });
    /* plannings : ceux du site seulement (la lecture ramène tous les sites) */
    const mine = (l) => (l && l[site] ? { [site]: l[site] } : {});
    return { SRC: meta, DATA, PLANS: { plan: mine(PLANS.plan), sst: mine(PLANS.sst) }, site, shortSite, code, cfgName, SYNO: synoSnap(R) };
  }
  window.LIVE = { snap: !!SNAP, djuKeys, monthLbl, srcName, energies: Object.entries(EN), needConso, consoEnergies, loadConso: loadSyno, conso, consoChoices, syno, synoSmall, synoFields, synoReady, snapshot, pred, ruleColor, opts, setOptions, parseSheet, addFile, deleteCfg, HOST, site, shortSite, code, PER, cumulTxt, endOf, SRC, DATA, ERR, load, loadSrc, fill, colsOf, plan, sst, cfgName, loadCfg, saveCfg, configs, comments, allComments, saveComment, status, strip, q, hn, fd, isNew: !SNAP && !q.get('cfg'), loc: q.get('loc') || '', from: q.get('from') || '', tpl: q.get('tpl') || '' };
})();
