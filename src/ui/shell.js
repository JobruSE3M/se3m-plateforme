/* Coque commune : rail, barre du haut, barre d'onglets mobile, feuille « Plus », tiroir, toast. */
import { $, $$, esc, ls, toast } from './dom.js';
import { ic } from './icons.js';
import { applyTheme, toggleTheme } from './theme.js';
import { APPS, can, menuFor, ROLE_LABEL } from '../core/roles.js';
import { preloadEditor } from '../core/preload.js';

export function createShell({ store, views, demo, onLogout }) {
  const st = store.st;
  let cur = parseHash();
  let spState = 'ok';

  function parseHash() {
    const m = location.hash.match(/^#\/(\w+)\/(\w+)/);
    return m ? { app: m[1], v: m[2] } : { app: 'home', v: 'dash' };
  }
  const route = () => cur.app + ':' + cur.v;
  const viewMeta = (app, v) => { const a = APPS.find((x) => x.id === app); return { a, v: a && a.views.find((x) => x.id === v) }; };

  function initials(email) {
    const p = String(email).split('@')[0].split(/[._-]/).filter(Boolean);
    return ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase();
  }

  document.body.innerHTML = `
<div class="shell">
 <aside class="rail${ls.get('rail-min', false) ? ' min' : ''}" id="rail">
  <div class="top"><img src="${import.meta.env.BASE_URL}symbole.png" alt="SE3M"><div><b>SE3M</b><small>Plateforme d'exploitation</small></div></div>
  <div class="apps" id="apps"></div>
  <nav class="nav" id="nav" aria-label="Écrans"></nav>
  <div class="foot"><button class="btn rolebtn" id="adminBtn" data-go="site:admin" title="Administration" aria-label="Administration" hidden></button>
   <select class="pill viewas" id="viewAs" title="Voir l'appli comme un autre rôle (pendant le développement)" aria-label="Voir comme" hidden></select>
   <div class="me"><span class="av">${esc(initials(st.email))}</span><div><b>${esc(st.email.split('@')[0])}</b><br><small id="url"></small></div>
   <button class="btn ghost icon" id="logout" title="Se déconnecter" aria-label="Se déconnecter">${ic('logout')}</button></div></div>
 </aside>
 <main class="main">
  ${demo ? `<div class="banner">${ic('info')}Mode démo : données fictives, aucune connexion à SharePoint.</div>` : ''}
  <div class="banner" id="rsBanner" hidden>${ic('eye')}Vue Responsable de site : lecture seule, seuls les commentaires du rapport seront modifiables.</div>
  <div class="bar">
   <button class="btn ghost icon" id="tgl" title="Réduire le menu" aria-label="Réduire le menu">${ic('menu')}</button>
   <div class="crumb"><small id="crA"></small><strong id="crB"></strong></div>
   <span class="sp"></span>
   <input class="search" id="q" type="search" placeholder="Rechercher un événement…" aria-label="Recherche">
   <select class="pill" id="site" aria-label="Site actif"></select>
   <button class="btn icon" id="theme"></button>
   <span class="pill" id="spPill" title="Connexion Microsoft unique pour toute l'app"><span class="d"></span><span class="lbl">SharePoint</span></span>
  </div>
  <div class="view" id="view"></div>
 </main>
</div>
<div class="drawer" id="drawer" role="dialog" aria-modal="false"></div>
<nav class="tabbar" id="tabbar" aria-label="Navigation"></nav>
<div class="sheet" id="sheet"><div id="sheetIn"></div></div>
<div class="toast" id="toast" role="status"></div>`;

  /* ---------- site actif commun ---------- */
  function siteOptions() {
    const s = $('#site');
    if (!st.sites.length) { s.innerHTML = '<option value="">Aucun site</option>'; s.disabled = true; return; }
    s.disabled = false;
    let a = ls.get('site', '');
    if (!st.sites.includes(a)) a = st.sites[0];
    st.site = a;
    s.innerHTML = st.sites.map((x) => `<option${x === a ? ' selected' : ''}>${esc(x)}</option>`).join('');
  }
  // liste des sites rafraîchie quand l'Administration ajoute / supprime un site ou change des accès
  window.addEventListener('se3m-sites', siteOptions);
  $('#site').onchange = (e) => { const v = e.target.value; leave(() => { st.site = v; ls.set('site', st.site); render(); preloadSoon(); }, () => { $('#site').value = st.site; }); };

  /* rapports lus en avance, quelques secondes après l'écran affiché (ou le changement de site) */
  let preloadTimer;
  function preloadSoon() {
    clearTimeout(preloadTimer);
    preloadTimer = setTimeout(() => preloadEditor({
      host: window.SE3M_HOST, site: st.site, allowed: can(store.role, 'rep:edit', store.rights),
      small: matchMedia('(max-width: 760px)').matches, doc: document, base: import.meta.env.BASE_URL,
    }), 3000);
  }

  /* ---------- rôles ---------- */
  function applyRole() {
    const admin = st.realRole === 'admin';
    // bouton Administration fixe en bas du menu, au-dessus du nom (remplace « Vue RS », demande Joe 11/12)
    const ab = $('#adminBtn');
    ab.hidden = !admin || st.previewRs;
    const va = $('#viewAs');
    va.hidden = !admin;
    va.innerHTML = [['admin', 'Vue admin'], ['rs', 'Voir comme : Responsable de site'], ['ra', "Voir comme : Responsable d'affaires"], ['user', 'Voir comme : Technicien']]
      .map(([k, l]) => `<option value="${k}"${(st.previewRs ? st.previewRole : 'admin') === k ? ' selected' : ''}>${l}</option>`).join('');
    ab.className = 'btn rolebtn' + (route() === 'site:admin' ? ' pri' : '');
    ab.innerHTML = `${ic('sliders')}<span class="lbl">Administration</span>`;
    $('#rsBanner').hidden = !st.previewRs;
    $('#rsBanner').innerHTML = `${ic('eye')}Aperçu « ${esc(ROLE_LABEL[store.role] || '')} » : l'appli telle que ce rôle la voit (droits par défaut du rôle).`;
    $('#url').textContent = ROLE_LABEL[store.role] + (st.previewRs ? ' (aperçu)' : '');
  }

  $('#viewAs').onchange = (e) => {
    const v = e.target.value;
    leave(() => {
      st.previewRs = v !== 'admin'; st.previewRole = st.previewRs ? v : 'rs';
      if (!can(store.role, route(), store.rights)) go('home', 'dash'); else render();
      toast(st.previewRs ? 'Aperçu : ' + ROLE_LABEL[store.role] : 'Retour à la vue admin');
    }, applyRole);
  };

  /* ---------- menus ---------- */
  function renderMenus() {
    const menu = menuFor(store.role, store.rights);
    $('#apps').innerHTML = menu.map((a) => `<button data-app="${a.id}" class="${a.id === cur.app ? 'on' : ''}" title="${esc(a.label)}"><span class="ic">${ic(a.icon)}</span><span class="lbl">${esc(a.label)}</span></button>`).join('');
    const act = menu.find((a) => a.id === cur.app);
    $('#nav').innerHTML = act && act.id !== 'home' ? `<h6>${esc(act.label)}</h6>` + act.views.filter((v) => `${act.id}:${v.id}` !== 'site:admin').map((v) => `<button data-go="${act.id}:${v.id}" class="${v.id === cur.v ? 'on' : ''}" title="${esc(v.label)}"><span class="e">${ic(v.icon)}</span><span class="lbl">${esc(v.label)}</span></button>`).join('') : '';
    // barre d'onglets mobile
    const tabs = [['home:dash', 'home', 'Accueil'], ['site:plan', 'cal', 'Planning'], ['site:new', 'plus', 'Nouveau', 'fab'], ['site:ronde', 'zap', 'Ronde']]
      .filter(([r]) => can(store.role, r, store.rights));
    $('#tabbar').innerHTML = tabs.map(([r, i, l, c]) => `<button data-go="${r}" class="${c || ''}${r === route() ? ' on' : ''}"><span>${ic(i)}</span>${l}</button>`).join('')
      + `<button id="more"><span>${ic('menu')}</span>Plus</button>`;
    $('#more').onclick = openSheet;
  }

  function openSheet() {
    $('#sheetIn').innerHTML = menuFor(store.role, store.rights).map((a) => `<h6>${esc(a.label)}</h6>` + a.views.map((v) => `<button data-go="${a.id}:${v.id}">${ic(v.icon)}${esc(v.label)}</button>`).join('')).join('');
    $('#sheet').classList.add('on');
  }
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet' || e.target.closest('[data-go]')) $('#sheet').classList.remove('on'); };

  /* ---------- navigation ---------- */
  /* éditeur de rapport ouvert avec des modifications : il enregistre, ou demande, avant de laisser la place */
  function leave(yes, no) {
    const f = document.getElementById('studio');
    let r = true;
    try { if (f && f.contentWindow.canLeave) r = f.contentWindow.canLeave(); } catch (e) { /* éditeur pas encore chargé */ }
    if (r === true) return yes();
    Promise.resolve(r).then((ok) => (ok ? yes() : no()), yes);
  }
  function go(app, v) {
    leave(() => goNow(app, v), () => history.replaceState(null, '', `#/${cur.app}/${cur.v}`));
  }
  function goNow(app, v) {
    if (!can(store.role, app + ':' + v, store.rights)) { app = 'home'; v = 'dash'; }
    cur = { app, v };
    const h = `#/${app}/${v}`;
    if (location.hash !== h) history.replaceState(null, '', h);
    render();
  }
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { const [a, v] = g.dataset.go.split(':'); go(a, v); return; }
    const a = e.target.closest('[data-app]');
    if (a) { const m = menuFor(store.role, store.rights).find((x) => x.id === a.dataset.app); if (m) go(m.id, m.views[0].id); }
  });
  addEventListener('hashchange', () => { const h = parseHash(); if (h.app !== cur.app || h.v !== cur.v) go(h.app, h.v); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

  $('#tgl').onclick = () => { const r = $('#rail'); r.classList.toggle('min'); ls.set('rail-min', r.classList.contains('min')); };
  $('#theme').onclick = toggleTheme;
  $('#logout').onclick = onLogout;
  $('#q').onkeydown = (e) => {
    if (e.key !== 'Enter') return;
    if (can(store.role, 'data:hist', store.rights)) { st.search = e.target.value; go('data', 'hist'); } else toast("La recherche passe par l'Historique des données");
  };

  /* ---------- pastille SharePoint ---------- */
  function setSp(state, title) {
    spState = state;
    const p = $('#spPill');
    p.querySelector('.d').className = 'd' + (state === 'ok' ? '' : ' ' + state);
    p.title = title || (state === 'ok' ? 'Connecté à SharePoint' : state === 'load' ? 'Lecture en cours…' : 'Erreur SharePoint');
  }

  /* ---------- tiroir ---------- */
  function openDrawer(html) {
    const d = $('#drawer');
    d.innerHTML = `<div class="filters"><span class="sp"></span><button class="btn ghost icon" data-close title="Fermer" aria-label="Fermer">${ic('x')}</button></div>` + html;
    d.classList.add('open');
    d.querySelector('[data-close]').onclick = closeDrawer;
  }
  /* Une page quittée (enregistrement qui finit après coup) ne rouvre pas le panneau et ne remplace pas la fiche de la nouvelle
     page ; panneau fermé : son contenu est posé sans l'ouvrir, la page y branche ses boutons juste après */
  function drawerFrom(n, html) {
    if (n === seq) return openDrawer(html);
    const d = $('#drawer');
    if (!d.classList.contains('open')) d.innerHTML = html;
  }
  function closeDrawer() { $('#drawer').classList.remove('open'); }

  /* ---------- rendu ---------- */
  let seq = 0;
  function render() {
    if (!can(store.role, route(), store.rights)) { cur = { app: 'home', v: 'dash' }; }
    closeDrawer(); // page ou site changé : la fiche ouverte ne correspond plus à l'écran
    applyRole();
    renderMenus();
    const { a, v } = viewMeta(cur.app, cur.v);
    $('#crA').textContent = a ? a.label : '';
    $('#crB').textContent = v ? ((store.role === 'rs' || store.role === 'ra') && v.labelRs ? v.labelRs : v.label) : '';
    document.title = (v ? v.label + ' · ' : '') + 'SE3M';
    const el = $('#view');
    el.className = 'view';
    const fn = views[route()] || views.placeholder;
    const my = ++seq;
    const ctx = { store, st, el, route: route(), meta: v, go, toast, openDrawer: (html) => drawerFrom(my, html), setSp, isCurrent: () => my === seq };
    Promise.resolve(fn(ctx)).catch((e) => {
      if (my !== seq) return;
      el.innerHTML = `<div class="msg err">${ic('alert')}<div><b>Lecture impossible.</b> ${esc(e.message)}<br>Vérifie ta connexion puis recharge la page. Si le problème reste, envoie ce message à Joe.</div></div>`;
      setSp('err', e.message);
    });
  }

  /* Données toujours à jour sans F5 : relecture en fond au retour sur l'onglet (après 1 min d'absence) et toutes les 5 min.
     L'écran n'est redessiné que s'il est en lecture seule et que personne n'est en train de saisir. */
  const LIVE = new Set(['home:dash', 'site:conso', 'data:hist', 'data:coh', 'rep:list']);
  let lastRefresh = Date.now();
  async function autoRefresh() {
    if (document.hidden || !store.refresh) return;
    lastRefresh = Date.now();
    const changed = await store.refresh();
    if (!changed) return;
    siteOptions();
    const busy = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (LIVE.has(route()) && !busy && !$('#drawer').classList.contains('open')) render();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastRefresh > 60000) autoRefresh(); });
  setInterval(autoRefresh, 5 * 60000);

  siteOptions();
  applyTheme();
  go(cur.app, cur.v);
  preloadSoon();
  return { render, go, setSp, get spState() { return spState; } };
}
