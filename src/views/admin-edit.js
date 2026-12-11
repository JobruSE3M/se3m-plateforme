/* Administration : gestion des sites (GS_Clients), des comptes (GS_Users) et des accès par site (GS_Access).
   Écritures ligne par ligne. Suppression d'un site seulement après confirmation explicite. */
import { esc, nf, toast } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { LISTS } from '../config.js';
import { ROLE_LABEL, sitesFor } from '../core/roles.js';

const ROLE_SP = { admin: 'admin', user: 'user', rs: 'RS', ra: 'RA' };
const codeOf = (s) => (/(\d{3,6})\s*$/.exec(String(s || '').trim()) || [])[1] || '';

export async function adminEdit({ store, st, graph, box, isCurrent }) {
  let accessItems = [], clientItems = [], gmaoSites = null, open = null;

  async function reload() {
    [accessItems, clientItems] = await Promise.all([graph.items(LISTS.access.name), graph.items(LISTS.clients.name)]);
    await Promise.all(['users', 'access', 'clients'].map((k) => store.load(k, { force: true })));
    st.sites = sitesFor(st.email, st.realRole, st.clients, st.access);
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
  const run = async (fn, ok) => { try { await fn(); await reload(); toast(ok); } catch (e) { toast('Erreur : ' + e.message); } draw(); };

  function draw() {
    if (!isCurrent()) return;
    const users = st.users.slice().sort((a, b) => a.email.localeCompare(b.email));
    const nAcc = (c) => Object.values(st.access).filter((l) => l.includes(c)).length;
    box.innerHTML = `
    <div class="card" style="padding:0;margin-bottom:14px"><h3 style="padding:16px 16px 4px">Sites<span class="sp"></span><small class="muted" style="font-weight:400">${st.clients.length} site${st.clients.length > 1 ? 's' : ''} · GS_Clients</small></h3>
     <div class="f" style="display:flex;flex-direction:row;gap:8px;padding:8px 16px 12px;flex-wrap:wrap;align-items:center"><input id="newSite" placeholder="Nom du site, ex. CAMPUS ESSEC - 9516" style="flex:1;min-width:220px"><button class="btn pri" data-a="addSite">${ic('plus')}Ajouter le site</button></div>
     <div style="overflow:auto;max-height:340px"><table><thead><tr><th>Site</th><th class="num">Comptes avec accès</th><th></th></tr></thead><tbody>
     ${st.clients.map((c) => `<tr><td>${esc(c)}</td><td class="num">${nf(nAcc(c))}</td><td class="num"><button class="btn" data-a="delSite" data-v="${esc(c)}" title="Supprimer le site de GS_Clients">Supprimer</button></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aucun site.</td></tr>'}
     </tbody></table></div>
     <div style="padding:12px 16px;border-top:1px solid var(--line)">
      ${gmaoSites === null ? `<button class="btn" data-a="scan">${ic('search')}Chercher les sites des DI / O.E.P. absents de GS_Clients</button>`
        : gmaoSites.length ? `<b>Sites trouvés dans les exports NouvelAtrium mais absents de GS_Clients</b><table style="margin-top:6px"><tbody>${gmaoSites.map(([v, n]) => `<tr><td>${esc(v)}</td><td class="num">${nf(n)} lignes</td><td class="num"><button class="btn" data-a="addGm" data-v="${esc(v)}">${ic('plus')}Ajouter</button></td></tr>`).join('')}</tbody></table>`
          : '<span class="muted">Tous les sites des DI et O.E.P. existent dans GS_Clients.</span>'}
     </div></div>
    <div class="card" style="padding:0"><h3 style="padding:16px 16px 4px">Comptes et accès<span class="sp"></span><small class="muted" style="font-weight:400">GS_Users · GS_Access</small></h3>
     <div class="f" style="display:flex;flex-direction:row;gap:8px;padding:8px 16px 12px;flex-wrap:wrap;align-items:center"><input id="newMail" type="email" placeholder="prenom.nom@se3m.fr" style="flex:1;min-width:220px"><select id="newRole">${Object.entries(ROLE_LABEL).map(([k, l]) => `<option value="${k}"${k === 'rs' ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="btn pri" data-a="addUser">${ic('plus')}Ajouter le compte</button></div>
     <div style="overflow:auto"><table><thead><tr><th>Compte</th><th>Rôle</th><th>Sites</th><th></th></tr></thead><tbody>
     ${users.map((u) => { const mine = st.access[u.email] || []; return `<tr><td>${esc(u.email)}</td>
       <td><select class="locin" data-role="${esc(u.email)}">${Object.entries(ROLE_LABEL).map(([k, l]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></td>
       <td>${u.role === 'admin' ? '<span class="muted">Tous (admin)</span>' : esc(mine.join(', ')) || '<span class="muted">Aucun</span>'}
       ${open === u.email ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:4px 12px;margin-top:8px">${st.clients.map((c) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-site="${esc(c)}"${mine.includes(c) ? ' checked' : ''}>${esc(c)}</label>`).join('')}</div><div style="display:flex;gap:8px;margin-top:8px"><button class="btn pri" data-a="saveAcc" data-v="${esc(u.email)}">Enregistrer les accès</button><button class="btn" data-a="close">Annuler</button></div>` : ''}</td>
       <td class="num">${u.role !== 'admin' && open !== u.email ? `<button class="btn" data-a="edit" data-v="${esc(u.email)}">Modifier les sites</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">Aucun compte.</td></tr>'}
     </tbody></table></div></div>`;
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    if (a === 'addSite') { const t = box.querySelector('#newSite').value.trim(); if (!t) return toast('Saisis le nom du site'); if (st.clients.some((c) => c.toLowerCase() === t.toLowerCase())) return toast('Ce site existe déjà'); return run(() => graph.createItem(LISTS.clients.name, { Title: t }), 'Site ajouté : ' + t); }
    if (a === 'addGm') return run(async () => { await graph.createItem(LISTS.clients.name, { Title: v }); gmaoSites = gmaoSites.filter(([x]) => x !== v); }, 'Site ajouté : ' + v);
    if (a === 'scan') { b.disabled = true; b.textContent = 'Lecture des DI et O.E.P.…'; await loadGmao(); return draw(); }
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
    if (a === 'edit') { open = v; return draw(); }
    if (a === 'close') { open = null; return draw(); }
    if (a === 'saveAcc') {
      const sites = [...box.querySelectorAll('[data-site]:checked')].map((x) => x.dataset.site);
      const it = accessItems.find((i) => String(i.fields.Title || '').trim().toLowerCase() === v);
      open = null;
      return run(() => it ? graph.updateItem(LISTS.access.name, it.id, { ClientsJSON: JSON.stringify(sites) }) : graph.createItem(LISTS.access.name, { Title: v, ClientsJSON: JSON.stringify(sites) }), `Accès enregistrés (${sites.length} site${sites.length > 1 ? 's' : ''})`);
    }
  });
  box.addEventListener('change', (e) => {
    const s = e.target.closest('[data-role]'); if (!s) return;
    const u = st.users.find((x) => x.email === s.dataset.role); if (!u) return;
    if (u.email === st.email && s.value !== 'admin' && !window.confirm('Tu retires ton propre rôle admin : tu perdras l\'accès à cette page. Continuer ?')) { s.value = u.role; return; }
    run(() => graph.updateItem(LISTS.users.name, u.spId, { Role: ROLE_SP[s.value] }), `Rôle de ${u.email} : ${ROLE_LABEL[s.value]}`);
  });

  box.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div></div>';
  try { await reload(); } catch (e) { box.innerHTML = `<div class="card empty"><b>Lecture impossible</b>${esc(e.message)}</div>`; return; }
  draw();
}
