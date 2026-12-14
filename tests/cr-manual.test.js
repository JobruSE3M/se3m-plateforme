import { describe, it, expect } from 'vitest';
import { crManualOf, crManualAdd, crManualRemove, applyPlanningChanges } from '../src/core/lists.js';

describe('Visites CR saisies à la main (pures)', () => {
  it('ajout : nouvel objet, entrée non mutée, date normalisée', () => {
    const plan = { ssts: ['A'], cells: {} };
    const p = crManualAdd(plan, 'Levage', '2026-12-16');
    expect(crManualOf(p)).toEqual([{ type: 'Levage', date: '2026-12-16' }]);
    expect(plan.crManual).toBeUndefined();
    expect(p).not.toBe(plan);
    expect(p.ssts).toEqual(['A']);
  });
  it('doublon (même type, même date) ignoré ; autre date acceptée', () => {
    let p = crManualAdd({}, 'Gaz', '2026-12-16');
    p = crManualAdd(p, 'Gaz', '2026-12-16');
    expect(crManualOf(p)).toHaveLength(1);
    p = crManualAdd(p, 'Gaz', '2027-01-04');
    expect(crManualOf(p)).toHaveLength(2);
  });
  it('type ou date invalide : rien ajouté', () => {
    expect(crManualOf(crManualAdd({}, '', '2026-12-16'))).toEqual([]);
    expect(crManualOf(crManualAdd({}, 'Gaz', 'demain'))).toEqual([]);
  });
  it('suppression : seule la visite visée, entrée non mutée, absente = sans effet', () => {
    const plan = crManualAdd(crManualAdd({}, 'Gaz', '2026-12-16'), 'Levage', '2026-12-16');
    const p = crManualRemove(plan, 'Gaz', '2026-12-16');
    expect(crManualOf(p)).toEqual([{ type: 'Levage', date: '2026-12-16' }]);
    expect(crManualOf(plan)).toHaveLength(2);
    expect(crManualOf(crManualRemove(plan, 'Gaz', '2030-01-01'))).toHaveLength(2);
  });
  it('crManualOf : plan absent ou crManual mal formé', () => {
    expect(crManualOf(null)).toEqual([]);
    expect(crManualOf({ crManual: [null, { type: 1 }, { type: 'Gaz', date: '2026-12-16' }] })).toEqual([{ type: 'Gaz', date: '2026-12-16' }]);
  });
  it('sauvegarde : applyPlanningChanges applique les visites sur des données fraîches, sans toucher aux cases', () => {
    const base = { ssts: ['A'], cells: { '0_2026_S51': 'P' }, crManual: [{ type: 'Gaz', date: '2026-12-16' }] };
    const next = applyPlanningChanges(base, 'ssts', { crManual: [{ op: 'add', type: 'Levage', date: '2026-12-17' }, { op: 'remove', type: 'Gaz', date: '2026-12-16' }] });
    expect(crManualOf(next)).toEqual([{ type: 'Levage', date: '2026-12-17' }]);
    expect(next.cells).toEqual({ '0_2026_S51': 'P' });
    expect(applyPlanningChanges(base, 'ssts', {}).crManual).toEqual(base.crManual);
  });
});
