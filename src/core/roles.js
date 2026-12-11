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
  user: ['home:dash', 'site:new', 'site:plan', 'site:sst', 'site:ronde', 'site:conso', 'site:syno', 'data:hist', 'data:coh'],
  rs: ['home:dash', 'site:plan', 'site:sst', 'site:conso', 'site:syno', 'rep:list', 'rep:edit', 'data:hist', 'data:coh'],
};
/* RA (responsable d'affaires) : mêmes droits que RS, sur plusieurs sites (GS_Access). Fonctions propres : plus tard. */
RIGHTS.ra = RIGHTS.rs;
export const isRs = (role) => role === 'rs' || role === 'ra';

export const ROLE_LABEL = { admin: 'Admin', user: 'Technicien', rs: 'Responsable de site', ra: "Responsable d'affaires" };

export function can(role, route) {
  const r = RIGHTS[role] === undefined ? RIGHTS.user : RIGHTS[role];
  return r === null || r.includes(route);
}

/* Écrans en lecture seule pour un rôle (pas de saisie, pas d'enregistrement) */
export function readOnly(role, route) {
  if (role === 'admin') return false;
  if (isRs(role)) return !['site:plan', 'site:sst'].includes(route);
  return route.startsWith('data:');
}

export function menuFor(role) {
  return APPS.map((a) => ({
    ...a,
    views: a.views.filter((v) => can(role, a.id + ':' + v.id))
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
