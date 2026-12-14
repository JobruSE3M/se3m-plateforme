import { describe, it, expect } from 'vitest';
import { parseReport, detectOrg } from '../src/cr/parse.js';
import { parseQualiconsult } from '../src/cr/parse-qualiconsult.js';
import { loadFixture } from './helpers/cr.js';

describe('Qualiconsult et aiguillage', () => {
  it('Q18 sans observation', () => {
    const r = parseQualiconsult(loadFixture('qc-q18'));
    expect(r).toMatchObject({ org: 'Qualiconsult', nomRapport: 'SCI GAMMA - TOUR GAMMA - BAT A', typeControle: 'Électricité (Q18)', dateVisite: '2026-03-20', dateRapport: '2026-03-30', avisGeneral: 'Satisfaisant' });
    expect(r.numRapport).toBe('Q18-2026-03-20-sci-gamma-tour-gamma-bat-a');
    expect(r.observations).toEqual([]);
  });
  it('Q18 avec non-conformités (modèle supposé) -> observations + avertissement', () => {
    const L = loadFixture('qc-q18').map((l) => (/^\s*Sans objet\s*$/.test(l) ? '        1. Armoire TGBT : capot manquant, signalé pour la première fois le 06/03/2025' : l));
    const r = parseQualiconsult(L);
    expect(r.observations).toHaveLength(1);
    expect(r.observations[0]).toMatchObject({ n: 1, dejaSignale: true, datePremierSignalement: '2025-03-06' });
    expect(r.avisGeneral).toBe('Non satisfaisant');
    expect(r.warnings).toHaveLength(1);
  });
  it('GoProd levage sans observation', () => {
    const r = parseQualiconsult(loadFixture('qc-levage'));
    expect(r).toMatchObject({ numRapport: '497585-Ind:0', typeControle: 'Levage — Elevateur de personnel suspendu', nomRapport: 'SCI GAMMA - TOUR GAMMA - BAT A', dateVisite: '2026-04-21', avisGeneral: 'Satisfaisant' });
    expect(r.observations).toEqual([]);
  });
  it('GoProd avec observation (modèle supposé)', () => {
    let done = false;
    const L = loadFixture('qc-levage').map((l) => (!done && /Absence d'observation/.test(l) ? ((done = true), '            1       Garde-corps déformé côté ouest') : l));
    const r = parseQualiconsult(L);
    expect(r.observations).toHaveLength(1);
    expect(r.observations[0]).toMatchObject({ n: 1, refObs: 'Qualiconsult-497585-Ind:0-01', localisation: 'MANNESMANN - W2333 - M2975', constat: 'Garde-corps déformé côté ouest' });
    expect(r.avisGeneral).toBe('Non satisfaisant');
  });
  it('détection et cas inconnus', () => {
    expect(['bv-gaz', 'socotec-msi', 'qc-q18', 'qc-levage'].map((f) => detectOrg(loadFixture(f)))).toEqual(['BV', 'Socotec', 'Qualiconsult', 'Qualiconsult']);
    expect(parseReport([], { hasText: false })).toEqual({ format: 'inconnu', reason: 'PDF sans texte (scan)' });
    expect(parseReport(['Facture EDF'])).toMatchObject({ format: 'inconnu' });
    expect(parseReport(['BUREAU VERITAS', 'rien'])).toMatchObject({ format: 'inconnu' });
    for (const f of ['bv-gaz', 'bv-chauffage', 'socotec-msi', 'qc-q18', 'qc-levage']) expect(parseReport(loadFixture(f)).format).toBeUndefined();
  });
});
