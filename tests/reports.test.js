import { describe, it, expect } from 'vitest';
import { proposeReports, buildingsOf, shortSite } from '../src/core/reports.js';

describe('lot 5 : propositions de rapports', () => {
  const meters = [{ clientId: 'CAMPUS ESSEC - 9516', name: 'ALEGESSEC – Résidence des Linandes – Compteur Eau' }, { clientId: 'CAMPUS ESSEC - 9516', name: 'TGBT principal' }];
  const entries = [1, 2, 3].map((i) => ({ client: 'CAMPUS ESSEC - 9516', localisation: `ALGESSEC – Local ${i}` }));
  it('bâtiments = compteurs + préfixes de localisation', () => {
    expect(shortSite('CAMPUS ESSEC - 9516')).toBe('CAMPUS ESSEC');
    expect(buildingsOf('CAMPUS ESSEC - 9516', meters, entries)).toEqual(['ALEGESSEC', 'ALGESSEC']);
  });
  it('ESSEC = RM ESSEC + RM ALEGESSEC + RE ESSEC + RE ALEGESSEC, le rapport existant est reconnu', () => {
    const { list, others } = proposeReports('CAMPUS ESSEC - 9516', ['ESSEC – Rapport mensuel', 'eria – Rapport mensuel', 'ESSEC – vieux test'], ['ALEGESSEC']);
    expect(list.map((p) => `${p.type} ${p.label} ${p.exists ? 'existe' : 'à créer'}`)).toEqual(['RM ESSEC existe', 'RM ALEGESSEC à créer', 'RE ESSEC à créer', 'RE ALEGESSEC à créer']);
    expect(list[1]).toMatchObject({ name: 'ALEGESSEC – Rapport mensuel', from: 'ESSEC – Rapport mensuel' });
    expect(others).toEqual(['ESSEC – vieux test']);
  });
});

import { freeName, nameError, renamePlan } from '../src/core/reports.js';
describe('nouveau rapport et renommage', () => {
  it('freeName : le nom libre, sinon (2), (3)…', () => {
    expect(freeName('X – Rapport mensuel', ['Autre'])).toBe('X – Rapport mensuel');
    expect(freeName('X – Rapport mensuel', ['x – rapport mensuel'])).toBe('X – Rapport mensuel (2)');
    expect(freeName('X – RM', ['X – RM', 'X – RM (2)'])).toBe('X – RM (3)');
  });
  it('nameError : vide, réservé, déjà pris ; le nom actuel (même casse changée) reste permis', () => {
    expect(nameError('  ', 'A', [])).toMatch(/vide/);
    expect(nameError('A§2', 'A', [])).toMatch(/réservés/);
    expect(nameError('B', 'A', ['A', 'b'])).toMatch(/déjà/);
    expect(nameError('a', 'A', ['A', 'B'])).toBe('');
    expect(nameError('C', 'A', ['A', 'B'])).toBe('');
  });
  it('renamePlan : le rapport et ses morceaux, pas les autres', () => {
    const rows = [{ id: 1, t: 'A' }, { id: 2, t: 'A§2' }, { id: 3, t: 'AB' }, { id: 4, t: 'tpl§A' }];
    expect(renamePlan(rows, 'A', 'Z')).toEqual([{ id: 1, from: 'A', to: 'Z' }, { id: 2, from: 'A§2', to: 'Z§2' }]);
  });
});
