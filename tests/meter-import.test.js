import { describe, it, expect } from 'vitest';
import { detectMeters, planMeterImport, periodOfDate, energyOf, unitOf } from '../src/core/meter-import.js';
import { batOf, inBat, NO_BAT } from '../src/core/meters.js';
const D = (s) => ({ __d: s });

describe('import compteurs : modèle « Nom compteur / Emplacement »', () => {
  it('ignore « Date du relevé » et rattache les registres nus à leur compteur', () => {
    const aoa = [
      ['Nom compteur', 'Emplacement', D('2024-01-01'), D('2024-02-01'), D('2024-03-01')],
      ['Date du relevé', null, null, null, null],
      ['Électricité', null, null, null, null],
      ['N°30001234567890 - TARIF VERT', null, null, null, null],
      ['HPH 121', null, 100, 150, 210],
      ['HCH 122', null, 50, 80, 95],
      ['RDC B - Tarif jaune', null, null, null, null],
      ['RDC B HPH 121', null, 10, 20, 30],
      ['Eau', null, null, null, null],
      ['EAU - Bureaux', "Arrivée d'eau de ville", 7, 12, 20],
    ];
    const d = detectMeters(aoa);
    const withData = d.meters.filter((m) => m.readings.length).map((m) => m.name);
    expect(withData).toEqual(['N°30001234567890 - TARIF VERT HPH 121', 'N°30001234567890 - TARIF VERT HCH 122', 'RDC B HPH 121', 'EAU - Bureaux']);
    expect(d.groups).toEqual([]);
    expect(d.enCol).toBeUndefined();
  });
});

describe('import d une liste de compteurs sans relevé', () => {
  const aoa = [
    ['Nom compteur', 'Emplacement', D('2024-01-01'), D('2024-02-01')],
    ['Date du relevé', null, null, null],
    ['Électricité', null, null, null],
    ['N°30001234567890 - TARIF VERT', null, null, null],
    ['HPH 121', null, null, null],
    ['HCH 122', null, null, null],
    ['Eau', null, null, null],
    ['EAU - Bureaux', "Arrivée d'eau", null, null],
  ];
  it("par défaut rien n'est créé, avec keepEmpty les compteurs sont créés (sans les en-têtes de registres)", () => {
    const d = detectMeters(aoa);
    expect(planMeterImport(d, { site: 'S1' }).newMeters).toHaveLength(0);
    const P = planMeterImport(d, { site: 'S1', keepEmpty: true });
    expect(P.newMeters.map((m) => m.name)).toEqual(['N°30001234567890 - TARIF VERT HPH 121', 'N°30001234567890 - TARIF VERT HCH 122', 'EAU - Bureaux']);
    expect(P.creates).toHaveLength(0);
  });
});

describe('import compteurs (4b)', () => {
  it('format ERIA : 2 lignes de dates, sections énergie, mois = date du relevé', () => {
    const aoa = [
      ['Nom compteur', D('2024-01-01'), D('2024-02-01'), D('2024-03-01')],
      ['Date du relevé', D('2024-02-01'), D('2024-03-01'), D('2024-04-02')],
      ['Electricité', null, null, null],
      ['TV 120 - Energie pointe', 100, 150, 220],
      ['Eau', null, null, null],
      ['EF sanitaire - I18', 10, null, 12],
      ['COMPTEUR GENERAL', null, null, null],
    ];
    const d = detectMeters(aoa);
    expect(d.periods).toEqual(['2024-02-01', '2024-03-01', '2024-04-01']);
    expect(d.meters.map((m) => [m.name, m.energyType, m.unit, m.readings.length])).toEqual([
      ['TV 120 - Energie pointe', 'ELECTRICITE', 'kWh', 3], ['EF sanitaire - I18', 'EAU FROIDE', 'm³', 2], ['COMPTEUR GENERAL', 'EAU FROIDE', 'm³', 0]]);
  });
  it('format ALEGESSEC : bâtiment, colonne énergie, registres, 0 = non relevé, préfixe', () => {
    const aoa = [
      ['Nom compteur', 'Energie ', null, D('2026-01-01'), D('2026-02-01'), D('2026-03-02')],
      ['Résidence du Parc', null, null, null, null, null],
      ['Compteur ECS', 'Eau (m3)', null, 78, 80, 0],
      ['Compteur TGBT', 'Electricité (kWh)', 'HPH', 10, 20, 30],
      [null, null, 'HCH', 5, 6, 7],
    ];
    const d = detectMeters(aoa);
    expect(d.groups).toEqual(['Résidence du Parc']);
    expect(d.meters.map((m) => [m.name, m.energyType, m.unit, m.readings.length, m.zeros])).toEqual([
      ['Résidence du Parc – Compteur ECS', 'ECS', 'm³', 2, 1],
      ['Résidence du Parc – Compteur TGBT HPH', 'ELECTRICITE', 'kWh', 3, 0],
      ['Résidence du Parc – Compteur TGBT HCH', 'ELECTRICITE', 'kWh', 3, 0]]);
    const P = planMeterImport(d, { site: 'S', prefix: 'ALEGESSEC' });
    expect(P.newMeters[0].name).toBe('ALEGESSEC – Résidence du Parc – Compteur ECS');
    expect(batOf(P.newMeters[0])).toBe('ALEGESSEC');
    expect(P.creates).toHaveLength(8);
  });
  it('plan : existant reconnu par le nom, identiques, différents (remplacés seulement si demandé), incohérents', () => {
    const d = detectMeters([['Date du relevé', D('2024-01-01'), D('2024-02-01'), D('2024-03-01')], ['Cpt A - 1', 10, 20, 15]]);
    const meters = [{ id: 'm1', clientId: 'S', name: 'Cpt A - 1', energyType: 'EAU FROIDE', unit: 'm³' }];
    const readings = [{ spId: 7, meterId: 'm1', period: '2024-01-01', indexValue: 10 }, { spId: 8, meterId: 'm1', period: '2024-02-01', indexValue: 19 }];
    let P = planMeterImport(d, { site: 'S', meters, readings });
    expect([P.newMeters.length, P.creates.length, P.same, P.diffs.length, P.updates.length, P.incoh.length]).toEqual([0, 1, 1, 1, 0, 1]);
    P = planMeterImport(d, { site: 'S', meters, readings, overwrite: true });
    expect(P.updates).toEqual([expect.objectContaining({ spId: 8, from: 19, to: 20 })]);
  });
  it('helpers', () => {
    expect(periodOfDate('2026-02-28')).toBe('2026-03-01');
    expect(periodOfDate('2026-11-02')).toBe('2026-11-01');
    expect(energyOf('Fuel CUVE 500', '', 'ELECTRICITE')).toBe('FIOUL/GNR');
    expect(unitOf('Compteur Chaud CICEO MWh - 5', '', 'CHALEUR/FROID')).toBe('MWh');
    expect(inBat({ name: 'X – a' }, 'X')).toBe(true); expect(inBat({ name: 'a' }, NO_BAT)).toBe(true); expect(inBat({ name: 'X – a' }, NO_BAT)).toBe(false);
  });
});
