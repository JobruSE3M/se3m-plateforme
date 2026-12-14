import { describe, it, expect } from 'vitest';
import { matchObs, similarity, resolveSite } from '../src/cr/match.js';

const ctx = { client: 'S', typeControle: 'Moyens de secours' };
const prev = (x) => ({ client: 'S', typeControle: 'Moyens de secours', statut: 'Ouvert', refObs: 'Socotec-OLD-01', localisation: 'Bâtiment A / Niveau 0', constat: 'Extincteur(s) non accroché(s).', ...x });

describe('Rapprochement', () => {
  it('même code BV -> code', () => {
    const p = { refObs: 'JS/1/0', client: 'S', typeControle: 'Gaz', statut: 'Ouvert' };
    expect(matchObs({ codeObs: 'JS/1/0', refObs: 'JS/1/0' }, { client: 'S', typeControle: 'Gaz' }, [p])).toMatchObject({ kind: 'code', candidate: p });
  });
  it('texte et localisation identiques -> sûr', () => {
    expect(matchObs({ refObs: 'N', constat: 'Extincteur(s) non accroché(s).', localisation: 'Bâtiment A / Niveau 0' }, ctx, [prev()]).kind).toBe('sur');
  });
  it('texte reformulé -> sûr ou doute, jamais aucun', () => {
    const r = matchObs({ refObs: 'N', constat: 'Extincteurs non accrochés', localisation: 'Bâtiment A / Niveau 0' }, ctx, [prev()]);
    expect(['sur', 'doute']).toContain(r.kind);
  });
  it('autre type, obs levée, texte différent -> aucun', () => {
    const o = { refObs: 'N', constat: 'Extincteur(s) non accroché(s).', localisation: 'Bâtiment A / Niveau 0' };
    expect(matchObs(o, { ...ctx, typeControle: 'SSI' }, [prev()]).kind).toBe('aucun');
    expect(matchObs(o, ctx, [prev({ statut: 'Levé' })]).kind).toBe('aucun');
    expect(matchObs({ ...o, constat: 'Plan d\'évacuation absent au R+3', localisation: 'R+3' }, ctx, [prev()]).kind).toBe('aucun');
  });
  it('similarité bornée', () => {
    expect(similarity('porte coupe feu', 'Porte coupe-feu')).toBe(1);
    expect(similarity('', 'extincteur')).toBe(0);
  });
  it('correspondance des sites insensible à la casse, aux accents et à la ponctuation', () => {
    expect(resolveSite('SCI  Paix - LLG9', { 'sci paix llg9': 'Votre site' })).toBe('Votre site');
    expect(resolveSite('Inconnu', {})).toBeNull();
  });
});
