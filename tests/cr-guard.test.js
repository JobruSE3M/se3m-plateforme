import { it, expect } from 'vitest';
import { crGuardAlerts } from '../src/cr/planning.js';
import { sstWeekKey } from '../src/core/lists.js';

const d = new Date(2026, 11, 14);
const k = sstWeekKey(d);

it('alerte si une maintenance marquée a un passage SST sans passage CR', () => {
  const plan = { ssts: ['Ascenseurs'], needsCr: [0], cells: { ['0_' + k]: 'P' } };
  expect(crGuardAlerts(plan, [], 'A', d)).toEqual([{ ligne: 0, sst: 'Ascenseurs', weekKey: k }]);
});
it("pas d'alerte si le passage CR est prévu la même semaine", () => {
  const plan = { ssts: ['Ascenseurs'], needsCr: [0], cells: { ['0_' + k]: 'P' } };
  const R = [{ client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-16' }];
  expect(crGuardAlerts(plan, R, 'A', d)).toEqual([]);
});
it("pas d'alerte si la ligne n'est pas marquée, ou si la case est vide ou d'un autre code", () => {
  expect(crGuardAlerts({ ssts: ['X'], needsCr: [], cells: { ['0_' + k]: 'P' } }, [], 'A', d)).toEqual([]);
  expect(crGuardAlerts({ ssts: ['X'], needsCr: [0], cells: {} }, [], 'A', d)).toEqual([]);
  expect(crGuardAlerts({ ssts: ['X'], needsCr: [0], cells: { ['0_' + k]: 'A' } }, [], 'A', d)).toEqual([]);
});
it('ignore un index hors des lignes, et un plan vide', () => {
  expect(crGuardAlerts({ ssts: ['X'], needsCr: [5], cells: { ['5_' + k]: 'P' } }, [], 'A', d)).toEqual([]);
  expect(crGuardAlerts(null, [], 'A', d)).toEqual([]);
});
it("l'alerte reste affichée pour un site sans aucun rapport, et un rapport d'un autre site ne la masque pas", () => {
  const plan = { ssts: ['X'], needsCr: [0], cells: { ['0_' + k]: 'F' } };
  const R = [{ client: 'B', typeControle: 'Levage', prochaineVisite: '2026-12-16' }];
  expect(crGuardAlerts(plan, R, 'A', d)).toHaveLength(1);
});
