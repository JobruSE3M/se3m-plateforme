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
