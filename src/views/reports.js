/* Reporting › Rapports (lot 5) : rapports du site (GS_StudioConfigs) + propositions automatiques par site et bâtiment
   (RM + RE). « Ouvrir » ou « Créer » ouvre l'éditeur (studio intégré). Rien n'est écrit ici : la création se fait
   dans l'éditeur, au clic sur Enregistrer. Seule écriture ici : « Supprimer » (administrateur, après confirmation) retire
   un rapport enregistré de GS_StudioConfigs, avec ses éventuels morceaux « nom§2 », « nom§3 »… */
import { esc, toast, ls } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { proposeReports, buildingsOf } from '../core/reports.js';

let cache = null;
export async function reports(ctx) {
  const { store, st, el, go, setSp, isCurrent, graph } = ctx;
  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b></div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  try {
    if (!cache) cache = graph.items('GS_StudioConfigs', { select: ['Title', 'Modified'] }).then((it) => it.map((i) => ({ id: i.id, t: i.fields.Title || '', m: i.fields.Modified || '' })).filter((c) => c.t));
    const [rows] = await Promise.all([cache, store.load('meters').catch(() => []), store.load('entries').catch(() => [])]);
    const configs = rows.filter((c) => !c.t.includes('§')).sort((a, b) => a.t.localeCompare(b.t));
    setSp('ok');
    if (!isCurrent()) return;
    const bats = buildingsOf(st.site, st.meters || [], st.entries || []);
    const { list, others } = proposeReports(st.site, configs.map((c) => c.t), bats);
    const ro = store.role === 'rs' || store.role === 'ra';
    const canDel = store.role === 'admin';  /* l'éditeur refuse déjà la suppression aux autres rôles */
    const open = (o) => { st.repOpen = o; go('rep', 'edit'); };
    const mod = new Map(configs.map((c) => [c.t, c.m]));
    const all = [...list, ...others.map((n) => ({ type: '', label: '', bat: null, name: n, exists: true }))];
    const fr = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
    const TH = [[8, 10, 50, 8, 'var(--ink)'], [8, 26, 40, 40, '#2E6FE8'], [52, 26, 40, 40, '#BACF18'], [8, 72, 84, 18, 'var(--line)']];
    const th = `<div class="th">${TH.map((x) => `<i style="left:${x[0]}%;top:${x[1]}%;width:${x[2]}%;height:${x[3]}%;background:${x[4]};opacity:.75"></i>`).join('')}</div>`;
    const card = (p) => `<div class="card rep tile${p.exists ? '' : ' todo'}" ${p.exists ? `data-open="${esc(p.name)}"` : ro ? '' : `data-new="${esc(p.name)}" data-from="${esc(p.from || '')}" data-loc="${esc(p.type === 'RM' && p.bat ? p.bat : '')}"`} tabindex="0">${th}
      <b>${esc(p.name)}</b><small>${esc(shortName)}${p.type ? ` · ${p.type === 'RM' ? 'Rapport mensuel' : 'Rapport énergétique'}` : ''}${p.bat ? ` · bâtiment ${esc(p.bat)}` : ''}</small>
      <div style="display:flex;gap:8px;align-items:center;margin-top:6px">${p.exists ? `<span class="tag okk">Enregistré</span><small class="muted">${mod.get(p.name) ? 'modifié le ' + fr(mod.get(p.name)) : ''}</small>${canDel ? `<span class="sp"></span><span class="delz" data-delz="${esc(p.name)}"><button class="btn" data-del="${esc(p.name)}" title="Supprimer ce rapport de SharePoint">Supprimer</button></span>` : ''}` : `<span class="tag wip">À créer</span><small class="muted">${p.from ? 'copie de « ' + esc(p.from) + ' »' : 'rapport vide'}</small><span class="sp"></span>${hidden.has(p.name) ? `<button class="btn" data-unhide="${esc(p.name)}" title="Remettre cette proposition dans la liste">Rétablir</button>` : `<button class="btn" data-hide="${esc(p.name)}" title="Ne plus proposer ce rapport (sur cet appareil)">Masquer</button>`}`}</div></div>`;
    /* propositions « À créer » écartées : gardées sur cet appareil, par site (rien n'est écrit dans SharePoint) */
    const hKey = 'rep-hidden:' + st.site;
    const hidden = new Set(ls.get(hKey, []));
    const saveHidden = () => ls.set(hKey, [...hidden]);
    let showHidden = false;
    const shortName = st.site.replace(/\s*-\s*(\d{3,6})\s*$/, ' · $1');
    let seg = st.repSeg || 'all';
    const draw = () => {
      const nHid = all.filter((p) => !p.exists && hidden.has(p.name)).length;
      const L = all.filter((p) => (showHidden || p.exists || !hidden.has(p.name)) && (seg === 'all' || (seg === 'ok' ? p.exists : !p.exists)));
      el.innerHTML = `<div class="filters"><div class="seg">${[['all', 'Tous'], ['ok', 'Enregistrés'], ['todo', 'À créer']].map(([k, l]) => `<button data-seg="${k}" class="${k === seg ? 'on' : ''}">${l}</button>`).join('')}</div><span class="sp"></span>${ro ? '' : `<button class="btn pri" id="nr">${ic('plus')}Nouveau rapport</button>`}</div>
        ${L.length ? `<div class="grid g3">${L.map(card).join('')}</div>` : '<div class="card empty"><b>Aucun rapport ici</b></div>'}
        <p class="muted" style="font-size:12px;margin-top:12px">« À créer » : proposé automatiquement (RM et RE pour le site et chaque bâtiment${bats.length ? ' : ' + bats.map(esc).join(', ') : ''}). Clique pour l'ouvrir dans l'éditeur, en copie du rapport du site filtrée sur le bâtiment ; il n'est créé qu'à l'enregistrement. Une proposition inutile se retire avec « Masquer » (sur cet appareil).${nHid ? ` <button class="btn ghost" id="shh">${showHidden ? 'Cacher de nouveau' : 'Afficher'} ${nHid > 1 ? 'les ' + nHid + ' propositions masquées' : 'la proposition masquée'}</button>` : ''}</p>`;
      el.querySelectorAll('[data-hide]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); hidden.add(b.dataset.hide); saveHidden(); draw(); }));
      el.querySelectorAll('[data-unhide]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); hidden.delete(b.dataset.unhide); saveHidden(); draw(); }));
      if (el.querySelector('#shh')) el.querySelector('#shh').onclick = () => { showHidden = !showHidden; draw(); };
      el.querySelectorAll('[data-seg]').forEach((b) => (b.onclick = () => { seg = st.repSeg = b.dataset.seg; draw(); }));
      /* confirmation dans la page (les boîtes confirm() sont bloquées dans certaines fenêtres d'app) : « Supprimer » → « Confirmer » / « Annuler » */
      el.querySelectorAll('[data-delz]').forEach((z) => {
        const name = z.dataset.delz;
        const base = () => { z.innerHTML = `<button class="btn" data-del title="Supprimer ce rapport de SharePoint">Supprimer</button>`; z.querySelector('[data-del]').onclick = (e) => { e.stopPropagation(); ask(); }; };
        const ask = () => {
          z.innerHTML = `<small class="ferr">Supprimer définitivement ?</small> <button class="btn" data-yes>Confirmer</button> <button class="btn ghost" data-no>Annuler</button>`;
          z.querySelector('[data-no]').onclick = (e) => { e.stopPropagation(); base(); };
          z.querySelector('[data-yes]').onclick = async (e) => {
            e.stopPropagation();
            z.querySelectorAll('button').forEach((x) => (x.disabled = true));
            try {
              const ids = rows.filter((c) => c.t === name || c.t.startsWith(name + '§')).map((c) => c.id);
              for (const id of ids) await graph.deleteItem('GS_StudioConfigs', id, { confirmed: true });
              cache = null; toast('Rapport supprimé');
              reports(ctx);
            } catch (err) { cache = null; toast('Non supprimé : ' + err.message); base(); }
          };
        };
        base();
      });
      el.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => open({ cfg: b.dataset.open })));
      el.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => { cache = null; open({ new: b.dataset.new, from: b.dataset.from, loc: b.dataset.loc }); }));
      el.querySelectorAll('.rep[tabindex]').forEach((b) => (b.onkeydown = (e) => { if (e.key === 'Enter') b.click(); }));
      if (el.querySelector('#nr')) el.querySelector('#nr').onclick = () => { cache = null; open({}); };
    };
    draw();
  } catch (e) { cache = null; setSp('err'); el.innerHTML = `<div class="card empty"><b>Rapports illisibles</b>${esc(e.message)}</div>`; }
}
export const resetReports = () => { cache = null; };
