import { describe, it, expect } from 'vitest';
import { buildAttestationHtml, dateLongueFr } from '../src/cr/attestation.js';

const rapport = { numRapport: '7947388_7_6_1_rapport_IR_IR_01', dateVisite: '2025-03-13', typeControle: 'Thermographie infrarouge' };
const obs = [
  { id: 'a', refObs: 'BV-1', constat: 'THERMOGRAPHIE IR (Q19) – Vérification partielle <b>x</b>', typeControle: 'Thermographie infrarouge', statut: 'Levé' },
  { id: 'b', refObs: 'BV-2', constat: 'Équipements non examinés', typeControle: '', statut: 'Levé' },
];

describe('Attestation de levée de réserve', () => {
  it('date en français', () => {
    expect(dateLongueFr('2026-12-15')).toBe('15 décembre 2026');
    expect(dateLongueFr('')).toBe('');
  });

  it('reprend la structure de l\'attestation type', () => {
    const html = buildAttestationHtml({ rapport, observations: obs, signataire: { nom: 'Alexandre CAULLET', fonction: 'RA', image: 'data:image/png;base64,AAA' }, date: '2026-12-15' });
    expect(html).toContain('A PUTEAUX, le 15 décembre 2026');
    expect(html).toContain('Suivant Référence du rapport 7947388_7_6_1_rapport_IR_IR_01');
    expect(html).toContain('date du 13/03/2025');
    expect(html).toContain('atteste sur l\'honneur que les réserves suivantes ont été levées');
    expect(html).toContain('<img class="sig" src="data:image/png;base64,AAA"');
    expect(html).toContain('TVA FR29794217414');
  });

  it('échappe le contenu des réserves', () => {
    const html = buildAttestationHtml({ rapport, observations: obs, signataire: { nom: 'X' }, date: '2026-12-15' });
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('sans signature : pas d\'image, le type retombe sur le rapport', () => {
    const html = buildAttestationHtml({ rapport, observations: obs, signataire: { nom: 'X' }, date: '2026-12-15' });
    expect(html).not.toContain('<img class="sig"');
    expect(html).toContain('<td class="t">Thermographie infrarouge</td>');
  });
});
