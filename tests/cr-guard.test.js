import { it, expect } from 'vitest';
import { crGuardAlerts } from '../src/cr/planning.js';
import { sstWeekKey, sstSetCrIgnored, crIgnoredOf } from '../src/core/lists.js';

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

it('un type non concerné pour le site ne déclenche jamais d\'alerte', () => {
  const plan = sstSetCrIgnored({ ssts: ['Ascenseurs'], cells: { ['0_' + k]: 'P' } }, 'Levage', true);
  expect(crGuardAlerts(plan, [], 'A', d)).toEqual([]);
  expect(crGuardAlerts({ ...plan, needsCr: [0] }, [], 'A', d)).toEqual([]);
});
it('un autre type non ignoré alerte toujours, et le réglage se retire', () => {
  const plan = sstSetCrIgnored({ ssts: ['Ascenseurs', 'Gaz'], cells: { ['0_' + k]: 'P', ['1_' + k]: 'P' } }, 'Levage', true);
  expect(crGuardAlerts(plan, [], 'A', d).map((a) => a.sst)).toEqual(['Gaz']);
  const back = sstSetCrIgnored(plan, 'Levage', false);
  expect(crIgnoredOf(back)).toEqual([]);
  expect(crGuardAlerts(back, [], 'A', d)).toHaveLength(2);
});
it('une ligne sans mot-clé ne déclenche pas d\'alerte automatique, sauf case manuelle', () => {
  const cells = { ['0_' + k]: 'P' };
  expect(crGuardAlerts({ ssts: ['Portes'], cells }, [], 'A', d)).toEqual([]);
  expect(crGuardAlerts({ ssts: ['Portes'], needsCr: [0], cells }, [], 'A', d)).toHaveLength(1);
});
it('alerte automatique par mot-clé sans case cochée', () => {
  expect(crGuardAlerts({ ssts: ['Ascenseurs'], cells: { ['0_' + k]: 'F' } }, [], 'A', d)).toHaveLength(1);
});
it('sstSetCrIgnored : trié, sans doublon, sans muter, ignore un type vide', () => {
  const plan = { ssts: [], cells: {} };
  let p = sstSetCrIgnored(sstSetCrIgnored(sstSetCrIgnored(plan, 'Levage', true), 'Gaz', true), 'Levage', true);
  expect(p.crIgnored).toEqual(['Gaz', 'Levage']);
  expect(plan.crIgnored).toBeUndefined();
  expect(crIgnoredOf(sstSetCrIgnored(plan, '', true))).toEqual([]);
});
