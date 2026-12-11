/* Administration : état des listes SharePoint + gestion des sites, comptes et accès (admin-edit.js). */
import { esc, nf } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { LISTS, STOCK_COLUMNS, TASK_COLUMNS } from '../config.js';
import { adminEdit } from './admin-edit.js';

export async function admin({ store, st, el, setSp, isCurrent, graph }) {
  if (store.role !== 'admin') { el.innerHTML = '<div class="card empty"><b>Réservé aux administrateurs</b></div>'; return; }
  el.innerHTML = `<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>`;
  setSp('load');
  const [overview, cols] = await Promise.all([
    graph.listsOverview(),
    graph.columns(LISTS.users.name).catch(() => []),
    // toutes les listes sont lues ici, pour afficher leur état et leur nombre de lignes (demande Joe 11/12)
    ...Object.keys(LISTS).map((k) => (['studioConfigs', 'studioComments'].includes(k)
      ? graph.items(LISTS[k].name).then((it) => { st.status[k] = { state: 'ok', n: it.length }; }, (e) => { st.status[k] = { state: 'err', error: e.message }; })
      : store.load(k).catch(() => null))),
  ]);
  setSp('ok');
  if (!isCurrent()) return;
  const byName = Object.fromEntries(overview.map((l) => [l.displayName, l]));

  // Le choix « RS » existe-t-il dans la colonne Role de GS_Users ?
  const roleCol = cols.find((c) => c.name === 'Role' || c.displayName === 'Role');
  let roleMsg = '';
  if (roleCol && roleCol.choice) {
    const ch = roleCol.choice.choices || [];
    const miss = ['RS', 'RA'].filter((x) => !ch.some((c) => c.toUpperCase() === x));
    if (miss.length) roleMsg = `<div class="msg warn">${ic('alert')}<div>La colonne <b>Role</b> de GS_Users est un choix (${ch.map(esc).join(', ')}). Ajoute le choix <b>${miss.join('</b> et <b>')}</b> dans SharePoint pour pouvoir donner ${miss.length > 1 ? 'ces rôles' : 'ce rôle'}.</div></div>`;
  } else if (!roleCol) {
    roleMsg = `<div class="msg warn">${ic('alert')}<div>Colonne <b>Role</b> introuvable dans GS_Users.</div></div>`;
  }

  const rows = Object.entries(LISTS).map(([k, l]) => {
    const o = byName[l.name];
    const s = st.status[k];
    const state = !o ? '<span class="tag urg">Introuvable</span>'
      : s && s.state === 'err' ? `<span class="tag urg" title="${esc(s.error)}">Erreur de lecture</span>`
        : s && s.state === 'ok' ? '<span class="tag okk">Lue</span>'
          : `<span class="tag neu" title="Lue seulement quand tu ouvres un écran qui s'en sert">Pas encore lue</span>`;
    return `<tr><td><b>${esc(l.name)}</b><br><small class="muted">${esc(l.label)}</small></td><td>${state}</td><td class="num">${s && s.state === 'ok' ? nf(s.n) : '—'}</td><td class="num">${o ? new Date(o.lastModifiedDateTime).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</td></tr>`;
  }).join('');

  if (st.entryCols && st.entryCols.LienAvis === 'hyperlink') {
    roleMsg += `<div class="msg warn">${ic('alert')}<div>La colonne <b>LienAvis</b> de GS_Entries est de type « Lien hypertexte » : Microsoft Graph ne sait pas l'écrire. Change son type en <b>Une ligne de texte</b> (Paramètres de la colonne) pour que l'app puisse enregistrer le lien.</div></div>`;
  }
  el.innerHTML = `
  ${roleMsg}
  <div id="adm"></div>
  <div class="card" style="padding:0;margin-bottom:14px"><h3 style="padding:16px 16px 4px">Listes SharePoint<span class="sp"></span><small class="muted" style="font-weight:400">site GestionDeSite</small></h3>
   <div style="overflow:auto"><table><thead><tr><th>Liste</th><th>État</th><th>Lignes lues</th><th>Dernière modification</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  // Listes absentes : l'app n'a pas le droit de créer une liste (Sites.Manage.All) -> marche à suivre
  const TYPE = (c) => (c.number ? 'Nombre' : c.dateTime ? 'Date et heure (avec l\'heure)' : c.text && c.text.allowMultipleLines ? 'Plusieurs lignes de texte' : 'Une ligne de texte');
  [[LISTS.stock.name, STOCK_COLUMNS, 'Stock', 'article'], [LISTS.tasks.name, TASK_COLUMNS, 'Tâches', 'intitulé de la tâche']].forEach(([name, cols, rub, title]) => {
    if (byName[name]) return;
    const mk = document.createElement('div');
    mk.className = 'msg warn';
    mk.innerHTML = `${ic('alert')}<div style="flex:1">La liste <b>${esc(name)}</b> n'existe pas encore : la rubrique ${rub} reste vide. Crée dans SharePoint (site GestionDeSite) une liste vide nommée <b>${esc(name)}</b>, garde la colonne Titre (= ${title}) et ajoute ces colonnes, noms exacts sans accent :
      <table style="margin-top:6px;background:transparent"><tbody>${cols.map((c) => `<tr><td style="padding:2px 12px 2px 0"><b>${esc(c.name)}</b></td><td style="padding:2px 0">${TYPE(c)}</td></tr>`).join('')}</tbody></table></div>`;
    el.prepend(mk);
  });
  adminEdit({ store, st, graph, box: el.querySelector('#adm'), isCurrent });
}
