/* Rôles et droits d'accès aux écrans. Le vrai verrou reste les droits SharePoint. */
import { normRole } from './lists.js';

/* Écrans : clé = app:vue */
export const APPS = [
  { id: 'home', label: 'Accueil', icon: 'home', views: [{ id: 'dash', label: 'Tableau de bord', icon: 'home' }] },
  {
    id: 'site', label: 'Gestion de site', icon: 'building', views: [
      { id: 'new', label: 'Nouvel événement', icon: 'plus' },
      { id: 'plan', label: 'Planning', icon: 'cal' },
      { id: 'sst', label: 'Planning SST', icon: 'calw' },
      { id: 'ronde', label: 'Ronde compteurs', icon: 'zap' },
      { id: 'conso', label: 'Consommations', icon: 'trend' },
      { id: 'syno', label: 'Synoptique', icon: 'tree' },
      { id: 'stock', label: 'Stock', icon: 'wrench' },
      { id: 'tasks', label: 'Suivi', icon: 'check' },
      { id: 'admin', label: 'Administration', icon: 'sliders' },
    ],
  },
  {
    id: 'rep', label: 'Reporting', icon: 'chart', views: [
      { id: 'list', label: 'Rapports', icon: 'folder', lot: 5 },
      { id: 'edit', label: 'Éditeur', labelRs: 'Consulter le rapport', icon: 'pen', lot: 5 },
    ],
  },
  {
    id: 'cr', label: 'Contrôles réglementaires', icon: 'shield', views: [
      { id: 'suivi', label: 'Suivi des contrôles', icon: 'list' },
      { id: 'import', label: 'Importer des rapports', icon: 'up' },
    ],
  },
  {
    id: 'data', label: 'Données', icon: 'database', views: [
      { id: 'hist', label: 'Historique des données', icon: 'list' },
      { id: 'coh', label: 'Cohérence SST', icon: 'check' },
      { id: 'gmao', label: 'Envoi GMAO', icon: 'up' },
      { id: 'meters', label: 'Compteurs', icon: 'zap' },
      { id: 'import', label: 'Import historique', icon: 'down' },
      { id: 'mimport', label: 'Import compteurs', icon: 'zap' },
    ],
  },
];

const RIGHTS = {
  admin: null, // tout
  user: ['home:dash', 'site:new', 'site:plan', 'site:sst', 'site:ronde', 'site:conso', 'site:syno', 'site:stock', 'data:hist', 'data:coh'],
  rs: ['home:dash', 'site:plan', 'site:sst', 'site:conso', 'site:syno', 'site:stock', 'site:tasks', 'rep:list', 'rep:edit', 'data:hist', 'data:coh', 'cr:suivi'],
};
/* RA (responsable d'affaires) : mêmes droits que RS, sur plusieurs sites (GS_Access). Fonctions propres : plus tard. */
RIGHTS.ra = RIGHTS.rs;
export const isRs = (role) => role === 'rs' || role === 'ra';

export const ROLE_LABEL = { admin: 'Admin', user: 'Technicien', rs: 'Responsable de site', ra: "Responsable d'affaires" };

/* Tous les écrans (clé app:vue) avec leur libellé, dans l'ordre des menus */
export const ROUTES = APPS.flatMap((a) => a.views.map((v) => ({ route: a.id + ':' + v.id, app: a.label, label: v.label })));
/* Écrans jamais ouverts hors admin (même avec des droits par compte) */
export const ADMIN_ONLY = ['site:admin'];
/* Écrans dont l'écriture reste réservée à l'admin (imports, envoi GMAO, parc compteurs, synoptique) : Lecture au mieux */
export const WRITE_ADMIN = ['site:syno', 'data:gmao', 'data:meters', 'data:import', 'data:mimport'];

