import { describe, it, expect } from 'vitest';
import { obsRef, rapportKey, parseDateFr, normText, defaultPeriodicite, prochaineVisite, etatRapport, etatEcheance } from '../src/cr/model.js';

describe('Modèle CR', () => {
  it('références', () => {
    expect(obsRef('Socotec', '38840/26/9376', 1)).toBe('Socotec-38840/26/9376-01');
    expect(obsRef('BV', 'x', 1, 'JS/220526/165851/0')).toBe('JS/220526/165851/0');
    expect(rapportKey('BV', '8163313/32.12.1.R')).toBe('BV|8163313/32.12.1.R');
  });
  it('dates françaises', () => {
    expect(parseDateFr('03/09/26')).toBe('2026-09-03');
    expect(parseDateFr('21/4/2026')).toBe('2026-04-21');
    expect(parseDateFr('Intervention du 20/05/2026')).toBe('2026-05-20');
    expect(parseDateFr('rien')).toBeNull();
  });
  it('normText', () => expect(normText("Extincteur(s) non accroché(s) .")).toBe('extincteur s non accroche s'));
  it('périodicités (validées Joe)', () => {
    expect(defaultPeriodicite('Gaz combustibles')).toBe(12);
    expect(defaultPeriodicite('Électricité (Q18)')).toBe(12);
    expect(defaultPeriodicite('Levage — Elevateur de personnel suspendu')).toBe(6);
    expect(defaultPeriodicite('Ascenseur')).toBeNull();
    expect(prochaineVisite({ dateVisite: '2026-08-31', typeControle: 'Levage' })).toBe('2027-02-28');
    expect(prochaineVisite({ dateVisite: '2026-09-03', prochaineVisite: '2027-09-01' })).toBe('2027-09-01');
  });
  it('état du rapport', () => {
    const r = { key: 'K' };
    expect(etatRapport(r, [])).toBe('Conforme');
    expect(etatRapport(r, [{ rapportKey: 'K', statut: 'Ouvert' }])).toBe('À traiter');
    expect(etatRapport(r, [{ rapportKey: 'K', statut: 'Ouvert', devisRef: 'D1' }])).toBe('En cours');
    expect(etatRapport(r, [{ rapportKey: 'K', statut: 'En cours' }, { rapportKey: 'K', statut: 'Levé' }])).toBe('En cours');
    expect(etatRapport(r, [{ rapportKey: 'K', statut: 'Levé' }])).toBe('Soldé');
  });
  it("état de l'échéance", () => {
    const today = '2026-12-09';
    const mk = (pv, extra = {}) => ({ client: 'S', typeControle: 'Gaz', dateVisite: '2026-01-01', prochaineVisite: pv, ...extra });
    expect(etatEcheance(mk('2027-02-08'), [], today)).toBe('À jour');
    expect(etatEcheance(mk('2027-02-07'), [], today)).toBe('À planifier');
    expect(etatEcheance(mk('2026-12-08'), [], today)).toBe('En retard');
    const old = mk('2026-12-08');
    expect(etatEcheance(old, [old, mk('2027-12-01', { dateVisite: '2026-12-01' })], today)).toBe('À jour');
  });
});
