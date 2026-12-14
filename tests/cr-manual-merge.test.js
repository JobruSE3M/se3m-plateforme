import { describe, it, expect } from 'vitest';
import { crVisitesOfSite, crGuardAlerts } from '../src/cr/planning.js';
import { crRows } from '../src/views/planning-cr.js';
import { crManualAdd } from '../src/core/lists.js';

const R = [{ client: 'Site test', typeControle: 'Levage', prochaineVisite: '2026-12-16' }];

describe('Fusion visites calculées et manuelles', () => {
  it('visite manuelle d\'un autre type : ajoutée à la bonne semaine', () => {
    const plan = crManualAdd({}, 'Gaz', '2026-12-17');
    const list = crVisitesOfSite(R, 'Site test', plan).get('2026_S51');
    expect(list.map((v) => v.typeControle)).toEqual(['Gaz', 'Levage']);
  });
  it('même type, même semaine qu\'une visite calculée : une seule visite', () => {
    const plan = crManualAdd({}, 'Levage', '2026-12-18');
    const list = crVisitesOfSite(R, 'Site test', plan).get('2026_S51');
    expect(list).toHaveLength(1);
    expect(list[0].dateVisite).toBe('2026-12-16');
  });
  it('deux visites manuelles même type même semaine : une seule', () => {
    const plan = crManualAdd(crManualAdd({}, 'Gaz', '2026-12-14'), 'Gaz', '2026-12-18');
    expect(crVisitesOfSite([], 'Site test', plan).get('2026_S51')).toHaveLength(1);
  });
  it('sans plan : comportement inchangé', () => {
    expect(crVisitesOfSite(R, 'Site test').get('2026_S51')).toHaveLength(1);
  });
  it('crRows inclut un type n\'ayant qu\'une visite manuelle', () => {
    const rows = crRows([], 'Site test', crManualAdd({}, 'Gaz', '2026-12-17'));
    expect(rows.map((r) => r.typeControle)).toEqual(['Gaz']);
    expect([...rows[0].weeks]).toEqual(['2026_S51']);
  });
  it('une visite manuelle lève l\'alerte de la semaine', () => {
    const plan = { ssts: ['Ascenseurs'], cells: { '0_2026_S51': 'P' } };
    expect(crGuardAlerts(plan, [], 'Site test', new Date(2026, 11, 16))).toHaveLength(1);
    expect(crGuardAlerts(crManualAdd(plan, 'Levage', '2026-12-17'), [], 'Site test', new Date(2026, 11, 16))).toHaveLength(0);
  });
});
