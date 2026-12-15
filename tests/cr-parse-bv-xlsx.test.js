import { describe, it, expect } from 'vitest';
import { isBvLinkHeaders, isoDate, parseBvLinkRows } from '../src/cr/parse-bv-xlsx.js';

/* Données fictives : aucune ligne d'un vrai site. */
const base = (o) => ({
  Site: 'SITE TEST', 'N° intervention': '1000/1/1', Domaine: 'Electricité', Equipement: 'TABLEAU A',
  Sujet: 'Point vérifié A', Détails: 'Action A', Traitement: 'A traiter', Commentaire: 'Constat A',
  Type: null, Date: 44824, 'Date première émission': 44824, 'Levée observation': null,
  'Observation ID': 'AA/1/1/0', ...o,
});

describe('Export Excel BV Link', () => {
  it('reconnaît les en-têtes BV Link', () => {
    expect(isBvLinkHeaders(['N° intervention', 'Observation ID', 'Sujet', 'Date', 'Site'])).toBe(true);
    expect(isBvLinkHeaders(['Site', 'Nom', 'Date'])).toBe(false);
  });

  it('convertit les dates Excel en jour (23 h 59 de la veille = le jour suivant)', () => {
    expect(isoDate(44824)).toBe('2022-09-20');
    expect(isoDate(44823.99957)).toBe('2022-09-20');
    expect(isoDate('20/05/2026')).toBe('2026-05-20');
    expect(isoDate(null)).toBeNull();
  });

  it('groupe par intervention, écarte KO - Doublon et lignes vides, lit la levée', () => {
    const rows = [
      base({ 'Observation ID': 'AA/1/1/0' }),
      base({ 'Observation ID': 'AA/1/2/0', Sujet: 'Point B', 'Levée observation': 45358, Traitement: 'Traitée', Date: 44825 }),
      base({ 'N° intervention': '1000/2/1', Domaine: 'Levage - Manutention', 'Observation ID': 'AA/2/1/0' }),
      base({ 'Observation ID': 'AA/1/3/0', Traitement: 'KO - Doublon' }),
      base({ Sujet: null, 'Observation ID': null }),
    ];
    const { reports, skipped } = parseBvLinkRows(rows);
    expect(skipped).toBe(2);
    expect(reports.map((r) => r.numRapport)).toEqual(['1000/1/1', '1000/2/1']);

    const [r1, r2] = reports;
    expect(r1).toMatchObject({ org: 'BV', nomRapport: 'SITE TEST', typeControle: 'Electricité', dateVisite: '2022-09-21', avisGeneral: '' });
    expect(r1.observations).toHaveLength(2);
    const [a, b] = r1.observations;
    expect(a).toMatchObject({ n: 1, refObs: 'AA/1/1/0', localisation: 'TABLEAU A', pointVerifie: 'Point vérifié A', constat: 'Constat A', preconisation: 'Action A', statut: 'Ouvert', dateLevee: '' });
    expect(b).toMatchObject({ statut: 'Levé', dateLevee: '2024-03-07' });
    expect(r2.typeControle).toBe('Levage - Manutention');
    expect(r2.observations[0].refObs).toBe('AA/2/1/0');
  });

  it("signale plusieurs domaines dans une même intervention", () => {
    const { reports } = parseBvLinkRows([base({}), base({ Domaine: 'Levage - Manutention', 'Observation ID': 'AA/1/2/0' })]);
    expect(reports[0].warnings).toHaveLength(1);
    expect(reports[0].warnings[0]).toMatch(/Plusieurs domaines/);
  });
});
