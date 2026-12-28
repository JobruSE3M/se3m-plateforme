/* Reporting › Éditeur (lot 5) : copie exacte de la maquette Atelier (public/editor, construit par scripts/build-editor.py) dans la coque.
   Connexion partagée : le studio prend le compte et le jeton de la plateforme (window.SE3M_HOST). */
import { esc } from '../ui/dom.js';
import { getTheme } from '../ui/theme.js';
import { resetReports } from './reports.js';
import { synoHost } from '../core/syno-block.js';
import { djuHost } from '../core/dju.js';

export function editor(ctx) {
  const { st, el, store } = ctx;
  const o = st.repOpen || {};
  const q = new URLSearchParams();
  if (o.cfg) q.set('cfg', o.cfg);
  if (o.new) { q.set('new', o.new); if (o.from) q.set('from', o.from); if (o.loc) q.set('loc', o.loc); if (o.tpl) q.set('tpl', o.tpl); }
  st.repOpen = null;
  resetReports();
  el.className = 'view flush';
  if (window.SE3M_HOST) { window.SE3M_HOST.site = st.site; const r = (store && store.role) || 'user'; window.SE3M_HOST.role = r === 'ra' ? 'rs' : r; window.SE3M_HOST.synoptic = synoHost(store, st); window.SE3M_HOST.dju = djuHost(store, st); }
  if (!window.SE3M_HOST) { el.className = 'view'; el.innerHTML = '<div class="card empty"><b>Éditeur indisponible en démo</b>Il lit les rapports enregistrés dans SharePoint (GS_StudioConfigs) : ouvre la plateforme sans ?demo=1.</div>'; return; }
  el.innerHTML = `<iframe id="studio" title="Éditeur de rapport${o.cfg ? ' : ' + esc(o.cfg) : ''}" src="${import.meta.env.BASE_URL}editor/index.html${q.toString() ? '?' + q : ''}" style="width:100%;height:100%;border:0;display:block"></iframe>`;
  const f = el.querySelector('#studio');
  f.onload = () => { try { f.contentWindow.postMessage({ se3mTheme: getTheme() }, location.origin); } catch (e) { /* rien */ } };
}
