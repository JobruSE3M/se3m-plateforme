import { it, expect } from 'vitest';
import { renderPlanningCr, crRows, crAlertKeys } from '../src/views/planning-cr.js';

const cols = [{ key: '2026_S50', top: '', bot: 'S50' }, { key: '2026_S51', top: '', bot: 'S51', today: true }];

it('rend une ligne par type, la case V à la bonne semaine, aucune case cliquable', () => {
  const html = renderPlanningCr([
    { typeControle: 'Levage', weeks: new Set(['2026_S51']) },
    { typeControle: 'Gaz', weeks: new Set() },
  ], cols);
  expect(html).toContain('Levage');
  expect(html).toContain('Gaz');
  expect((html.match(/>V</g) || [])).toHaveLength(1);
  expect(html).not.toMatch(/data-n=|data-k=|onclick|class="c[ "]|<button|<input/);
});
it('échappe le texte et gère l\'absence de ligne', () => {
  expect(renderPlanningCr([{ typeControle: '<b>x</b>', weeks: new Set() }], cols)).not.toContain('<b>x</b>');
  expect(renderPlanningCr([], cols)).toContain('Aucun passage');
});
it('crRows : rapport sans date ignoré, deux rapports du même type et même échéance = une ligne, une case', () => {
  const R = [
    { client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-16' },
    { client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-16' },
    { client: 'A', typeControle: 'Gaz', prochaineVisite: null },
    { client: 'B', typeControle: 'Gaz', prochaineVisite: '2026-12-16' },
  ];
  const rows = crRows(R, 'A');
  expect(rows.map((r) => r.typeControle)).toEqual(['Levage']);
  expect([...rows[0].weeks]).toEqual(['2026_S51']);
});
it('semaine à cheval sur deux années : le passage tombe dans la semaine du lundi', () => {
  const rows = crRows([{ client: 'A', typeControle: 'Gaz', prochaineVisite: '2026-01-01' }], 'A');
  expect([...rows[0].weeks]).toEqual(['2025_S1']);
});
it('crAlertKeys : case SST à signaler seulement sans passage CR', () => {
  const plan = { ssts: ['X'], needsCr: [0], cells: { '0_2026_S51': 'P' } };
  expect([...crAlertKeys(plan, [], 'A', 2026)]).toEqual(['0_2026_S51']);
  const R = [{ client: 'A', typeControle: 'Levage', prochaineVisite: '2026-12-16' }];
  expect([...crAlertKeys(plan, R, 'A', 2026)]).toEqual([]);
});
