import { describe, it, expect } from 'vitest';
import { renderPlanningCr, crManualEditable } from '../src/views/planning-cr.js';
import { crManualAdd } from '../src/core/lists.js';

const cols = [{ key: '2026_S51', top: '', bot: 'S51' }];
const plan = crManualAdd({}, 'Gaz', '2026-12-17');
const rows = [{ typeControle: 'Gaz', weeks: new Set(['2026_S51']) }];

describe('Droits sur la saisie manuelle', () => {
  it('admin et RA peuvent saisir, technicien et RS non', () => {
    expect(crManualEditable('admin', false)).toBe(true);
    expect(crManualEditable('ra', false)).toBe(true);
    expect(crManualEditable('user', false)).toBe(false);
    expect(crManualEditable('rs', false)).toBe(false);
    expect(crManualEditable('admin', true)).toBe(false);
  });
  it('lecture seule : la visite est visible, sans bouton ni champ', () => {
    const html = renderPlanningCr(rows, cols, { edit: false, plan });
    expect(html).toContain('>V<');
    expect(html).not.toMatch(/<button|<input|<select|Ajouter une visite|Retirer/);
  });
  it('édition : formulaire d\'ajout et bouton Retirer par visite saisie', () => {
    const html = renderPlanningCr(rows, cols, { edit: true, plan });
    expect(html).toContain('Ajouter une visite');
    expect(html).toContain('data-crm-rm');
    expect(html).toContain('17/12/2026');
  });
});
