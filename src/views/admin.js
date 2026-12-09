/* Administration (lot 1, lecture seule) : état de la connexion SharePoint, utilisateurs et rôles, accès. */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { LISTS } from '../config.js';
import { ROLE_LABEL } from '../core/roles.js';

export async function admin({ store, st, el, setSp, isCurrent, graph }) {
  el.innerHTML = `<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>`;
  setSp('load');
  const [overview, cols] = await Promise.all([
    graph.listsOverview(),
    graph.columns(LISTS.users.name).catch(() => []),
    ...['entries', 'planning', 'planningSst'].map((k) => store.load(k).catch(() => null)),
  ]);
  setSp('ok');
  if (!isCurrent()) return;
  const byName = Object.fromEntries(overview.map((l) => [l.displayName, l]));

  // Le choix « RS » existe-t-il dans la colonne Role de GS_Users ?
  const roleCol = cols.find((c) => c.name === 'Role' || c.displayName === 'Role');
  let roleMsg = '';
  if (roleCol && roleCol.choice) {
    const ch = roleCol.choice.choices || [];
    if (!ch.some((c) => /^rs$/i.test(c))) roleMsg = `<div class="msg warn">${ic('alert')}<div>La colonne <b>Role</b> de GS_Users est un choix (${ch.map(esc).join(', ')}). Ajoute le choix <b>RS</b> dans SharePoint pour pouvoir donner le rôle Responsable de site.</div></div>`;
  } else if (!roleCol) {
    roleMsg = `<div class="msg warn">${ic('alert')}<div>Colonne <b>Role</b> introuvable dans GS_Users.</div></div>`;
  }

  const rows = Object.entries(LISTS).map(([k, l]) => {
    const o = byName[l.name];
    const s = st.status[k];
    const state = !o ? '<span class="tag urg">Introuvable</span>'
      : s && s.state === 'err' ? `<span class="tag urg" title="${esc(s.error)}">Erreur de lecture</span>`
        : s && s.state === 'ok' ? '<span class="tag okk">Lue</span>'
          : `<span class="tag neu">Utilisée au lot ${l.lot}</span>`;
    return `<tr><td><b>${esc(l.name)}</b><br><small class="muted">${esc(l.label)}</small></td><td>${state}</td><td class="num">${s && s.state === 'ok' ? nf(s.n) : '—'}</td><td class="num">${o ? new Date(o.lastModifiedDateTime).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</td></tr>`;
  }).join('');

  if (st.entryCols && st.entryCols.LienAvis === 'hyperlink') {
    roleMsg += `<div class="msg warn">${ic('alert')}<div>La colonne <b>LienAvis</b> de GS_Entries est de type « Lien hypertexte » : Microsoft Graph ne sait pas l'écrire. Change son type en <b>Une ligne de texte</b> (Paramètres de la colonne) pour que l'app puisse enregistrer le lien.</div></div>`;
  }
  const users = st.users.slice().sort((a, b) => a.email.localeCompare(b.email));
  el.innerHTML = `
  ${roleMsg}
  <div class="note">${ic('lock')}Version lecture seule : rien n'est écrit dans SharePoint pour l'instant.</div>
  <div class="card" style="padding:0;margin-bottom:14px"><h3 style="padding:16px 16px 4px">Listes SharePoint<span class="sp"></span><small class="muted" style="font-weight:400">site GestionDeSite</small></h3>
   <div style="overflow:auto"><table><thead><tr><th>Liste</th><th>État</th><th>Lignes lues</th><th>Dernière modification</th></tr></thead><tbody>${rows}</tbody></table></div></div>
  <div class="card" style="padding:0"><h3 style="padding:16px 16px 4px">Utilisateurs et rôles<span class="sp"></span><small class="muted" style="font-weight:400">${users.length} compte${users.length > 1 ? 's' : ''} · GS_Users</small></h3>
   <div style="overflow:auto"><table><thead><tr><th>Compte</th><th>Rôle</th><th>Sites</th></tr></thead><tbody>
   ${users.map((u) => { const s = u.role === 'admin' ? 'Tous' : (st.access[u.email] || []).join(', ') || '—'; return `<tr><td>${esc(u.email)}</td><td>${esc(ROLE_LABEL[u.role])}</td><td>${esc(s)}</td></tr>`; }).join('') || '<tr><td colspan="3" class="muted">Aucun utilisateur dans GS_Users.</td></tr>'}
   </tbody></table></div></div>`;
}
