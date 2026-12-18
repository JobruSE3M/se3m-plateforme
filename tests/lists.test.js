import { describe, it, expect } from 'vitest';
import { toBool, entryToSP, entryFromSP, optionalEntryFields, normRole, teamOn, sstOnWeek, sstWeekKey, accessFromSP } from '../src/core/lists.js';

describe('Impact (bug GSite)', () => {
  it('« Non » en texte reste Non', () => {
    expect(entryToSP({ impact: 'Non' }).Impact).toBe('Non');
    expect(entryToSP({ impact: 'Oui' }).Impact).toBe('Oui');
    expect(entryToSP({ impact: true }).Impact).toBe('Oui');
    expect(entryToSP({ impact: '' }).Impact).toBe('Non');
    expect(toBool(' oui ')).toBe(true);
  });
});

describe('GS_Entries', () => {
  it('aller-retour sans perte de champ', () => {
    const e = { id: 'e1', dateDebut: '2026-12-09', dateFin: '2026-12-09', client: 'ESSEC', type: 'Astreinte', localisation: 'L', operations: 'O', actions: 'A', commentaire: 'C', impact: false, cri: '12', intervenant: 'I', lotTechnique: 'CVC', heureAppel: '22:00', heureArrivee: '22:30', heureDepart: '23:00', societe: 'S', lot: 'Lot', user: 'u@se3m.fr' };
    const back = entryFromSP('9', entryToSP(e));
    expect(back).toEqual({ ...e, spId: '9', avisRecu: '', lienAvis: '', nature: '' });
  });
  it('NaturePassage (Préventif / Correctif) : écrit seulement si la colonne existe', () => {
    expect(optionalEntryFields({ nature: 'Correctif' }, {})).toEqual({});
    expect(optionalEntryFields({ nature: 'Correctif' }, { NaturePassage: true })).toEqual({ NaturePassage: 'Correctif' });
    expect(entryFromSP('1', { NaturePassage: 'Préventif' }).nature).toBe('Préventif');
  });
  it('dates SharePoint ISO -> YYYY-MM-DD', () => {
    expect(entryFromSP('1', { DateDebut: '2026-12-09T00:00:00Z' }).dateDebut).toBe('2026-12-09');
  });
});

describe('rôles et accès', () => {
  it('normalise les rôles', () => {
    expect(normRole('Admin')).toBe('admin');
    expect(normRole('RS')).toBe('rs');
    expect(normRole('Responsable de site')).toBe('rs');
    expect(normRole('')).toBe('user');
  });
  it('GS_Access : JSON invalide toléré, email en minuscules', () => {
    const m = accessFromSP([{ fields: { Title: 'A@se3m.fr', ClientsJSON: '["X"]' } }, { fields: { Title: 'b@se3m.fr', ClientsJSON: '{oops' } }]);
    expect(m).toEqual({ 'a@se3m.fr': ['X'], 'b@se3m.fr': [] });
  });
});

describe('plannings (clés GSite)', () => {
  it('équipe du jour : « i_YYYY-M-D »', () => {
    const p = { employees: ['A', 'B'], cells: { '0_2026-12-9': '2', '1_2026-12-10': '5' } };
    expect(teamOn(p, new Date(2026, 11, 9))).toEqual([{ name: 'A', code: '2' }]);
  });
  it('semaine SST : année du lundi + n° ISO', () => {
    expect(sstWeekKey(new Date(2026, 11, 9))).toBe('2026_S50');
    expect(sstWeekKey(new Date(2027, 0, 1))).toBe('2026_S53'); // lundi 28/12/2026
    const p = { ssts: ['GE - SE3M'], cells: { '0_2026_S50': 'P' } };
    expect(sstOnWeek(p, new Date(2026, 11, 13))).toEqual([{ name: 'GE - SE3M', code: 'P' }]);
  });
});
