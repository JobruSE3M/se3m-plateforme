import { describe, it, expect } from 'vitest';
import { proposeTree, series, balance, ownIds } from '../src/core/synoptic.js';
import { energyIndex, addMonths } from '../src/core/meters.js';

/* « Proposer l'arbre » sur des compteurs fictifs dont l'arbre est connu. Chaque cas est tiré 20 fois. */
const N = 24, TIRAGES = 20;
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mk = (base, season = 0) => Array.from({ length: N }, (_, i) => base * (0.75 + 0.5 * rnd()) * (1 + season * Math.cos((i * Math.PI) / 6)));
const kids = (shares, season) => Object.fromEntries(shares.map((s, i) => ['k' + i, mk(s, season)]));
const sum = (o) => Object.values(o)[0].map((_, i) => Object.values(o).reduce((t, v) => t + v[i], 0));
const site = (shares, { f = 1, extra = [], season = 0 } = {}) => {
  const k = kids(shares, season), o = { ...k, g: sum(k).map((v) => v * f) };
  extra.forEach((b, i) => { o['x' + i] = mk(b, season); });
  return o;
};
const propose = (o) => proposeTree(Object.keys(o).map((id) => ({ id, unit: 'm³' })), new Map(Object.entries(o)));
/* Compte les tirages : bon arbre, rien, arbre avec un intrus */
function tirer(gen, n) {
  const r = { bon: 0, rien: 0, intrus: 0, partiel: 0 };
  const want = Array.from({ length: n }, (_, i) => 'k' + i).join();
  for (let t = 1; t <= TIRAGES; t++) {
    seed = t * 7919 + 1;
    const p = propose(gen()).find((x) => x.parent === 'g');
    if (!p) { r.rien++; continue; }
    if (p.partial) r.partiel++;
    if (p.kids.some((k) => k[0] !== 'k')) r.intrus++;
    if ([...p.kids].sort((a, b) => a.slice(1) - b.slice(1)).join() === want) r.bon++;
  }
  return r;
}

describe('Proposer l\'arbre : tout est sous-compté', () => {
  const cas = [
    ['un petit sous-compteur (5 %) parmi d\'autres', () => site([60, 35, 5]), 3],
    ['12 sous-compteurs', () => site(Array(12).fill(8)), 12],
    ['un autre compteur de taille voisine, sans lien', () => site([60, 40], { extra: [70] }), 2],
    ['quatre sous-compteurs et six compteurs sans lien', () => site([25, 25, 25, 25], { extra: [10, 22, 34, 46, 58, 70] }), 4],
    ['consos saisonnières et compteurs sans lien', () => site([50, 30, 20], { season: 0.5, extra: [15, 40] }), 3],
    ['un saut d\'index sur un mois', () => { const o = site([60, 40]); o.k0[5] *= 20; return o; }, 2],
    ['un index qui recule sur un mois', () => { const o = site([60, 40]); o.k1[8] = -900; return o; }, 2],
    ['général relevé depuis 10 mois seulement', () => { const o = site([60, 40]); o.g = o.g.map((v, i) => (i < 14 ? null : v)); return o; }, 2],
  ];
  it.each(cas)('%s', (_, gen, n) => {
    const r = tirer(gen, n);
    expect(r.bon).toBeGreaterThanOrEqual(TIRAGES - 1);
    expect(r.intrus).toBe(0);
    expect(r.partiel).toBe(0);
  });
});

describe('Proposer l\'arbre : une part n\'est pas sous-comptée', () => {
  it.each([[1.08], [1.15], [1.3]])('général = %s × la somme : proposition partielle', (f) => {
    const r = tirer(() => site([60, 40], { f }), 2);
    expect(r.bon).toBeGreaterThanOrEqual(TIRAGES - 1);
    expect(r.partiel).toBe(r.bon);
  });
  it('annonce la part expliquée', () => {
    seed = 5; const p = propose(site([60, 40], { f: 1.25 }))[0];
    expect(p).toMatchObject({ parent: 'g', partial: true, share: 80 });
  });
  it('n\'ajoute pas un compteur sans lien pour combler le manque', () => {
    expect(tirer(() => site([60, 40], { f: 1.2, extra: [20, 12] }), 2).intrus).toBeLessThanOrEqual(1);
  });
});

describe('Proposer l\'arbre : ne rien inventer', () => {
  const faux = (n, season) => { let c = 0; for (let t = 1; t <= 40; t++) { seed = t * 104729 + 1; if (propose(Object.fromEntries(Array.from({ length: n }, (_, i) => ['m' + i, mk(10 + rnd() * 90, season)]))).length) c++; } return c; };
  it('8 compteurs sans lien', () => { expect(faux(8, 0)).toBeLessThanOrEqual(2); });
  it('8 compteurs sans lien qui suivent la même saison', () => { expect(faux(8, 0.6)).toBeLessThanOrEqual(2); });
  it.each([[0.1], [0.03]])('15 compteurs réguliers (± %s) sans lien : leurs sommes tombent juste par hasard', (v) => {
    let c = 0;
    for (let t = 1; t <= 20; t++) { seed = t * 104729 + 1; c += propose(Object.fromEntries(Array.from({ length: 15 }, (_, i) => { const b = 5 + rnd() * 100; return ['m' + i, Array.from({ length: N }, () => b * (1 - v + 2 * v * rnd()))]; }))).length; }
    expect(c).toBeLessThanOrEqual(2);
  });
  it('un compteur n\'a jamais deux généraux', () => {
    seed = 11; const o = site([50, 30, 20]); o.t = o.g.map((v) => v * 1.01);
    const all = propose(o).flatMap((p) => p.kids);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('Général dont on saisit la conso sans index', () => {
  const meters = [{ id: 'g', unit: 'm³', isGeneral: true, linkedMeters: [], isCalculated: false }, { id: 'a', unit: 'm³' }, { id: 'b', unit: 'm³' }];
  const readings = [], generalConsumptions = [];
  seed = 3; let ia = 0, ib = 0;
  for (let i = 0; i <= N; i++) {
    const p = addMonths('2024-11-01', i), a = Math.round(50 + rnd() * 20), b = Math.round(30 + rnd() * 20);
    readings.push({ meterId: 'a', period: p, indexValue: ia }, { meterId: 'b', period: p, indexValue: ib });
    ia += a; ib += b;
    generalConsumptions.push({ meterId: 'g', period: addMonths(p, 1), consumptionValue: a + b });
  }
  const X = energyIndex({ meters, readings, generalConsumptions });
  it('sa conso saisie sert à proposer l\'arbre', () => {
    expect(proposeTree(meters, series(X, meters, '2026-10-01', 24).S)[0]).toMatchObject({ parent: 'g', partial: false });
  });
  it('sa conso saisie sert au bilan, et il compte comme relevé', () => {
    expect(balance(X, meters[0], meters.slice(1), '2026-05-01', true)).toMatchObject({ state: 'ok', pct: 100 });
    expect(ownIds(readings, generalConsumptions).has('g')).toBe(true);
  });
});
