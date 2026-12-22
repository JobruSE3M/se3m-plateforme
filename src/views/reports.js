/* Reporting › Rapports (lot 5) : rapports du site (GS_StudioConfigs) + propositions automatiques par site et bâtiment
   (RM + RE). « Ouvrir » ou « Créer » ouvre l'éditeur (studio intégré). Rien n'est écrit ici : la création se fait
   dans l'éditeur, au clic sur Enregistrer. Seule écriture ici : « Supprimer » (administrateur, après confirmation) retire
   un rapport enregistré de GS_StudioConfigs, avec ses éventuels morceaux « nom§2 », « nom§3 »… */
import { esc, toast, ls } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { proposeReports, buildingsOf, freeName, nameError, renamePlan } from '../core/reports.js';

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
    const card = (p) => `<div class="card rep tile${p.exists ? '' : ' todo'}" ${p.exists ? `data-open="${esc(p.name)}"` : ro ? '' : `data-new="${esc(p.name)}" data-from="${esc(p.from || '')}" data-tpl="${esc(p.type)}" data-loc="${esc(p.type === 'RM' && p.bat ? p.bat : '')}"`} tabindex="0">${th}
      <b>${esc(p.name)}</b><small>${esc(shortName)}${p.type ? ` · ${p.type === 'RM' ? 'Rapport mensuel' : 'Rapport énergétique'}` : ''}${p.bat ? ` · bâtiment ${esc(p.bat)}` : ''}</small>
      <div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap">${p.exists ? `<span class="tag okk">Enregistré</span><small class="muted">${mod.get(p.name) ? 'modifié le ' + fr(mod.get(p.name)) : ''}</small>${canDel ? `<span class="sp"></span><span class="renz" data-renz="${esc(p.name)}"><button class="btn" data-ren title="Renommer ce rapport">Renommer</button></span><span class="delz" data-delz="${esc(p.name)}"><button class="btn" data-del="${esc(p.name)}" title="Supprimer ce rapport de SharePoint">Supprimer</button></span>` : ''}` : `<span class="tag wip">À créer</span><small class="muted">${p.from ? 'copie de « ' + esc(p.from) + ' »' : 'rapport vide'}</small><span class="sp"></span>${hidden.has(p.name) ? `<button class="btn" data-unhide="${esc(p.name)}" title="Remettre cette proposition dans la liste">Rétablir</button>` : `<button class="btn" data-hide="${esc(p.name)}" title="Ne plus proposer ce rapport (sur cet appareil)">Masquer</button>`}`}</div></div>`;
    /* propositions « À créer » écartées : gardées sur cet appareil, par site (rien n'est écrit dans SharePoint) */
    const hKey = 'rep-hidden:' + st.site;
    const hidden = new Set(ls.get(hKey, []));
    const saveHidden = () => ls.set(hKey, [...hidden]);
    let showHidden = false;
    /* Modèles du site : « tpl§<site> – Modèle RM / RE » dans GS_StudioConfigs (le « § » les garde hors de la liste des rapports).
       « Nouveau RM / RE » copie le modèle du site ; sans modèle, le RM/RE du site ; sans rien, le modèle de base de l'éditeur. */
    const tplName = (k) => `tpl§${st.site} – Modèle ${k}`;
    const tplHas = (k) => rows.some((c) => c.t === tplName(k));
    const shortName = st.site.replace(/\s*-\s*(\d{3,6})\s*$/, ' · $1');
    let seg = st.repSeg || 'all';
    const draw = () => {
      const nHid = all.filter((p) => !p.exists && hidden.has(p.name)).length;
      const L = all.filter((p) => (showHidden || p.exists || !hidden.has(p.name)) && (seg === 'all' || (seg === 'ok' ? p.exists : !p.exists)));
      el.innerHTML = `<div class="filters"><div class="seg">${[['all', 'Tous'], ['ok', 'Enregistrés'], ['todo', 'À créer']].map(([k, l]) => `<button data-seg="${k}" class="${k === seg ? 'on' : ''}">${l}</button>`).join('')}</div><span class="sp"></span>${ro ? '' : `<button class="btn pri" id="nrm" title="Nouveau rapport mensuel : copie du RM du site, ou modèle de base">${ic('plus')}Nouveau RM</button><button class="btn pri" id="nre" title="Nouveau rapport énergétique : copie du RE du site, ou modèle de base">${ic('plus')}Nouveau RE</button>`}</div>
        <div class="grid g3 tpls" style="margin-bottom:12px">${['RM', 'RE'].map((k) => `<div class="card rep tile${tplHas(k) ? '' : ' todo'}" data-tplk="${k}" tabindex="0">${th}<b>Modèle ${k}</b><small>${shortName} · repris par « Nouveau ${k} »</small><div style="display:flex;gap:8px;align-items:center;margin-top:6px">${tplHas(k) ? '<span class="tag okk">Enregistré</span><small class="muted">clique pour le modifier</small>' : `<span class="tag wip">À créer</span><small class="muted">${!canDel ? 'pas encore défini pour ce site' : 'clique pour le définir (copie du ' + k + ' du site, ou modèle de base)'}</small>`}</div></div>`).join('')}</div>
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
      el.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => { cache = null; open({ new: b.dataset.new, from: b.dataset.from, loc: b.dataset.loc, tpl: b.dataset.tpl }); }));
      el.querySelectorAll('.rep[tabindex]').forEach((b) => (b.onkeydown = (e) => { if (e.key === 'Enter') b.click(); }));
      /* Nouveau RM / RE : copie du rapport du même type déjà en place sur le site (son modèle), sinon modèle de base */
      el.querySelectorAll('[data-tplk]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.tplk;
        if (tplHas(k)) { open({ cfg: tplName(k) }); return; }
        if (!canDel) return;
        const s = list.find((p) => p.type === k && !p.bat);
        cache = null; open({ new: tplName(k), from: s && s.exists ? s.name : '', tpl: k });
      }));
      const nouveau = (k) => {
        const s = list.find((p) => p.type === k && !p.bat);
        const base = `${s ? s.label : shortSite} – ${k === 'RM' ? 'Rapport mensuel' : 'Rapport énergétique'}`;
        cache = null;
        open({ new: freeName(base, configs.map((c) => c.t)), from: tplHas(k) ? tplName(k) : s && s.exists ? s.name : '', tpl: k });
      };
      if (el.querySelector('#nrm')) el.querySelector('#nrm').onclick = () => nouveau('RM');
      if (el.querySelector('#nre')) el.querySelector('#nre').onclick = () => nouveau('RE');
      /* Renommer (administrateur) : le rapport, ses morceaux « nom§2 »… et ses commentaires suivent le nouveau nom */
      el.querySelectorAll('[data-renz]').forEach((z) => {
        const name = z.dataset.renz;
        z.onclick = (e) => e.stopPropagation();
        z.onkeydown = (e) => e.stopPropagation();
        const base = () => { z.style.flexBasis = ''; z.innerHTML = '<button class="btn" data-ren title="Renommer ce rapport">Renommer</button>'; z.querySelector('[data-ren]').onclick = edit; };
        function edit() {
          z.style.flexBasis = '100%';
          z.innerHTML = `<input class="in" value="${esc(name)}" aria-label="Nouveau nom du rapport" style="width:100%;margin-bottom:6px"><div style="display:flex;gap:8px"><button class="btn pri" data-ok>Renommer</button><button class="btn ghost" data-no>Annuler</button></div><small class="ferr" data-err></small>`;
          const inp = z.querySelector('input'); inp.focus(); inp.select();
          z.querySelector('[data-no]').onclick = base;
          const go2 = async () => {
            const nn = inp.value.trim(), err = nameError(nn, name, configs.map((c) => c.t));
            if (err) { z.querySelector('[data-err]').textContent = err; return; }
            if (nn === name) { base(); return; }
            z.querySelectorAll('button').forEach((x) => (x.disabled = true));
            const done = [];
            try {
              for (const x of renamePlan(rows, name, nn)) { await graph.updateItem('GS_StudioConfigs', x.id, { Title: x.to }); done.push(x); }
            } catch (e) {
              for (const x of done.reverse()) { try { await graph.updateItem('GS_StudioConfigs', x.id, { Title: x.from }); } catch (e2) { /* rien de plus à faire */ } }
              cache = null; toast('Non renommé : ' + e.message); base(); return;
            }
            let warn = false;
            try {
              for (const i of await graph.items('GS_StudioComments')) if (i.fields.Rapport === name) await graph.updateItem('GS_StudioComments', i.id, { Rapport: nn, Title: `${nn}|${i.fields.Periode}|${i.fields.Bloc}` });
            } catch (e) { if (e.status !== 404) warn = true; }
            cache = null; toast(warn ? 'Rapport renommé, mais tous ses commentaires n\'ont pas suivi' : 'Rapport renommé');
            reports(ctx);
          };
          z.querySelector('[data-ok]').onclick = go2;
          inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') go2(); else if (e.key === 'Escape') base(); };
        }
        z.querySelector('[data-ren]').onclick = edit;
      });
    };
    draw();
  } catch (e) { cache = null; setSp('err'); el.innerHTML = `<div class="card empty"><b>Rapports illisibles</b>${esc(e.message)}</div>`; }
}
export const resetReports = () => { cache = null; };
