import { describe, it, expect } from 'vitest';
import { parseBV } from '../src/cr/parse-bv.js';
import { loadFixture } from './helpers/cr.js';

describe('Lecteur Bureau Veritas', () => {
  it('gaz combustibles : 3 observations', () => {
    const r = parseBV(loadFixture('bv-gaz'));
    expect(r).toMatchObject({ org: 'BV', nomRapport: 'Site Alpha', typeControle: 'Gaz combustibles', numRapport: '8163313/32.12.1.R', dateVisite: '2026-05-20', dateRapport: '2026-05-22', avisGeneral: 'Non satisfaisant' });
    expect(r.observations.map((o) => o.codeObs)).toEqual(['JS/220526/165851/0', 'MT/160622/120744/0', 'JS/230525/113158/0']);
    const [a, b, c] = r.observations;
    expect(a.pointVerifie).toBe("Entretien chaudière 6- Carnet de maintenance/d'entretien");
    expect(a.constat).toBe('Le carnet de maintenance ne nous a pas été présenté.');
    expect(a.dejaSignale).toBe(false);
    expect(b.datePremierSignalement).toBe('2022-06-16');
    expect(b.dejaSignale).toBe(true);
    expect(c.localisation).toBe('CHAUFFERIE > CUISINE');
    expect(c.constat).toMatch(/^Vanne de coupure gaz extérieur cuisine: Remettre en place la consigne/);
    expect(c.refObs).toBe('JS/230525/113158/0');
  });
  it('production chauffage : fiche 1 seulement', () => {
    const r = parseBV(loadFixture('bv-chauffage'));
    expect(r.typeControle).toBe('Production - chauffage');
    expect(r.observations).toHaveLength(1);
    expect(r.observations[0].codeObs).toBe('JS/220526/170031/0');
    expect(r.avisGeneral).toBe('Non satisfaisant');
    expect(r.warnings).toEqual([]);
  });
});
