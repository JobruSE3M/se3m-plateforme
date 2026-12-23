import { describe, it, expect } from 'vitest';
import { proposeTree, fitError, buildTree, balance, layTree, hangTree } from '../src/core/synoptic.js';
import { energyIndex } from '../src/core/meters.js';

const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
describe('synoptique (4e)', () => {
  const r = rnd(7);
  const A = Array.from({ length: 12 }, () => 100 + r() * 50), B = Array.from({ length: 12 }, () => 40 + r() * 30);
  const C = Array.from({ length: 12 }, () => 60 + r() * 60), D = Array.from({ length: 12 }, () => 10 + r() * 10);
  const G = A.map((v, i) => v + B[i] + r() * 2);           // général = A + B (+ bruit < 1 %)
  const T = G.map((v, i) => v + C[i]);                      // tête = G + C
  const ms = ['g', 'a', 'b', 'c', 'd', 't'].map((id) => ({ id, unit: 'kWh' }));
  const S = new Map([['g', G], ['a', A], ['b', B], ['c', C], ['d', D], ['t', T]]);
  it('retrouve G = A + B puis T = G + C, ignore D', () => {
    const P = proposeTree(ms, S);
    const got = Object.fromEntries(P.map((p) => [p.parent, [...p.kids].sort()]));
    expect(got.g).toEqual(['a', 'b']);
    expect(got.t).toEqual(['c', 'g']);
    expect(P.some((p) => p.kids.includes('d'))).toBe(false);
  });
  it('ne propose rien sur du bruit pur', () => {
    const r2 = rnd(3); const N = new Map(['p', 'q', 'r', 's'].map((k) => [k, Array.from({ length: 12 }, () => 50 + r2() * 50)]));
    expect(proposeTree(['p', 'q', 'r', 's'].map((id) => ({ id, unit: 'kWh' })), N)).toEqual([]);
  });
  it('unités différentes jamais mélangées, fitError exige 3 mois', () => {
    expect(proposeTree([{ id: 'g', unit: 'kWh' }, { id: 'a', unit: 'kVArh' }, { id: 'b', unit: 'kVArh' }], S)).toEqual([]);
    expect(fitError([10, 10], [[5, 5], [5, 5]])).toBe(null);
  });
  it('arbre et bilan', () => {
    const meters = [{ id: 'g', isGeneral: true, linkedMeters: ['a'], isCalculated: false }, { id: 'a' }, { id: 'z' }];
    const T = buildTree(meters, new Map([['g', ['a']]]));
    expect(T.roots.map((n) => [n.m.id, n.kids.map((k) => k.m.id)])).toEqual([['g', ['a']]]);
    expect(T.loose.map((m) => m.id)).toEqual(['z']);
    const X = energyIndex({ meters, readings: [{ meterId: 'g', period: '2026-01-01', indexValue: 0 }, { meterId: 'g', period: '2026-02-01', indexValue: 100 }, { meterId: 'a', period: '2026-01-01', indexValue: 0 }, { meterId: 'a', period: '2026-02-01', indexValue: 80 }] });
    expect(balance(X, meters[0], [meters[1]], '2026-01-01', true)).toMatchObject({ own: 100, sum: 80, pct: 80, state: 'under' });
  });
});

describe('disposition de haut en bas', () => {
  const N = (id, kids = []) => ({ m: { id }, kids });
  const H = (id) => 80 + (id.length % 3) * 30;
  const check = (roots, o = {}, lay = layTree) => {
    const r = lay(roots, { W: 200, heightOf: H, ...o }), b = [...r.at].map(([id, p]) => ({ id, ...p, h: H(id) }));
    b.forEach((p, i) => { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x + 200).toBeLessThanOrEqual(r.width); expect(p.y + p.h).toBeLessThanOrEqual(r.height);
      b.slice(i + 1).forEach((q) => expect(p.x + 200 <= q.x || q.x + 200 <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, p.id + ' / ' + q.id).toBe(true)); });
    r.links.forEach((l) => expect(r.at.get(l.to).y).toBeGreaterThanOrEqual(r.at.get(l.from).y + H(l.from)));
    return r;
  };
  it('sous-compteurs côte à côte sous leur général', () => {
    const { at, links } = check([N('g', [N('a'), N('b')])]);
    expect(at.get('a').y).toBe(at.get('b').y); expect(at.get('a').x).toBeLessThan(at.get('b').x); expect(links).toHaveLength(2);
  });
  it('beaucoup de sous-compteurs : 4 colonnes, aucun oublié, aucune carte recouverte', () => {
    const { at, links, width } = check([N('g', [N('sub', [N('s1'), N('s22')]), ...Array.from({ length: 19 }, (_, i) => N('k' + '0'.repeat(i % 3) + i))])]);
    expect(at.size).toBe(23); expect(links).toHaveLength(22); expect(width).toBeLessThan(1500);
  });
  it('disposition compacte : trois niveaux sans carte recouverte, même un peu serrée', () => {
    const tree = () => [N('g', [N('a', [N('a1'), N('a22', [N('a3')])]), N('b'), N('c', [N('c1')])]), N('hh', [N('d'), N('e', [N('e1'), N('e2')])]), N('seul')];
    for (const maxH of [100, 300, 600, 2000]) for (const maxW of [0, 700, Infinity]) { const { at, links } = check(tree(), { maxH, maxW }, hangTree); expect(at.size).toBe(14); expect(links).toHaveLength(11); }
  });
  it('plusieurs arbres : passage à la ligne au-delà de la largeur', () => {
    const { at } = check([N('g', [N('a'), N('b')]), N('hh', [N('c'), N('d')])], { maxW: 600 });
    expect(at.get('hh').y).toBeGreaterThan(at.get('a').y);
  });
});
