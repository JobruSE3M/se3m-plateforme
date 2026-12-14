import { it, expect } from 'vitest';
import { sstNeedsCr, sstSetNeedsCr } from '../src/core/lists.js';

it('marque et démarque une ligne SST sans toucher aux autres', () => {
  const p = sstSetNeedsCr({ ssts: ['Ascenseurs', 'Portes'], cells: {} }, 1, true);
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
