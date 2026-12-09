/* Configuration Microsoft / SharePoint.
   clientId et tenantId identifient l'app Azure « Gsite-SE3M » (SPA) : ce ne sont pas des secrets,
   ils sont déjà publics dans GSite. Aucun secret, jeton ou mot de passe ici. */
export const MS = {
  clientId: 'a34965e3-9597-4cd7-9373-214086e8ec4c',
  tenantId: '2a9dfcb1-f2fd-4d8d-9046-00b1c3267d95',
  scopes: ['Sites.ReadWrite.All', 'User.Read'],
};

export const SP = {
  graphBase: 'https://graph.microsoft.com/v1.0',
  siteHost: 'se3m.sharepoint.com',
  sitePath: '/sites/GestionDeSite',
};

/* Listes SharePoint (source unique de vérité). `lot` = lot où l'app commence à s'en servir. */
export const LISTS = {
  users: { name: 'GS_Users', lot: 1, label: 'Utilisateurs et rôles' },
  access: { name: 'GS_Access', lot: 1, label: 'Accès par site' },
  clients: { name: 'GS_Clients', lot: 1, label: 'Sites clients' },
  entries: { name: 'GS_Entries', lot: 1, label: 'Événements' },
  planning: { name: 'GS_Planning', lot: 1, label: 'Planning équipe' },
  planningSst: { name: 'GS_PlanningSst', lot: 1, label: 'Planning sous-traitants' },
  meters: { name: 'GS_Meters', lot: 4, label: 'Parc compteurs' },
  readings: { name: 'GS_Readings', lot: 4, label: 'Relevés compteurs' },
  devis: { name: 'GS_Devis', lot: 3, label: 'Devis (Sellsy)' },
  gmaoCorr: { name: 'GS_Gmao_Corr', lot: 3, label: 'DI correctif (NouvelAtrium)' },
  gmaoPrev: { name: 'GS_Gmao_Prev', lot: 3, label: 'Préventif O.E.P. (NouvelAtrium)' },
  studioConfigs: { name: 'GS_StudioConfigs', lot: 5, label: 'Configs de rapports' },
  studioComments: { name: 'GS_StudioComments', lot: 5, label: 'Commentaires RS' },
  crRapports: { name: 'GS_CR_Rapports', lot: 'CR', label: 'Contrôles réglementaires : rapports' },
  crObs: { name: 'GS_CR_Observations', lot: 'CR', label: 'Contrôles réglementaires : observations' },
  crSites: { name: 'GS_CR_Sites', lot: 'CR', label: 'Contrôles réglementaires : noms de site' },
};

/* Écritures SharePoint : ouvertes lot par lot, après le go de Joe.
   enabled = false -> aucune écriture ; sites = liste blanche des sites autorisés (vide = tous). */
export const WRITES = { enabled: true, sites: ['Votre site'] };
