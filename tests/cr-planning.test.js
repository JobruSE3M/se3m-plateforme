import { describe, it, expect } from 'vitest';
import { crVisitesOfWeek, crVisitesOfSite } from '../src/cr/planning.js';

const R = [
  { client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-16' },
  { client: 'B', typeControle: 'Levage', prochaineVisite: '2026-12-16' },
  { client: 'A', typeControle: 'Gaz', prochaineVisite: '2027-03-02' },
  { client: 'A', typeControle: 'Électricité', prochaineVisite: null },
];

describe('passages CR par semaine', () => {
  it('ne retient que le site et la semaine demandés', () => {
    // semaine du lundi 14/12/2026 : Levage du site A seulement
    expect(crVisitesOfWeek(R, 'A', new Date(2026, 11, 14)).map((x) => x.typeControle)).toEqual(['Levage']);
    expect(crVisitesOfWeek(R, 'C', new Date(2026, 11, 14))).toEqual([]);
  });
  it('ne compte pas un rapport sans date de prochaine visite', () => {
    expect(crVisitesOfWeek(R, 'A', new Date(2026, 11, 14)).some((x) => x.typeControle === 'Électricité')).toBe(false);
  });
  it('ne double pas deux rapports du même type dans la même semaine', () => {
    const v = crVisitesOfWeek([...R, R[0]], 'A', new Date(2026, 11, 14));
    expect(v.filter((x) => x.typeControle === 'Levage')).toHaveLength(1);
  });
  it('rapport sans périodicité ni prochaine visite : aucun passage, aucune erreur', () => {
    const r = [{ client: 'A', typeControle: 'Inconnu', dateVisite: '2026-12-01' }];
    expect(() => crVisitesOfWeek(r, 'A', new Date(2026, 11, 14))).not.toThrow();
    expect(crVisitesOfSite(r, 'A').size).toBe(0);
  });
  it('semaine à cheval sur deux années : le 31/12/2026 et le 01/01/2027 tombent dans la même case', () => {
    const r = [
      { client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-31' },
      { client: 'A', typeControle: 'Gaz', prochaineVisite: '2027-01-01' },
    ];
    const lundi = new Date(2026, 11, 28);
    expect(crVisitesOfWeek(r, 'A', lundi).map((x) => x.typeControle)).toEqual(['Gaz', 'Levage']);
    expect(crVisitesOfWeek(r, 'A', new Date(2027, 0, 1)).map((x) => x.typeControle)).toEqual(['Gaz', 'Levage']);
    expect(crVisitesOfWeek(r, 'A', new Date(2027, 0, 4))).toEqual([]);
    expect(crVisitesOfSite(r, 'A').size).toBe(1);
  });
  it('doublon de type : une seule visite par échéance, la plus proche gardée', () => {
    const r = [
      { client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-17' },
      { client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-15' },
      { client: 'A', typeControle: 'Levage', prochaineVisite: '2027-06-15' },
    ];
    const v = crVisitesOfWeek(r, 'A', new Date(2026, 11, 14));
    expect(v).toHaveLength(1);
    expect(v[0].dateVisite).toBe('2026-12-15');
    expect([...crVisitesOfSite(r, 'A').values()].flat()).toHaveLength(2);
  });
});
