import { describe, it, expect } from 'vitest';
import { parseSocotec, splitLocElement, splitConstat } from '../src/cr/parse-socotec.js';
import { loadFixture } from './helpers/cr.js';

describe('Lecteur Socotec', () => {
  it('moyens de secours : 2 observations', () => {
    const r = parseSocotec(loadFixture('socotec-msi'));
    expect(r).toMatchObject({ org: 'Socotec', nomRapport: 'SCI BETA', typeControle: 'Sécurité Incendie en Exploitation', numRapport: '38840/26/9376', dateVisite: '2026-09-03', dateRapport: '2026-09-04', prochaineVisite: '2027-09-01', avisGeneral: 'Non satisfaisant' });
    expect(r.observations).toHaveLength(2);
    const [a, b] = r.observations;
    expect(a).toMatchObject({ n: 1, refObs: 'Socotec-38840/26/9376-01', localisation: 'Bâtiment BETA. / Niveau 0', dejaSignale: false });
    expect(a.pointVerifie).toBe('Extincteurs mobiles — INSTALLATION / Mise en oeuvre');
    expect(a.constat).toBe('Extincteur(s) non accroché(s).');
    expect(a.preconisation).toMatch(/^Accrocher .* 1,20 m du sol\.$/);
    expect(b.n).toBe(2);
    expect(b.constat).toMatch(/^Défaut de signalisation/);
    expect(b.preconisation).toBe("Assurer ou améliorer la signalisation de l' (des) appareil(s) non directement visible(s).");
  });
  it('observation coupée par un saut de page : texte recollé, en-têtes ignorés', () => {
    const L = loadFixture('socotec-msi');
    const i = L.findIndex((l) => l.includes('poignée de portage'));
    const cut = [...L.slice(0, i), '\f', '         Affaire n° : 1 / N° du rapport : 38840/26/9376', '         Nature de la mission : x', '         Lieu de vérification : SCI BETA   7/11', ...L.slice(i)];
    const r = parseSocotec(cut);
    expect(r.observations).toHaveLength(2);
    expect(r.observations[0].preconisation).toMatch(/hauteur de la poignée de portage/);
  });
  it('découpages', () => {
    expect(splitLocElement('Bât A / R+1    ESSAIS / Déclencheur')).toEqual(['Bât A / R+1', 'ESSAIS / Déclencheur']);
    expect(splitConstat('Sans préconisation')).toEqual(['Sans préconisation', '']);
  });
});
