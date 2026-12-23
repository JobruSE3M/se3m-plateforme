/* Jeu de données de DÉMONSTRATION (fictif) pour ?demo=1 : aucune donnée réelle. */
const d = new Date();
const iso = (x) => x.toISOString().slice(0, 10);
/* Compteurs fictifs : 14 mois de relevés jusqu'au mois dernier (le mois en cours reste à relever) */
const DM = (id, name, energyType, unit, o = {}) => ({ Title: id, ClientId: 'Site Démo A', Name: name, EnergyType: energyType, Unit: unit, IsGeneral: false, IsDecreasing: false, ...o });
const DEMO_METERS = [
  DM('demo_elec_gen', 'TGBT général', 'ELECTRICITE', 'kWh', { IsGeneral: true, IsCalculated: false, LinkedMeters: JSON.stringify(['demo_elec_cta', 'demo_elec_ecl']) }),
  DM('demo_elec_cta', 'Départ CTA', 'ELECTRICITE', 'kWh'),
  DM('demo_elec_ecl', 'Éclairage parking', 'ELECTRICITE', 'kWh'),
  DM('demo_eau_gen', 'Eau froide général', 'EAU FROIDE', 'm³', { IsGeneral: true, IsCalculated: false }),
  DM('demo_gaz', 'Gaz chaufferie', 'GAZ', 'm³'),
  DM('demo_cf_ch', 'Chauffage sous-station', 'CHALEUR/FROID', 'MWh'),
  DM('demo_cf_fr', 'Eau glacée groupe froid', 'CHALEUR/FROID', 'MWh'),
  DM('demo_cf_x', 'Échangeur R+1', 'CHALEUR/FROID', 'MWh'),
  DM('demo_eau_rie', 'Eau RIE cuisine', 'EAU FROIDE', 'm³'),
  DM('demo_eau_san', 'Eau sanitaires bureaux', 'EAU FROIDE', 'm³'),
  DM('demo_eau_arr', 'Eau arrosage', 'EAU FROIDE', 'm³'),
];
const DEMO_READINGS = [];
{
  const base = { demo_elec_gen: [120000, 9000], demo_elec_cta: [40000, 3500], demo_elec_ecl: [8000, 1200], demo_eau_gen: [3000, 140], demo_gaz: [52000, 2600] };
  Object.entries(base).forEach(([id, [start, step]]) => {
    let v = start;
    for (let k = 14; k >= 1; k--) {
      const p = new Date(d.getFullYear(), d.getMonth() - k, 1);
      const winter = [0, 1, 2, 10, 11].includes(p.getMonth());
      v += Math.round(step * (id === 'demo_gaz' ? (winter ? 1.8 : 0.3) : 1) * (0.9 + ((k * 7) % 5) / 20));
      DEMO_READINGS.push({ Title: `reading_${id}_${iso(p).slice(0, 7).replace('-', '')}01`, MeterId: id, Period: iso(new Date(Date.UTC(p.getFullYear(), p.getMonth(), 1))), IndexValue: v });
    }
  });
}
// Démo synoptique : RIE + sanitaires ≈ 98 % du général eau (non rattachés : « Proposer l'arbre » les retrouve), arrosage indépendant
{
  const gen = DEMO_READINGS.filter((r) => r.MeterId === 'demo_eau_gen');
  const mk = (id, start, f) => { let v = start; gen.forEach((r, i) => { if (i) v += Math.round((r.IndexValue - gen[i - 1].IndexValue) * f(i)); DEMO_READINGS.push({ ...r, Title: r.Title.replace('demo_eau_gen', id), MeterId: id, IndexValue: v }); }); };
  mk('demo_eau_rie', 900, (i) => 0.55 + ((i * 3) % 4) / 100);
  mk('demo_eau_san', 400, (i) => 0.43 - ((i * 3) % 4) / 100 - 0.01);
  let a = 50; gen.forEach((r, i) => { a += [3, 12, 25, 31, 8, 2, 0, 1, 18, 22, 6, 4, 9, 14][i % 14]; DEMO_READINGS.push({ ...r, Title: r.Title.replace('demo_eau_gen', 'demo_eau_arr'), MeterId: 'demo_eau_arr', IndexValue: a }); });
}
// Démo chaud / froid : chauffage l'hiver, eau glacée l'été, un compteur au nom qui ne dit rien
{
  const gen = DEMO_READINGS.filter((r) => r.MeterId === 'demo_eau_gen');
  const mk = (id, f) => { let v = 100; gen.forEach((r) => { v += f(Number(r.Period.slice(5, 7))); DEMO_READINGS.push({ ...r, Title: r.Title.replace('demo_eau_gen', id), MeterId: id, IndexValue: v }); }); };
  mk('demo_cf_ch', (m) => ([11, 12, 1, 2, 3].includes(m) ? 22 + m : 9));
  mk('demo_cf_fr', (m) => ([6, 7, 8, 9].includes(m) ? 14 + m : 6));
  mk('demo_cf_x', () => 6);
}
// Démo « conso à confirmer » : un gros mois de gaz (saut d'index, 7e relevé et suivants)
DEMO_READINGS.filter((r) => r.MeterId === 'demo_gaz').slice(6).forEach((r) => { r.IndexValue += 30000; });
const ago = (n) => iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n));
const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
const wk = (() => {
  const t = new Date(Date.UTC(mon.getFullYear(), mon.getMonth(), mon.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
})();
const sstKey = `${mon.getFullYear()}_S${wk}`;
const lateKey = `${mon.getFullYear()}_S${wk - 2}`;
const k3 = `${mon.getFullYear()}_S${wk - 3}`, k5 = `${mon.getFullYear()}_S${wk - 5}`;

export const DEMO_EMAIL = 'demo@se3m.fr';
export const DEMO_LISTS = {
  GS_Users: [{ Title: DEMO_EMAIL, Role: 'admin' }, { Title: 'rs.demo@se3m.fr', Role: 'RS' }, { Title: 'tech.demo@se3m.fr', Role: 'user' }, { Title: 'ra.demo@se3m.fr', Role: 'RA' }, { Title: 'rsb.demo@se3m.fr', Role: 'RS' }],
  GS_Taches: [
    { Title: 'Relancer le SST ascenseurs pour le PV de visite', Client: 'Site Démo A', AssigneA: 'rs.demo@se3m.fr', CreePar: 'ra.demo@se3m.fr', Echeance: ago(2), Priorite: 'Haute', StatutRS: 'En cours', StatutRA: 'À voir', Detail: 'Le PV de novembre manque pour le RM.', Suivi: '01/12/2026 09:10 · ra.demo : tâche créée\n10/12/2026 17:32 · rs.demo : statut RS → En cours · SST relancé par mail' },
    { Title: 'Faire chiffrer le remplacement des BAES hall B', Client: 'Site Démo A', AssigneA: 'rs.demo@se3m.fr', CreePar: 'ra.demo@se3m.fr', Echeance: ago(-7), Priorite: 'Normale', StatutRS: 'À faire', StatutRA: 'Vu', Suivi: '09/12/2026 11:00 · ra.demo : tâche créée' },
    { Title: 'Vérifier le registre de sécurité avant la commission', Client: 'Site Démo A', AssigneA: 'rs.demo@se3m.fr', CreePar: 'ra.demo@se3m.fr', Echeance: ago(-3), Priorite: 'Haute', StatutRS: 'Fait', StatutRA: 'À voir', Suivi: '05/12/2026 08:45 · ra.demo : tâche créée\n11/12/2026 10:02 · rs.demo : statut RS → Fait · registre à jour, signé' },
    { Title: 'Envoyer le planning des congés de fin d\'année', Client: 'Site Démo B', AssigneA: 'rsb.demo@se3m.fr', CreePar: 'ra.demo@se3m.fr', Echeance: ago(5), Priorite: 'Normale', StatutRS: 'À faire', StatutRA: 'Vu', Suivi: '28/11/2026 14:00 · ra.demo : tâche créée' },
    { Title: 'Mettre à jour la liste des clés', Client: 'Site Démo A', AssigneA: 'rs.demo@se3m.fr', CreePar: 'ra.demo@se3m.fr', Echeance: ago(20), Priorite: 'Normale', StatutRS: 'Fait', StatutRA: 'Validée', Suivi: '15/11/2026 10:00 · ra.demo : tâche créée' },
  ],
  GS_Stock: [
    { Title: 'Filtre plissé G4 592×592', Client: 'Site Démo A', Reference: 'G4-592', Categorie: 'CVC – Filtres', Emplacement: 'Local CTA SS1', Quantite: 12, SeuilMini: 4, Unite: 'pièce', Fournisseur: 'Camfil' },
    { Title: 'Courroie SPA 1250', Client: 'Site Démo A', Reference: 'SPA1250', Categorie: 'CVC – Courroies et poulies', Emplacement: 'Local CTA SS1', Quantite: 1, SeuilMini: 2, Unite: 'pièce' },
    { Title: 'Tube LED T8 120 cm', Client: 'Site Démo A', Reference: 'T8-120-840', Categorie: 'Électricité – Éclairage', Emplacement: 'Atelier RDC', Quantite: 24, SeuilMini: 10, Unite: 'pièce' },
    { Title: 'Sel adoucisseur 25 kg', Client: 'Site Démo A', Categorie: "Traitement d'eau", Emplacement: 'Chaufferie', Quantite: 3, SeuilMini: 4, Unite: 'sac' },
    { Title: 'Télécommande portail', Client: 'Site Démo A', Categorie: 'Autre : Pièces de portail', Emplacement: 'Loge', Quantite: 5, Unite: 'pièce' },
  ],
  GS_Access: [{ Title: 'rsb.demo@se3m.fr', ClientsJSON: '["Site Démo B"]' }, { Title: 'ra.demo@se3m.fr', ClientsJSON: '["Site Démo A","Site Démo B"]' }, { Title: 'rs.demo@se3m.fr', ClientsJSON: '["Site Démo A"]' }, { Title: 'tech.demo@se3m.fr', ClientsJSON: '["Site Démo A"]', ModulesJSON: '{"home:dash":"r","site:new":"w","site:plan":"r","data:hist":"r"}' }],
  GS_Clients: [{ Title: 'Site Démo A' }, { Title: 'Site Démo B' }],
  GS_StudioConfigs: [{ Title: 'Site Démo A – Rapport mensuel', Json: '{}', Modified: '2026-12-08T10:00:00Z' }, { Title: 'Site Démo A – Rapport mensuel§2', Json: '' }, { Title: 'eria – Rapport mensuel', Json: '{}' }],
  GS_Entries: [
    { Title: 'demo1', DateDebut: ago(1), Client: 'Site Démo A', EntryType: 'Fait marquant', Localisation: 'Local CTA', Operations: 'Remplacement courroie CTA 2', Actions: 'Commander un jeu de courroies de rechange', Impact: 'Non' },
    { Title: 'demo2', DateDebut: ago(3), Client: 'Site Démo A', EntryType: 'Information', Localisation: 'Hall', Operations: 'Contrôle des BAES', Impact: 'Non' },
    { Title: 'demo3', DateDebut: ago(6), Client: 'Site Démo A', EntryType: 'Astreinte', Localisation: 'Chaufferie', Operations: 'Défaut brûleur', HeureAppel: '22:10', HeureArrivee: '22:55', HeureDepart: '23:40', Intervenant: 'Technicien démo', LotTechnique: 'CVC' },
    { Title: 'demo4', DateDebut: ago(9), Client: 'Site Démo A', EntryType: 'Fait marquant', Localisation: 'TGBT', Operations: 'Déclenchement disjoncteur général', Actions: 'Faire passer le bureau de contrôle', Impact: 'Oui' },
    { Title: 'demo6', DateDebut: ago(22), Client: 'Site Démo A', EntryType: 'Fait marquant', Localisation: 'Hall', Operations: 'Visite d\'entretien des ascenseurs', Impact: 'Non' },
    { Title: 'demo7', DateDebut: ago(40), Client: 'Site Démo A', EntryType: 'Information', Localisation: 'Hall', Operations: 'Début du suivi', Impact: 'Non' },
    { Title: 'demo5', DateDebut: ago(2), Client: 'Site Démo B', EntryType: 'Sous-traitant', Societe: 'Société démo', Lot: 'Ascenseurs', Operations: 'Visite d\'entretien', Impact: 'Non' },
  ],
  GS_Planning: [{ Title: 'Site Démo A', DataJSON: JSON.stringify({ employees: ['Agent démo 1', 'Agent démo 2', 'Agent démo 3'], cells: { ['0_' + dayKey]: '2', ['1_' + dayKey]: '5', ['2_' + dayKey]: '20' } }) }],
  GS_PlanningSst: [{ Title: 'Site Démo A', DataJSON: JSON.stringify({ ssts: ['Ascenseurs - Société démo', 'Portes auto - Société démo'], cells: { ['0_' + sstKey]: 'P', ['1_' + sstKey]: 'F', ['1_' + lateKey]: 'R', ['0_' + k3]: 'F', ['1_' + k5]: 'F' } }) }],
  GS_Meters: DEMO_METERS, GS_Readings: DEMO_READINGS, GS_GeneralConsumptions: [], GS_Devis: [
    { Title: 'dv1', Numero: 'DEV-0101', Objet: 'Remplacement de 12 BAES hall B', Statut: 'Accepté', Client: 'Client démo', DateDevis: ago(20), MontantHT: 1840, Site: 'Site Démo A', Typedevis: '' },
    { Title: 'dv2', Numero: 'DEV-0102', Objet: 'Relamping LED parking niveau -1', Statut: 'Envoyé', Client: 'Client démo', DateDevis: ago(15), MontantHT: 6200, Site: 'Site Démo A', Typedevis: '' },
    { Title: 'dv3', Numero: 'DEV-0103', Objet: 'Remplacement pompe double ECS', Statut: 'Facturé', Client: 'Client démo', DateDevis: ago(40), MontantHT: 3150, Site: 'Site Démo A', Typedevis: 'Fonctionnement' },
    { Title: 'dv4', Numero: 'DEV-0104', Objet: 'Pose de pics anti-pigeons terrasse', Statut: 'Refusé', Client: 'Client démo', DateDevis: ago(60), MontantHT: 980, Site: 'Site Démo A', Typedevis: 'Confort' },
    { Title: 'dv6', Numero: 'DEV-0201', Objet: 'Remplacement ferme-porte coupe-feu', Statut: 'Envoyé', Client: 'Client démo B', DateDevis: ago(8), MontantHT: 520, Site: 'Site Démo B', Typedevis: '' },
    { Title: 'dv5', Numero: 'DEV-0105', Objet: 'Réparation fuite réseau EF local CTA', Statut: 'Envoyé', Client: 'Client démo', DateDevis: ago(5), MontantHT: 740, Site: 'Site Démo A', Typedevis: '' },
  ], GS_Gmao_Corr: [
    { Title: 'DI-2041', EnsembleImmobilier: 'Site Démo A', Etat: 'En cours', Priorite: 'Haute', CreeLe: ago(1), CategorieMotif: 'Plomberie', Motif: 'Fuite WC R+2' },
    { Title: 'DI-2038', EnsembleImmobilier: 'Site Démo A', Etat: 'Nouvelle', Priorite: 'Normale', CreeLe: ago(3), CategorieMotif: 'Électricité', Motif: 'Éclairage HS couloir' },
    { Title: 'DI-2030', EnsembleImmobilier: 'Site Démo A', Etat: 'Clôturée', Priorite: 'Normale', CreeLe: ago(12), CategorieMotif: 'CVC', Motif: 'Trop chaud salle 3' },
    { Title: 'DI-2044', EnsembleImmobilier: 'Site Démo B', Etat: 'Nouvelle', Priorite: 'Normale', CreeLe: ago(0), CategorieMotif: 'Serrurerie', Motif: 'Porte parking bloquée' },
  ], GS_Gmao_Prev: [
    { Title: 'OEP-501', EnsembleImmobilier: 'Site Démo A', Semaine: '48 / 2026', NomGamme: 'Entretien CTA', LibelleEquipement: 'CTA 01', Etat: 'Réalisé', TempsReel: 1.5, DateRealisation: ago(14) },
    { Title: 'OEP-502', EnsembleImmobilier: 'Site Démo A', Semaine: '50 / 2026', NomGamme: 'Contrôle pompes', LibelleEquipement: 'Pompe chauffage', Etat: 'À faire' },
  ], GS_StudioComments: [],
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
import { GMAO_TYPES } from './gmao.js';
const gcols = (k) => GMAO_TYPES[k].champs.map(([, n]) => ({ name: n, displayName: n, text: {} }));
export const DEMO_COLUMNS = {
  GS_Meters: [{ name: 'Fluide', displayName: 'Fluide', text: {} }],
  GS_Readings: [{ name: 'ConsoValidee', displayName: 'ConsoValidee', number: {} }],
  GS_Devis: gcols('devis'), GS_Gmao_Corr: [...gcols('di'), { name: 'TempsSaisi', displayName: 'TempsSaisi', text: {} }], GS_Gmao_Prev: [...gcols('oep'), { name: 'TempsSaisi', displayName: 'TempsSaisi', text: {} }],
  GS_Entries: [{ name: 'AvisRecu', choice: { choices: ['Oui', 'Non'] } }, { name: 'LienAvis', text: {} }, { name: 'NaturePassage', choice: { choices: ['Préventif', 'Correctif'] } }],
  GS_Users: [{ name: 'Title', displayName: 'Title', text: {} }, { name: 'Role', displayName: 'Role', choice: { choices: ['admin', 'user'] } }],
  GS_Access: [{ name: 'Title', displayName: 'Title', text: {} }, { name: 'ClientsJSON', displayName: 'ClientsJSON', text: {} }, { name: 'ModulesJSON', displayName: 'ModulesJSON', text: {} }],
};
