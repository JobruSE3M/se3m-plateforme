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
  generalConsumptions: { name: 'GS_GeneralConsumptions', lot: 4, label: 'Consos des généraux' },
  devis: { name: 'GS_Devis', lot: 3, label: 'Devis (Sellsy)' },
  gmaoCorr: { name: 'GS_Gmao_Corr', lot: 3, label: 'DI correctif (NouvelAtrium)' },
  gmaoPrev: { name: 'GS_Gmao_Prev', lot: 3, label: 'Préventif O.E.P. (NouvelAtrium)' },
  studioConfigs: { name: 'GS_StudioConfigs', lot: 5, label: 'Configs de rapports' },
  studioComments: { name: 'GS_StudioComments', lot: 5, label: 'Commentaires RS' },
  stock: { name: 'GS_Stock', lot: 6, label: 'Stock par site' },
  tasks: { name: 'GS_Taches', lot: 6, label: 'Suivi RA → RS' },
  crRapports: { name: 'GS_CR_Rapports', lot: 'CR', label: 'Contrôles réglementaires : rapports' },
  crObs: { name: 'GS_CR_Observations', lot: 'CR', label: 'Contrôles réglementaires : observations' },
  crSites: { name: 'GS_CR_Sites', lot: 'CR', label: 'Contrôles réglementaires : noms de site' },
};

/* Colonnes de GS_Taches (créée à la main par Joe) : Title = intitulé de la tâche */
export const TASK_COLUMNS = [
  { name: 'Client', text: {} },
  { name: 'AssigneA', text: {} },
  { name: 'CreePar', text: {} },
  { name: 'Echeance', text: {} },
  { name: 'Priorite', text: {} },
  { name: 'StatutRS', text: {} },
  { name: 'StatutRA', text: {} },
  { name: 'Detail', text: { allowMultipleLines: true } },
  { name: 'Suivi', text: { allowMultipleLines: true } },
  { name: 'MajLe', text: {} },
];

/* Colonnes de GS_Stock (créée depuis Administration par un admin) */
export const STOCK_COLUMNS = [
  { name: 'Client', text: {} },
  { name: 'Reference', text: {} },
  { name: 'Categorie', text: {} },
  { name: 'Emplacement', text: {} },
  { name: 'Quantite', number: {} },
  { name: 'SeuilMini', number: {} },
  { name: 'Unite', text: {} },
  { name: 'Fournisseur', text: {} },
  { name: 'Commentaire', text: { allowMultipleLines: true } },
  { name: 'MajPar', text: {} },
  { name: 'MajLe', dateTime: {} },
];

/* Écritures SharePoint : ouvertes lot par lot, après le go de Joe.
   enabled = false -> aucune écriture ; sites = liste blanche des sites autorisés (vide = tous).
   gmao = Envoi GMAO (exports NouvelAtrium / Sellsy, tous sites) : fermé tant que Joe n'a pas donné son go. */
export const WRITES = { enabled: true, sites: [], gmao: true }; // tous les sites (Joe 11/12) : sites par compte = GS_Access, droits par écran = roles.js (RS/RA écrivent plannings, stock, suivi et état des réserves)
