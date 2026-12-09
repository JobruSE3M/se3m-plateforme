/* Jeu de données de DÉMONSTRATION (fictif) pour ?demo=1 : aucune donnée réelle. */
const d = new Date();
const iso = (x) => x.toISOString().slice(0, 10);
const ago = (n) => iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n));
const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
const wk = (() => {
  const t = new Date(Date.UTC(mon.getFullYear(), mon.getMonth(), mon.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
})();
const sstKey = `${mon.getFullYear()}_S${wk}`;

export const DEMO_EMAIL = 'demo@se3m.fr';
export const DEMO_LISTS = {
  GS_Users: [{ Title: DEMO_EMAIL, Role: 'admin' }, { Title: 'rs.demo@se3m.fr', Role: 'RS' }, { Title: 'tech.demo@se3m.fr', Role: 'user' }],
  GS_Access: [{ Title: 'rs.demo@se3m.fr', ClientsJSON: '["Site Démo A"]' }],
  GS_Clients: [{ Title: 'Site Démo A' }, { Title: 'Site Démo B' }],
  GS_Entries: [
    { Title: 'demo1', DateDebut: ago(1), Client: 'Site Démo A', EntryType: 'Fait marquant', Localisation: 'Local CTA', Operations: 'Remplacement courroie CTA 2', Actions: 'Commander un jeu de courroies de rechange', Impact: 'Non' },
    { Title: 'demo2', DateDebut: ago(3), Client: 'Site Démo A', EntryType: 'Information', Localisation: 'Hall', Operations: 'Contrôle des BAES', Impact: 'Non' },
    { Title: 'demo3', DateDebut: ago(6), Client: 'Site Démo A', EntryType: 'Astreinte', Localisation: 'Chaufferie', Operations: 'Défaut brûleur', HeureAppel: '22:10', HeureArrivee: '22:55', HeureDepart: '23:40', Intervenant: 'Technicien démo', LotTechnique: 'CVC' },
    { Title: 'demo4', DateDebut: ago(9), Client: 'Site Démo A', EntryType: 'Fait marquant', Localisation: 'TGBT', Operations: 'Déclenchement disjoncteur général', Actions: 'Faire passer le bureau de contrôle', Impact: 'Oui' },
    { Title: 'demo5', DateDebut: ago(2), Client: 'Site Démo B', EntryType: 'Sous-traitant', Societe: 'Société démo', Lot: 'Ascenseurs', Operations: 'Visite d\'entretien', Impact: 'Non' },
  ],
  GS_Planning: [{ Title: 'Site Démo A', DataJSON: JSON.stringify({ employees: ['Agent démo 1', 'Agent démo 2', 'Agent démo 3'], cells: { ['0_' + dayKey]: '2', ['1_' + dayKey]: '5', ['2_' + dayKey]: '20' } }) }],
  GS_PlanningSst: [{ Title: 'Site Démo A', DataJSON: JSON.stringify({ ssts: ['Ascenseurs - Société démo', 'Portes auto - Société démo'], cells: { ['0_' + sstKey]: 'P', ['1_' + sstKey]: 'F' } }) }],
  GS_Meters: [], GS_Readings: [], GS_Devis: [], GS_Gmao_Corr: [], GS_Gmao_Prev: [], GS_StudioConfigs: [], GS_StudioComments: [],
  GS_CR_Rapports: [
    { Title: 'Socotec|DEMO/25/001', Client: 'Site Démo A', NomRapport: 'SCI DEMO A', Organisme: 'Socotec', TypeControle: 'Sécurité Incendie en Exploitation', NumRapport: 'DEMO/25/001', DateVisite: '2025-12-15', AvisGeneral: 'Non satisfaisant', NbObs: 2, ProchaineVisite: '2026-12-01' },
    { Title: 'BV|DEMO-GAZ-1', Client: 'Site Démo A', NomRapport: 'Site Démo A', Organisme: 'BV', TypeControle: 'Gaz combustibles', NumRapport: 'DEMO-GAZ-1', DateVisite: '2026-05-20', AvisGeneral: 'Non satisfaisant', NbObs: 1 },
    { Title: 'Qualiconsult|DEMO-LEV', Client: 'Site Démo B', NomRapport: 'SCI DEMO B', Organisme: 'Qualiconsult', TypeControle: 'Levage — Nacelle', NumRapport: 'DEMO-LEV', DateVisite: '2026-07-01', AvisGeneral: 'Satisfaisant', NbObs: 0 },
  ],
  GS_CR_Observations: [
    { Title: 'Socotec-DEMO/25/001-01', RapportKey: 'Socotec|DEMO/25/001', Client: 'Site Démo A', Organisme: 'Socotec', TypeControle: 'Sécurité Incendie en Exploitation', Localisation: 'Bâtiment A / Niveau 0', Constat: 'Extincteur(s) non accroché(s).', Preconisation: 'Accrocher les extincteurs à 1,20 m du sol.', DatePremierSignalement: '2025-12-15', Recurrente: 'Non', Statut: 'Ouvert' },
    { Title: 'Socotec-DEMO/25/001-02', RapportKey: 'Socotec|DEMO/25/001', Client: 'Site Démo A', Organisme: 'Socotec', TypeControle: 'Sécurité Incendie en Exploitation', Localisation: 'Bâtiment A / R+1', Constat: 'Plan d\'évacuation absent.', Preconisation: 'Afficher le plan.', DatePremierSignalement: '2025-12-15', Recurrente: 'Non', Statut: 'Levé', DateLevee: '2026-02-10' },
    { Title: 'XX/200526/000001/0', RapportKey: 'BV|DEMO-GAZ-1', Client: 'Site Démo A', Organisme: 'BV', TypeControle: 'Gaz combustibles', Localisation: 'CHAUFFERIE', Constat: 'Le carnet de maintenance ne nous a pas été présenté.', DatePremierSignalement: '2024-05-20', Recurrente: 'Oui', Statut: 'En cours', DevisRef: 'D-DEMO-12' },
  ],
  GS_CR_Sites: [{ Title: 'SCI DEMO A', Client: 'Site Démo A' }],
};
export const DEMO_COLUMNS = {
  GS_Users: [{ name: 'Title', displayName: 'Title', text: {} }, { name: 'Role', displayName: 'Role', choice: { choices: ['admin', 'user'] } }],
};
