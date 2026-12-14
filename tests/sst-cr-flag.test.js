import { it, expect } from 'vitest';
import { sstNeedsCr, sstSetNeedsCr, crTypeOfPrestation } from '../src/core/lists.js';

it('marque et démarque une ligne SST sans toucher aux autres', () => {
  const p = sstSetNeedsCr({ ssts: ['Divers', 'Portes'], cells: {} }, 1, true);
  expect(sstNeedsCr(p, 1)).toBe(true);
  expect(sstNeedsCr(p, 0)).toBe(false);
  expect(sstSetNeedsCr(p, 1, false).needsCr).toEqual([]);
});

it('ignore un index hors de la liste et ne touche pas à cells', () => {
  const plan = { ssts: ['A', 'B'], cells: { '0_2026_S1': 'P' }, needsCr: [0] };
  for (const i of [2, -1, 1.5, NaN]) {
    const p = sstSetNeedsCr(plan, i, true);
    expect(p.needsCr).toEqual([0]);
    expect(sstNeedsCr(p, i)).toBe(false);
  }
  const q = sstSetNeedsCr(plan, 1, true);
  expect(q.cells).toEqual(plan.cells);
  expect(plan.needsCr).toEqual([0]);
});

it('garde needsCr trié et sans doublon', () => {
  let p = { ssts: ['A', 'B', 'C'], cells: {} };
  p = sstSetNeedsCr(p, 2, true);
  p = sstSetNeedsCr(p, 0, true);
  p = sstSetNeedsCr(p, 2, true);
  expect(p.needsCr).toEqual([0, 2]);
});

it('chaque mot-clé de la table donne son type', () => {
  const T = {
    SSI: 'Sécurité incendie', incendie: 'Sécurité incendie', sprinkler: 'Sécurité incendie',
    SSS: 'Moyens de secours', 'moyens de secours': 'Moyens de secours',
    ascenseur: 'Levage', levage: 'Levage', nacelle: 'Levage',
    gaz: 'Gaz', 'électricité': 'Électricité', électrique: 'Électricité',
  };
  for (const [mot, type] of Object.entries(T)) expect(crTypeOfPrestation('Maintenance ' + mot + ' annuelle')).toBe(type);
});

it('renvoie null sans mot-clé, sur une valeur vide ou un mot partiel', () => {
  for (const v of ['Portes automatiques', '', null, undefined, 'Classissime', 'Gazon']) expect(crTypeOfPrestation(v)).toBeNull();
});

it('ignore accents et casse', () => {
  expect(crTypeOfPrestation('ELECTRICITE')).toBe('Électricité');
  expect(crTypeOfPrestation('Électrique')).toBe('Électricité');
  expect(crTypeOfPrestation('Sécurité INCENDIE')).toBe('Sécurité incendie');
});

it('le drapeau est automatique par mot-clé, la case manuelle prime', () => {
  const plan = { ssts: ['Ascenseurs', 'Portes'], cells: {} };
  expect(sstNeedsCr(plan, 0)).toBe(true);
  expect(sstNeedsCr(plan, 1)).toBe(false);
  expect(sstNeedsCr(sstSetNeedsCr(plan, 1, true), 1)).toBe(true);
  expect(sstNeedsCr(plan, 5)).toBe(false);
});