/* Droits par défaut d'un rôle : { route: 'w' | 'r' } (absent = pas d'accès) */
export function defaultRights(role) {
  if (role === 'admin') return Object.fromEntries(ROUTES.map((x) => [x.route, 'w']));
  const list = RIGHTS[role] === undefined ? RIGHTS.user : RIGHTS[role];
  return Object.fromEntries(list.map((r) => [r, defaultReadOnly(role, r) ? 'r' : 'w']));
}
function defaultReadOnly(role, route) {
  if (isRs(role)) return !['site:plan', 'site:sst', 'site:stock', 'site:tasks', 'cr:suivi'].includes(route); // le RS gère son stock (Joe 11/12) ; RA/RS mettent à jour l'état des réserves (Joe 15/12)
  return route.startsWith('data:');
}

/* Droits par compte (GS_Access.ModulesJSON) : { route: 'w' | 'r' }, null = droits du rôle.
   L'admin garde toujours tout ; l'Accueil reste toujours visible ; Administration reste admin. */
export function parseModules(v) {
  let o = v;
  if (typeof v === 'string') { if (!v.trim()) return null; try { o = JSON.parse(v); } catch (e) { return null; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const known = new Set(ROUTES.map((x) => x.route));
  const out = {};
  Object.entries(o).forEach(([k, x]) => { if (known.has(k) && !ADMIN_ONLY.includes(k) && (x === 'w' || x === 'r')) out[k] = x === 'w' && WRITE_ADMIN.includes(k) ? 'r' : x; });
  return out;
}
export function rightsFor(role, custom) {
  if (role === 'admin') return defaultRights('admin');
  const r = custom ? { ...custom } : defaultRights(role);
  if (!r['home:dash']) r['home:dash'] = 'r';
  ADMIN_ONLY.forEach((k) => delete r[k]);
  return r;
}

export function can(role, route, custom) {
  return !!rightsFor(role, custom)[route];
}

/* Écrans en lecture seule pour un rôle (pas de saisie, pas d'enregistrement) */
export function readOnly(role, route, custom) {
  if (role === 'admin') return false;
  return rightsFor(role, custom)[route] !== 'w';
}

/* Écriture SharePoint autorisée selon les droits : événements (Nouvel événement ou Historique en écriture),
   plannings (Planning ou Planning SST en écriture). */
export function canWriteKind(role, kind, custom) {
  if (role === 'admin') return true;
  const r = rightsFor(role, custom);
  if (kind === 'stock') return r['site:stock'] === 'w';
  if (kind === 'task') return r['site:tasks'] === 'w';
  if (kind === 'reading') return r['site:ronde'] === 'w'; // confirmer une conso signalée
  if (kind === 'cr') return r['cr:suivi'] === 'w'; // état et devis des réserves (Suivi des contrôles)
  return kind === 'planning' ? r['site:plan'] === 'w' || r['site:sst'] === 'w' : r['site:new'] === 'w' || r['data:hist'] === 'w';
}

export function menuFor(role, custom) {
  return APPS.map((a) => ({
    ...a,
    views: a.views.filter((v) => can(role, a.id + ':' + v.id, custom))
      .map((v) => ({ ...v, label: isRs(role) && v.labelRs ? v.labelRs : v.label })),
  })).filter((a) => a.views.length);
}

/* Rôle d'un compte d'après GS_Users (absent = user) */
export function roleOf(email, users) {
  const me = String(email || '').trim().toLowerCase();
  const u = users.find((x) => x.email === me);
  return u ? normRole(u.role) : 'user';
}

/* Sites visibles : admin = tous les sites de GS_Clients ; sinon GS_Access ∩ GS_Clients
   (un client absent de GS_Clients reste invisible, comme dans GSite). */
export function sitesFor(email, role, clients, access) {
  if (role === 'admin') return clients.slice();
  const allowed = access[String(email || '').trim().toLowerCase()] || [];
  return clients.filter((c) => allowed.includes(c));
}

/* Tâches : le RA (et l'admin) crée, assigne, valide ; le RS ne fait que suivre les siennes */
export const canAssignTasks = (role) => role === 'admin' || role === 'ra';
