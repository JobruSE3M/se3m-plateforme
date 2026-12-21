/* Administration : gestion des sites (GS_Clients), des comptes (GS_Users) et des accès par site (GS_Access).
   Écritures ligne par ligne. Suppression d'un site seulement après confirmation explicite. */
import { esc, nf, toast } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { LISTS } from '../config.js';
import { ROLE_LABEL, sitesFor, ROUTES, ADMIN_ONLY, WRITE_ADMIN, rightsFor, defaultRights } from '../core/roles.js';

const ROLE_SP = { admin: 'admin', user: 'user', rs: 'RS', ra: 'RA' };
const codeOf = (s) => (/(\d{3,6})\s*$/.exec(String(s || '').trim()) || [])[1] || '';

export async function adminEdit({ store, st, graph, box, isCurrent }) {
  let accessItems = [], clientItems = [], gmaoSites = null, open = null, hasModCol = false, qS = '', qU = '';
  const hit = (q, ...t) => !q || t.join(' ').toLowerCase().includes(q.toLowerCase());

  async function reload() {
    let accCols;
    [accessItems, clientItems, accCols] = await Promise.all([graph.items(LISTS.access.name), graph.items(LISTS.clients.name), graph.columns(LISTS.access.name).catch(() => [])]);
    hasModCol = accCols.some((c) => c.name === 'ModulesJSON');
    await Promise.all(['users', 'access', 'clients'].map((k) => store.load(k, { force: true })));
    st.sites = sitesFor(st.email, st.realRole, st.clients, st.access);
    window.dispatchEvent(new Event('se3m-sites'));
  }
  async function loadGmao() {
    const acc = new Map();
    for (const n of [LISTS.gmaoCorr.name, LISTS.gmaoPrev.name]) {
      try {
        const col = (await graph.columns(n)).find((c) => c.name === 'EnsembleImmobilier' || c.displayName === 'EnsembleImmobilier' || c.displayName === 'Ensemble immobilier');
        if (!col) continue;
        (await graph.items(n, { select: [col.name] })).forEach((i) => { const v = String(i.fields[col.name] || '').trim(); if (v) acc.set(v, (acc.get(v) || 0) + 1); });
      } catch (e) { /* liste absente */ }
    }
    const have = new Set(st.clients.map(codeOf).filter(Boolean)), names = new Set(st.clients.map((c) => c.toLowerCase()));
    gmaoSites = [...acc].filter(([v]) => { const c = codeOf(v); return c ? !have.has(c) : !names.has(v.toLowerCase()); }).sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  }
  const accLines = (mail) => accessItems.filter((i) => String(i.fields.Title || '').trim().toLowerCase() === mail);
  const run = async (fn, ok) => { try { await fn(); await reload(); toast(ok); } catch (e) { toast('Erreur : ' + e.message); } draw(); };

  /* Écrans réglables par compte (Accueil toujours visible, Administration réservée à l'admin) */
  const EDITABLE = ROUTES.filter((x) => x.route !== 'home:dash' && !ADMIN_ONLY.includes(x.route));
  const modSummary = (u) => {
    const c = st.modules[u.email];
    if (u.role === 'admin') return '<span class="muted">Tout (admin)</span>';
    if (!c) return '<span class="muted">Droits du rôle</span>';
    const r = rightsFor(u.role, c), n = EDITABLE.filter((x) => r[x.route]).length, w = EDITABLE.filter((x) => r[x.route] === 'w').length;
    return `<span class="tag neu" title="Droits propres au compte">Personnalisés</span> <small class="muted">${n} écran${n > 1 ? 's' : ''}, ${w} en écriture</small>`;
  };
  const modGrid = (u) => {
    const c = st.modules[u.email], r = rightsFor(u.role, c), def = defaultRights(u.role);
    if (!hasModCol) return `<div class="msg warn" style="margin-top:8px">${ic('alert')}<div>Pour régler les écrans de ce compte, ajoute la colonne <b>ModulesJSON</b> (Plusieurs lignes de texte) à la liste <b>GS_Access</b>.</div></div>`;
    let app = '';
    return `<div style="margin-top:12px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="modDef"${c ? '' : ' checked'}><b>Écrans : droits du rôle ${esc(ROLE_LABEL[u.role] || '')}</b> <small class="muted">(décocher pour régler chaque écran)</small></label>
      <div id="modGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:4px 16px;margin-top:8px${c ? '' : ';opacity:.5;pointer-events:none'}">${EDITABLE.map((x) => {
        const h = x.app !== app ? `<h6 style="grid-column:1/-1;margin:8px 0 0">${esc((app = x.app))}</h6>` : '';
        const v = r[x.route] || '', d = def[x.route] || '';
        return `${h}<label style="display:flex;gap:8px;align-items:center;justify-content:space-between"><span>${esc(x.label)}</span><select class="locin" style="width:130px;flex:none" data-mod="${x.route}" data-def="${d}">${[['', 'Aucun'], ['r', 'Lecture'], ...(WRITE_ADMIN.includes(x.route) ? [] : [['w', 'Écriture']])].map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
      }).join('')}</div></div>`;
  };

  function draw() {
    if (!isCurrent()) return;
    const users = st.users.slice().sort((a, b) => a.email.localeCompare(b.email));
    const nAcc = (c) => Object.values(st.access).filter((l) => l.includes(c)).length;
    box.innerHTML = `
    <div class="card" style="padding:0;margin-bottom:14px"><h3 style="padding:16px 16px 4px">Sites<span class="sp"></span><small class="muted" style="font-weight:400">${st.clients.length} site${st.clients.length > 1 ? 's' : ''} · GS_Clients</small></h3>
     <div style="padding:4px 16px 0"><input id="qSite" class="hsearch" type="search" placeholder="Rechercher un site…" value="${esc(qS)}" style="width:100%;max-width:420px"></div>
     <div class="f" style="display:flex;flex-direction:row;gap:8px;padding:8px 16px 12px;flex-wrap:wrap;align-items:center"><input id="newSite" placeholder="Nom du site, ex. CAMPUS ESSEC - 9516" style="flex:1;min-width:220px"><button class="btn pri" data-a="addSite">${ic('plus')}Ajouter le site</button></div>
     <div style="overflow:auto;max-height:340px"><table><thead><tr><th>Site</th><th class="num">Comptes avec accès</th><th></th></tr></thead><tbody>
     ${st.clients.filter((c) => hit(qS, c)).map((c) => `<tr><td>${esc(c)}</td><td class="num">${nf(nAcc(c))}</td><td class="num"><button class="btn" data-a="delSite" data-v="${esc(c)}" title="Supprimer le site de GS_Clients">Supprimer</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aucun site.</td></tr>'}
     </tbody></table></div>
     <div style="padding:12px 16px;border-top:1px solid var(--line)">
      ${gmaoSites === null ? `<button class="btn" data-a="scan">${ic('search')}Chercher les sites des DI / O.E.P. absents de GS_Clients</button>`
        : gmaoSites.length ? `<b>Sites trouvés dans les exports NouvelAtrium mais absents de GS_Clients</b><table style="margin-top:6px"><tbody>${gmaoSites.map(([v, n]) => `<tr><td>${esc(v)}</td><td class="num">${nf(n)} lignes</td><td class="num"><button class="btn" data-a="addGm" data-v="${esc(v)}">${ic('plus')}Ajouter</button></td></tr>`).join('')}</tbody></table>`
          : '<span class="muted">Tous les sites des DI et O.E.P. existent dans GS_Clients.</span>'}
     </div></div>
    <div class="card" style="padding:0"><h3 style="padding:16px 16px 4px">Comptes et accès<span class="sp"></span><small class="muted" style="font-weight:400">GS_Users · GS_Access</small></h3>
     <div style="padding:4px 16px 0"><input id="qUser" class="hsearch" type="search" placeholder="Rechercher un compte, un rôle, un site…" value="${esc(qU)}" style="width:100%;max-width:420px"></div>
     <div class="f" style="display:flex;flex-direction:row;gap:8px;padding:8px 16px 12px;flex-wrap:wrap;align-items:center"><input id="newMail" type="email" placeholder="prenom.nom@se3m.fr" style="flex:1;min-width:220px"><select id="newRole">${Object.entries(ROLE_LABEL).map(([k, l]) => `<option value="${k}"${k === 'rs' ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="btn pri" data-a="addUser">${ic('plus')}Ajouter le compte</button></div>
     <div style="overflow:auto"><table><thead><tr><th>Compte</th><th>Rôle</th><th>Sites</th><th>Écrans</th><th></th></tr></thead><tbody>
     ${users.filter((u) => hit(qU, u.email, ROLE_LABEL[u.role] || '', (st.access[u.email] || []).join(' '))).map((u) => { const mine = st.access[u.email] || []; return `<tr><td>${esc(u.email)}</td>
       <td><select class="locin" data-role="${esc(u.email)}">${Object.entries(ROLE_LABEL).map(([k, l]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></td>
       <td>${u.role === 'admin' ? '<span class="muted">Tous (admin)</span>' : esc(mine.join(', ')) || '<span class="muted">Aucun</span>'}${accLines(u.email).length > 1 ? `<br><small class="ferr">${accLines(u.email).length} lignes dans GS_Access pour ce compte : seule la dernière compte pour les sites. Supprime les autres dans SharePoint.</small>` : ''}
</td>
       <td>${modSummary(u)}</td>
       <td class="num">${u.role !== 'admin' && open !== u.email ? `<button class="btn" data-a="edit" data-v="${esc(u.email)}">Modifier les accès</button>` : ''}${u.email !== st.email ? ` <button class="btn" data-a="delUser" data-v="${esc(u.email)}" title="Supprimer le compte (GS_Users + ses accès GS_Access)">Supprimer</button>` : ''}</td></tr>
       ${open === u.email ? `<tr class="mod"><td colspan="5"><div style="display:flex;gap:14px;align-items:center"><b>Sites</b><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-a="allSites"${st.clients.length && st.clients.every((c) => mine.includes(c)) ? ' checked' : ''}><b>Tous les sites</b></label></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px 12px;margin-top:8px">${st.clients.map((c) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-site="${esc(c)}"${mine.includes(c) ? ' checked' : ''}>${esc(c)}</label>`).join('')}</div>
       ${modGrid(u)}<div style="display:flex;gap:8px;margin-top:12px"><button class="btn pri" data-a="saveAcc" data-v="${esc(u.email)}">Enregistrer les accès</button><button class="btn" data-a="close">Annuler</button></div></td></tr>` : ''}`; }).join('') || '<tr><td colspan="5" class="muted">Aucun compte.</td></tr>'}
     </tbody></table></div></div>`;
  }

  box.addEventListener('input', (e) => {
    const id = e.target.id; if (id !== 'qSite' && id !== 'qUser') return;
    if (id === 'qSite') qS = e.target.value; else qU = e.target.value;
    const pos = e.target.selectionStart; draw();
    const n = box.querySelector('#' + id); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    if (a === 'addSite') { const t = box.querySelector('#newSite').value.trim(); if (!t) return toast('Saisis le nom du site'); if (st.clients.some((c) => c.toLowerCase() === t.toLowerCase())) return toast('Ce site existe déjà'); return run(() => graph.createItem(LISTS.clients.name, { Title: t }), 'Site ajouté : ' + t); }
    if (a === 'addGm') return run(async () => { await graph.createItem(LISTS.clients.name, { Title: v }); gmaoSites = gmaoSites.filter(([x]) => x !== v); }, 'Site ajouté : ' + v);
    if (a === 'scan') { b.disabled = true; b.textContent = 'Lecture des DI et O.E.P.…'; await loadGmao(); return draw(); }
    if (a === 'delUser') {
      const u = st.users.find((x) => x.email === v); if (!u) return toast('Compte introuvable');
      if (!window.confirm(`Supprimer le compte « ${v} » ?\n\nIl ne pourra plus ouvrir la plateforme. Sa ligne GS_Users et ses accès GS_Access vont dans la corbeille SharePoint.`)) return;
      const acc = accessItems.filter((i) => String(i.fields.Title || '').trim().toLowerCase() === v);
      if (open === v) open = null;
      return run(async () => { await graph.deleteItem(LISTS.users.name, u.spId, { confirmed: true }); for (const i of acc) await graph.deleteItem(LISTS.access.name, i.id, { confirmed: true }); }, 'Compte supprimé : ' + v);
    }
    if (a === 'delSite') {
      const it = clientItems.find((i) => String(i.fields.Title || '').trim() === v); if (!it) return toast('Site introuvable');
      if (!window.confirm(`Supprimer « ${v} » de GS_Clients ?\n\nLe site disparaît de la plateforme (ses événements, devis et DI restent dans SharePoint). La ligne va dans la corbeille SharePoint.`)) return;
      return run(() => graph.deleteItem(LISTS.clients.name, it.id, { confirmed: true }), 'Site supprimé : ' + v);
    }
    if (a === 'addUser') {
      const m = box.querySelector('#newMail').value.trim().toLowerCase(), r = box.querySelector('#newRole').value;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return toast('Adresse e-mail invalide');
      if (st.users.some((u) => u.email === m)) return toast('Ce compte existe déjà');
      return run(async () => { await graph.createItem(LISTS.users.name, { Title: m, Role: ROLE_SP[r] }); open = r === 'admin' ? null : m; }, 'Compte ajouté : ' + m);
    }
    if (a === 'allSites') { box.querySelectorAll('[data-site]').forEach((x) => { x.checked = b.checked; }); return; }
    if (a === 'edit') { open = v; return draw(); }
    if (a === 'close') { open = null; return draw(); }
    if (a === 'saveAcc') {
      const sites = [...box.querySelectorAll('[data-site]:checked')].map((x) => x.dataset.site);
      const it = accLines(v).pop(); // compte en double : la dernière ligne est celle que l'app lit
      const fields = { ClientsJSON: JSON.stringify(sites) };
      const def = box.querySelector('#modDef');
      if (hasModCol && def) fields.ModulesJSON = def.checked ? '' : modulesValue();
      open = null;
      if (it && sameAccess(it.fields, fields)) { toast('Aucun changement'); return draw(); }
      return run(() => it ? graph.updateItem(LISTS.access.name, it.id, fields) : graph.createItem(LISTS.access.name, { Title: v, ...fields }), `Accès enregistrés (${sites.length} site${sites.length > 1 ? 's' : ''})`);
    }
  });
  /* Mêmes sites et mêmes droits que la ligne SharePoint (ordre ignoré) : rien à écrire */
  function sameAccess(cur, next) {
    const list = (v) => { try { return JSON.stringify(JSON.parse(v || '[]').filter((c) => st.clients.includes(c)).sort()); } catch (e) { return null; } };
    const mods = (v) => { try { return v ? JSON.stringify(Object.entries(JSON.parse(v)).sort()) : ''; } catch (e) { return null; } };
    return list(cur.ClientsJSON) === list(next.ClientsJSON) && (next.ModulesJSON === undefined || mods(cur.ModulesJSON) === mods(next.ModulesJSON));
  }
  /* Valeur ModulesJSON : chaque écran réglé, y compris « Aucun » implicite (absent du JSON) */
  function modulesValue() {
    const o = {};
    box.querySelectorAll('[data-mod]').forEach((x) => { if (x.value) o[x.dataset.mod] = x.value; });
    o['home:dash'] = 'r';
    return JSON.stringify(o);
  }
  box.addEventListener('change', (e) => {
    if (e.target.id === 'modDef') {
      const g = box.querySelector('#modGrid'); g.style.opacity = e.target.checked ? '.5' : ''; g.style.pointerEvents = e.target.checked ? 'none' : '';
      if (e.target.checked) g.querySelectorAll('[data-mod]').forEach((x) => { x.value = x.dataset.def; });
      return;
    }
    const s = e.target.closest('[data-role]'); if (!s) return;
    const u = st.users.find((x) => x.email === s.dataset.role); if (!u) return;
    if (u.email === st.email && s.value !== 'admin' && !window.confirm('Tu retires ton propre rôle admin : tu perdras l\'accès à cette page. Continuer ?')) { s.value = u.role; return; }
    run(() => graph.updateItem(LISTS.users.name, u.spId, { Role: ROLE_SP[s.value] }), `Rôle de ${u.email} : ${ROLE_LABEL[s.value]}`);
  });

  box.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
  try { await reload(); } catch (e) { box.innerHTML = `<div class="card empty"><b>Lecture impossible</b>${esc(e.message)}</div>`; return; }
  draw();
}
