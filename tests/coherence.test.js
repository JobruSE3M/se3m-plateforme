import { describe, it, expect } from 'vitest';
import { sstCoherence, rowProfile, sameCompany, textCites, isSe3m, mondayOfKey } from '../src/core/coherence.js';
import { sstWeekKey } from '../src/core/lists.js';

const site = 'CAMPUS ESSEC - 9516';
const plan = {
  ssts: ['Groupe electrogene - SE3M', 'Porte automatique - Le Maitre', 'Analyse d\'eau - Capsis', 'MACN - nacelle élévatrice', 'Traitement d\'eau - Aquatechnologie', 'Fosse Bac à graisse - CGA'],
  cells: { '0_2026_S44': 'F', '1_2026_S36': 'F', '2_2026_S34': 'F', '3_2026_S19': 'F', '3_2026_S45': 'F', '4_2026_S20': 'F', '5_2026_S27': 'P', '5_2026_S50': 'P' },
};
const E = (dateDebut, type, operations, extra = {}) => ({ client: site, dateDebut, type, operations, actions: '', commentaire: '', societe: '', lot: '', avisRecu: '', lienAvis: '', ...extra });
const entries = [
  E('2026-05-04', 'Sous-traitant', 'maintenance des nacelles et élévateur', { societe: 'macn' }),
  E('2026-05-05', 'Fait marquant', 'mise en route des groupe froid bib'),
  E('2026-06-30', 'Sous-traitant', 'MAINTENANCE', { societe: 'CGA' }),
  E('2026-08-19', 'Fait marquant', 'ANALYSE D EAU ET LEGIONELLE SUR EAU CHAUDE'),
  E('2026-08-26', 'Fait marquant', 'PASSAGE STE LEMAITRE POUR ENTRETIEN DES PORTES AUTOMATIQUES'),
  E('2026-10-26', 'Fait marquant', 'PASSAGE CONTROLE DU GE'),
  E('2026-11-03', 'Fait marquant', 'CONTROLE DES ELEMENTS DE LEVAGES PAR VERITAS ET NOTRE PRESTATAIRE MACC'),
  E('2026-11-20', 'Sous-traitant', 'Visite', { societe: 'Inconnu SARL', lot: 'Divers' }),
];
const today = new Date(2026, 11, 10);
const r = sstCoherence({ plan, entries, site, today });
const st = (row, week) => r.items.filter((x) => x.row.startsWith(row) && x.week === week).map((x) => x.status);

describe('cohérence SST (cas ESSEC)', () => {
  it('reconnaît SE3M et les sociétés tapées à la main', () => {
    expect(isSe3m('Groupe electrogene - SE3M')).toBe(true);
    expect(isSe3m('Disconnecteur (SE3M)')).toBe(true);
    expect(sameCompany(rowProfile('Porte automatique - Le Maitre'), 'LEMAITRE')).toBe(true);
    expect(sameCompany(rowProfile('MACN - nacelle élévatrice'), 'macn')).toBe(true);
    expect(textCites(rowProfile('Groupe electrogene - SE3M'), E('', '', 'mise en route des groupe froid'))).toBe(false);
  });
  it('passage Sous-traitant + F = avis manquant (cohérent sinon)', () => {
    expect(st('MACN', 19)).toEqual(['avis']);
  });
  it('fait marquant qui cite la prestation = à reclasser', () => {
    expect(st('Analyse', 34)).toEqual(['reclass']);
    expect(st('Porte', 36)).toEqual(['reclass']);
    expect(st('MACN', 45)).toEqual(['reclass']);
  });
  it('lignes SE3M : jamais de correction', () => {
    expect(st('Groupe', 44)).toEqual(['se3m']);
  });
  it('F sans aucune trace', () => {
    expect(st('Traitement', 20)).toEqual(['missing']);
  });
  it('P passé avec passage saisi = passer en F ; P à venir ignoré', () => {
    expect(st('Fosse', 27)).toEqual(['toF']);
    expect(st('Fosse', 50)).toEqual([]);
  });
  it('passage sans ligne au planning', () => {
    expect(r.items.find((x) => x.status === 'noRow').entry.societe).toBe('Inconnu SARL');
  });
  it('période = depuis le premier événement du site', () => {
    expect(r.from).toBe('2026-05-04');
  });
  it('lundi d\'une clé de semaine', () => {
    const m = mondayOfKey('2026_S50');
    expect([m.getFullYear(), m.getMonth() + 1, m.getDate()]).toEqual([2026, 12, 7]);
    expect(sstWeekKey(m)).toBe('2026_S50');
  });
  it('prestation continue (6 semaines de suite) : pas de retard', () => {
    const cells = {}; for (let w = 30; w < 45; w++) cells['0_2026_S' + w] = 'P';
    const c = sstCoherence({ plan: { ssts: ['Gardiennage - GNL'], cells }, entries: [E('2026-07-01', 'Information', 'x')], site, today });
    expect(c.counts.late || 0).toBe(0);
  });
});
