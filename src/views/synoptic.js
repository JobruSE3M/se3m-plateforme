/* Gestion de site › Synoptique (lot 4e) : arbre des compteurs par énergie.
   PC : glisser un compteur sur un autre pour le rattacher, sur « Non rattachés » pour le détacher.
   Partout : clic sur un compteur -> choisir son parent. Bilan par nœud (Σ sous-compteurs / conso relevée).
   « Proposer l'arbre » : rapprochement automatique des sommes, chaque proposition est validée à la main.
   Enregistrement : un PATCH GS_Meters par compteur parent modifié (LinkedMeters, IsGeneral, IsCalculated). */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { ENERGY_TYPES, ENERGY_LABEL, batsOf, inBat, NO_BAT, energyIndex, periodOf, addMonths, chartConso, linkedOf, ENERGY_COLOR } from '../core/meters.js';
import { buildTree, balance, series, proposeTree, ownIds, withLinks, layTree, hangTree } from '../core/synoptic.js';

const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const ml = (p) => `${MC[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

let energy = null, bat = 'all', period = null, lastSite = null;
let links = null;           // Map parent -> [enfants] en cours d'édition
const dirty = new Set();    // parents modifiés
let props = null;           // propositions de l'algorithme
let flash = null;

export async function synoptic(ctx) {
  const { store, st, el, setSp, isCurrent, openDrawer, toast } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try { await Promise.all([store.load('meters'), store.load('readings'), store.load('generalConsumptions').catch(() => [])]); setSp('ok'); }
  catch (e) { setSp('err'); el.innerHTML = `<div class="card empty"><b>Compteurs illisibles</b>${esc(e.message)}</div>`; return; }
  if (!isCurrent()) return;
  if (lastSite !== st.site) { lastSite = st.site; links = null; dirty.clear(); props = null; energy = null; bat = 'all'; }
  const can = store.role === 'admin' && store.canWrite(st.site).ok;
  const mobile = () => typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches;

  const siteM = () => st.meters.filter((m) => m.clientId === st.site);
  const initLinks = () => { links = new Map(); siteM().forEach((m) => { const k = linkedOf(m); if (k.length) links.set(m.id, [...k]); }); };
  // À chaque ouverture : liens relus (Données › Compteurs a pu les changer) ; seuls les parents modifiés ici et non enregistrés sont gardés
  const mine = new Map([...dirty].map((p) => [p, (links && links.get(p)) || []]));
  initLinks();
  mine.forEach((ks, p) => { if (ks.length) links.set(p, ks); else links.delete(p); });
  const own = ownIds(st.readings, st.generalConsumptions), hasOwn = (id) => own.has(id);

  /* ---------- édition des liens ---------- */
  const parentOf = (id) => { for (const [p, ks] of links) if (ks.includes(id)) return p; return null; };
  const isDesc = (a, b) => { // b est-il descendant de a ?
    const st2 = [...(links.get(a) || [])]; const seen = new Set();
    while (st2.length) { const x = st2.pop(); if (x === b) return true; if (seen.has(x)) continue; seen.add(x); st2.push(...(links.get(x) || [])); }
    return false;
  };
  function attach(child, parent) {
    if (child === parent || (parent && isDesc(child, parent))) { toast('Impossible : ça créerait une boucle'); return false; }
    const old = parentOf(child);
    if (old === parent) return false;
    if (old) { links.set(old, links.get(old).filter((k) => k !== child)); if (!links.get(old).length) links.delete(old); dirty.add(old); }
    if (parent) { links.set(parent, [...(links.get(parent) || []), child]); dirty.add(parent); }
    return true;
  }

  function draw() {
    const all = siteM();
    const bats = batsOf(all);
    if (bat !== 'all' && bat !== NO_BAT && !bats.includes(bat)) bat = 'all';
    const ens = ENERGY_TYPES.filter((e) => all.some((m) => m.energyType === e));
    if (!ens.length) { el.innerHTML = '<div class="card empty"><b>Aucun compteur sur ce site</b>Importe un historique (Données › Import compteurs).</div>'; return; }
    if (!ens.includes(energy)) { energy = ens[0]; props = null; }
    const ms = all.filter((m) => m.energyType === energy && inBat(m, bat));
    const X = energyIndex({ meters: st.meters, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
    if (!period) { period = addMonths(periodOf(new Date()), -1); for (let i = 0; i < 24; i++) { const p = addMonths(periodOf(new Date()), -i); if (ms.some((m) => chartConso(X, m, p) != null)) { period = p; break; } } }
    // vue « en cours d'édition » : liens locaux appliqués aux compteurs
    const view = withLinks(ms, links, hasOwn);
    const XV = energyIndex({ meters: view, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
    const T = buildTree(view, links);
    const color = ENERGY_COLOR[energy] || 'var(--pri)';
    const unit = (ms[0] && ms[0].unit) || '';
    const propIds = new Set((props || []).flatMap((p) => p.kids.map((k) => p.parent + '>' + k)));

    const nodeHtml = (n) => {
      const m = n.m, kids = n.kids.map((k) => k.m);
      const c = chartConso(XV, m, period);
      const b = kids.length ? balance(XV, m, kids, period, true) : null;
      const st0 = b ? b.state : null;
      const bar = b && b.pct != null ? `<div class="sy-bal ${st0}"><i style="width:${Math.min(100, Math.max(0, b.pct))}%"></i></div><small class="sy-bt ${st0}">${st0 === 'ok' ? `Σ sous-compteurs = ${String(b.pct).replace('.', ',')} %` : st0 === 'over' ? `Σ sous-compteurs dépasse de ${nf(-b.gap)} ${esc(m.unit)}` : `Non sous-compté : ${nf(b.gap)} ${esc(m.unit)} (${String(Math.round((100 - b.pct) * 10) / 10).replace('.', ',')} %)`}</small>`
        : b && b.state === 'calc' ? `<small class="sy-bt">Calculé = Σ de ${kids.length} sous-compteur${kids.length > 1 ? 's' : ''}</small>` : '';
      return `<div class="sy-node${kids.length ? ' gen' : ''}" data-id="${esc(m.id)}" draggable="${can}" tabindex="0" style="--ec:${color}">
        <div class="sy-top"><span class="sy-dot"></span><b title="${esc(m.name)}">${esc(m.name)}</b></div>
        <div class="sy-val">${c == null ? '<span class="muted">—</span>' : `${nf(c)} <small>${esc(m.unit)}</small>`}</div>${bar}</div>`;
    };
    // disposition de haut en bas ; hauteurs mesurées après affichage (nom complet sur plusieurs lignes)
    const W = 250;
    const flat = []; const walk = (n) => { flat.push(n); n.kids.forEach(walk); }; T.roots.forEach(walk);
    const before = el.querySelector('.sy-board'), seen = before && before.dataset.board === energy ? before.scrollLeft : null;
    const place = () => {
      const cv = el.querySelector('.sy-canvas'); if (!cv) return;
      const board = cv.parentElement, room = (board.clientWidth || 1000) - 50;
      const box = new Map([...cv.querySelectorAll('.sy-abs')].map((d) => [d.firstElementChild.dataset.id, d]));
      const hs = new Map([...box].map(([id, d]) => [id, d.offsetHeight || 90]));
      const heightOf = (id) => hs.get(id);
      let lay = layTree(T.roots, { W, heightOf, cols: Math.min(4, Math.max(1, Math.floor(room / (W + 38)))), maxW: room });
      // trop large pour l'écran : disposition compacte, la moins haute qui tient en largeur
      for (let maxH = 200; lay.width > room && maxH <= 6000; maxH += 100) { const t = hangTree(T.roots, { W, heightOf, maxH, maxW: room, rowGap: 44, stackGap: 12, rootGap: 40 }); if (t.width <= room || maxH === 6000) lay = t; }
      const { at, links: lk, width, height } = lay;
      box.forEach((d, id) => { d.style.left = at.get(id).x + 'px'; d.style.top = at.get(id).y + 'px'; });
      cv.style.width = width + 'px'; cv.style.height = height + 'px';
      cv.querySelector('svg').innerHTML = lk.map((l) => `<path class="sy-link${propIds.has(l.from + '>' + l.to) ? ' prop' : ''}" d="${l.d}"/>`).join('');
      // arbre plus large que l'écran : on garde la position, sinon on part du premier général
      if (width > room) board.scrollLeft = seen != null ? seen : at.get(T.roots[0].m.id).x + W / 2 - room / 2;
    };

    const pc = !mobile();
    const treeHtml = !T.roots.length ? `<div class="sy-empty">${ic('tree', 30)}<b>Aucun lien pour l'instant</b><span class="muted">${can ? (pc ? 'Glisse un compteur sur un autre (même dans la colonne de gauche) pour le rattacher, ou clique sur « Proposer l\'arbre ».' : 'Touche un compteur pour choisir son compteur parent, ou « Proposer l\'arbre ».') : 'Aucun sous-comptage défini pour cette énergie.'}</span></div>`
      : pc ? `<div class="sy-canvas" style="--ec:${color}"><svg width="100%" height="100%"></svg>
          ${flat.map((n) => `<div class="sy-abs" style="width:${W}px">${nodeHtml(n)}</div>`).join('')}</div>`
        : `<div class="sy-list">${flat.map((n) => `<div style="margin-left:${n.depth * 16}px" class="sy-li${n.depth ? ' sub' : ''}">${nodeHtml(n)}</div>`).join('')}</div>`;

    const propHtml = props == null ? '' : props.length ? `<div class="card sy-props"><h3 style="margin-top:0">${ic('spark')} ${props.length} proposition${props.length > 1 ? 's' : ''}</h3>
        ${props.map((p, i) => { const nm = (id) => esc((st.meters.find((m) => m.id === id) || {}).name || id); return `<div class="sy-prop"><div><b>${nm(p.parent)}</b> ${p.partial ? 'comprend' : '≈'} ${p.kids.map(nm).join(' + ')}<br><small class="${p.partial ? 'sy-bt under' : 'muted'}">${p.partial ? `À vérifier : ${p.share} % du général expliqué, le reste n'est pas sous-compté (${p.months} mois)` : `écart moyen ${String(p.err).replace('.', ',')} % sur ${p.months} mois`}</small></div><span class="sp"></span>${can ? `<button class="btn ghost" data-px="${i}">Ignorer</button><button class="btn pri" data-pa="${i}">${ic('check')}Appliquer</button>` : ''}</div>`; }).join('')}</div>`
      : `<div class="card sy-props"><b>${ic('spark')} Aucune somme cohérente trouvée</b><p class="muted" style="margin:4px 0 0;font-size:12.5px">Il faut au moins 6 mois de relevés en commun, une même unité, et un général dont la conso suit celle de ses sous-compteurs. Rattache les autres compteurs à la main.</p></div>`;

    el.innerHTML = `<div class="card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
      <b style="font-size:15px">Synoptique · ${esc(ENERGY_LABEL[energy] || energy)}</b>
      <input type="month" id="yM" value="${period.slice(0, 7)}" class="hsearch" style="width:auto">
      ${bats.length ? `<select id="yB" class="pill" style="min-height:34px"><option value="all">Tous les bâtiments</option>${bats.map((b) => `<option${b === bat ? ' selected' : ''}>${esc(b)}</option>`).join('')}<option value="${NO_BAT}"${bat === NO_BAT ? ' selected' : ''}>Sans bâtiment</option></select>` : ''}
      <span class="sp"></span>
      <button class="btn" id="yProp">${ic('spark')}Proposer l'arbre</button>
      <div style="flex-basis:100%;display:flex;gap:6px;overflow:auto">${ens.map((e) => `<button class="btn${e === energy ? ' pri' : ' ghost'}" data-en="${esc(e)}">${esc(ENERGY_LABEL[e] || e)}</button>`).join('')}</div>
    </div>
    ${propHtml}
    <div class="sy-wrap">
      <aside class="card sy-tray" id="yTray"><h3 style="margin-top:0">Non rattachés <span class="muted">${T.loose.length}</span></h3>
        <div class="sy-tl">${T.loose.map((m) => { const c = chartConso(XV, m, period); return `<div class="sy-chip" data-id="${esc(m.id)}" draggable="${can}" tabindex="0" style="--ec:${color}"><span class="sy-dot"></span><span class="sy-cn" title="${esc(m.name)}">${esc(m.name)}</span><small>${c == null ? '—' : nf(c)}</small></div>`; }).join('') || '<span class="muted" style="font-size:12.5px">Tous les compteurs sont dans l\'arbre.</span>'}</div>
        ${can && pc ? '<p class="muted sy-hint">Dépose ici un compteur pour le détacher.</p>' : ''}
      </aside>
      <section class="card sy-board" data-board="${esc(energy)}" style="--ec:${color}">${treeHtml}</section>
    </div>
    ${dirty.size && can ? `<div class="savebar"><b>${dirty.size} compteur${dirty.size > 1 ? 's' : ''} parent${dirty.size > 1 ? 's' : ''} modifié${dirty.size > 1 ? 's' : ''}</b><span class="sp"></span><button class="btn" id="yUndo">Annuler</button><button class="btn pri" id="ySave">${ic('check')}Enregistrer</button></div>` : ''}
    <p class="muted" style="font-size:12px;margin-top:8px">Bilan sur ${ml(period)} · unité ${esc(unit)}. Vert : la somme des sous-compteurs colle au général (± 5 %). Orange : part non sous-comptée. Rouge : la somme dépasse le général (lien ou index à vérifier).</p>`;
    place();
    if (flash) { const f = el.querySelector(`.sy-node[data-id="${CSS.escape(flash)}"]`); if (f) f.classList.add('pop'); flash = null; }
    wire(ms);
  }

  function wire(ms) {
    el.querySelectorAll('[data-en]').forEach((b) => (b.onclick = () => { energy = b.dataset.en; props = null; period = null; draw(); }));
    el.querySelector('#yM').onchange = (e) => { if (e.target.value) { period = e.target.value + '-01'; draw(); } };
    if (el.querySelector('#yB')) el.querySelector('#yB').onchange = (e) => { bat = e.target.value; props = null; draw(); };
    el.querySelector('#yProp').onclick = () => {
      const X = energyIndex({ meters: st.meters, readings: st.readings, generalConsumptions: st.generalConsumptions || [] });
      const { S } = series(X, ms, period, 24);
      props = proposeTree(ms, S).filter((p) => !p.kids.every((k) => parentOf(k) === p.parent))
        // une somme partielle ne défait jamais un lien déjà en place
        .filter((p) => !p.partial || p.kids.every((k) => [null, p.parent].includes(parentOf(k))));
      draw();
    };
    el.querySelectorAll('[data-pa]').forEach((b) => (b.onclick = () => { const p = props[+b.dataset.pa]; p.kids.forEach((k) => attach(k, p.parent)); props = props.filter((x) => x !== p); if (!props.length) props = null; flash = p.parent; draw(); }));
    el.querySelectorAll('[data-px]').forEach((b) => (b.onclick = () => { props.splice(+b.dataset.px, 1); if (!props.length) props = null; draw(); }));
    if (el.querySelector('#yUndo')) el.querySelector('#yUndo').onclick = () => { initLinks(); dirty.clear(); draw(); };
    if (el.querySelector('#ySave')) el.querySelector('#ySave').onclick = save;
    // clic : choisir le parent
    el.querySelectorAll('.sy-node, .sy-chip').forEach((n) => { n.onclick = () => pick(n.dataset.id, ms); n.onkeydown = (e) => { if (e.key === 'Enter') pick(n.dataset.id, ms); }; });
    if (!can) return;
    // glisser-déposer (PC)
    let dragId = null;
    el.querySelectorAll('[draggable="true"]').forEach((n) => {
      n.addEventListener('dragstart', (e) => { dragId = n.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); n.classList.add('dragging'); el.querySelector('.sy-wrap').classList.add('dnd'); });
      n.addEventListener('dragend', () => { n.classList.remove('dragging'); el.querySelector('.sy-wrap') && el.querySelector('.sy-wrap').classList.remove('dnd'); });
    });
    el.querySelectorAll('.sy-node, .sy-chip').forEach((t) => {
      t.addEventListener('dragover', (e) => { if (dragId && dragId !== t.dataset.id && !isDesc(dragId, t.dataset.id)) { e.preventDefault(); t.classList.add('over'); } });
      t.addEventListener('dragleave', () => t.classList.remove('over'));
      t.addEventListener('drop', (e) => { e.preventDefault(); t.classList.remove('over'); if (attach(dragId, t.dataset.id)) { flash = t.dataset.id; draw(); } });
    });
    const tray = el.querySelector('#yTray');
    tray.addEventListener('dragover', (e) => { if (dragId && parentOf(dragId)) { e.preventDefault(); tray.classList.add('over'); } });
    tray.addEventListener('dragleave', () => tray.classList.remove('over'));
    tray.addEventListener('drop', (e) => { e.preventDefault(); tray.classList.remove('over'); if (attach(dragId, null)) draw(); });
    // la zone vide de l'arbre accepte un compteur non rattaché : il devient une tête d'arbre quand on lui rattache quelque chose
  }

  /* Fiche rapide : parent + sous-compteurs (utilisable au doigt) */
  function pick(id, ms) {
    const m = st.meters.find((x) => x.id === id); if (!m) return;
    const par = parentOf(id);
    const kids = links.get(id) || [];
    const opts = ms.filter((o) => o.id !== id && !isDesc(id, o.id));
    openDrawer(`<h2 style="margin:0 0 4px">${esc(m.name)}</h2><p class="muted" style="margin:0 0 14px">${esc(ENERGY_LABEL[m.energyType] || m.energyType)} · ${esc(m.unit)}</p>
      <div class="f"><label for="y_par">Rattaché à</label><select id="y_par"${can ? '' : ' disabled'}><option value="">— aucun (tête d'arbre ou non rattaché) —</option>${opts.map((o) => `<option value="${esc(o.id)}"${o.id === par ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>
      <h3 style="margin:16px 0 6px">Sous-compteurs</h3>
      ${kids.length ? kids.map((k) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)"><span style="flex:1">${esc((st.meters.find((x) => x.id === k) || {}).name || k)}</span>${can ? `<button class="btn ghost icon" data-un="${esc(k)}" title="Détacher" aria-label="Détacher">${ic('x')}</button>` : ''}</div>`).join('') : '<p class="muted" style="font-size:12.5px">Aucun.</p>'}
      ${can ? `<div class="f" style="margin-top:10px"><label for="y_add">Ajouter un sous-compteur</label><select id="y_add"><option value="">— choisir —</option>${ms.filter((o) => o.id !== id && !isDesc(o.id, id) && !kids.includes(o.id)).map((o) => `<option value="${esc(o.id)}">${esc(o.name)}${parentOf(o.id) ? ' (déplacé)' : ''}</option>`).join('')}</select></div>
      <p class="muted" style="font-size:12px">Les changements s'appliquent tout de suite à l'arbre ; « Enregistrer » en bas de page les écrit dans SharePoint.</p>` : ''}`);
    const D = document.querySelector('#drawer');
    const ps = D.querySelector('#y_par');
    if (ps && can) ps.onchange = () => { if (attach(id, ps.value || null)) { flash = ps.value; draw(); pick(id, ms); } };
    D.querySelectorAll('[data-un]').forEach((b) => (b.onclick = () => { attach(b.dataset.un, null); draw(); pick(id, ms); }));
    const ad = D.querySelector('#y_add');
    if (ad) ad.onchange = () => { if (ad.value && attach(ad.value, id)) { flash = id; draw(); pick(id, ms); } };
  }

  async function save() {
    const b = el.querySelector('#ySave'); if (b) b.disabled = true;
    setSp('load');
    let ok = 0; const ko = [];
    for (const pid of [...dirty]) {
      const m = st.meters.find((x) => x.id === pid); if (!m) { dirty.delete(pid); continue; }
      const kids = links.get(pid) || [];
      const patch = kids.length ? { isGeneral: true, linkedMeters: kids, isCalculated: !hasOwn(pid) } : { linkedMeters: [], isCalculated: false };
      try { await store.saveMeter(m, patch); ok++; dirty.delete(pid); } catch (e) { ko.push(`${m.name} : ${e.message}`); }
    }
    setSp(ko.length ? 'err' : 'ok');
    toast(ko.length ? `${ok} enregistré(s), ${ko.length} erreur(s) : ${ko[0]}` : `${ok} compteur(s) enregistré(s)`);
    draw();
  }

  draw();
}
