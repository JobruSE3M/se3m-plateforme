/* Libellés des parts d'un camembert : choisis dans les réglages, le nom lu reste la clé (couleurs, clic). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/editor/index.html', import.meta.url), 'utf-8').replace(/\r\n/g, '\n');
const code = /function pieNames[\s\S]*?(?=function chartOpt\()/.exec(html)[0];
const { pieNames, pieLabels } = new Function('esc', code + 'return { pieNames, pieLabels }')((v) => String(v ?? ''));
const data = [['Eau – Bar', 5], ['Eau – Cuisine', 9], ['Eau – Hall', 1]];

describe('libellés des parts', () => {
  it('sans réglage : le nom lu ; répartition du RE : sans le préfixe commun', () => {
    expect(pieNames({}, data).get('Eau – Bar')).toBe('Eau – Bar');
    expect(pieNames({ sous: true }, data).get('Eau – Bar')).toBe('Bar');
  });
  it('libellé choisi pour une part et pour « Autres »', () => {
    const N = pieNames({ sous: true, colNames: { 'Eau – Bar': 'Cafétéria', Autres: 'Le reste' } }, data);
    expect([...N.values()]).toEqual(['Cafétéria', 'Cuisine', 'Hall', 'Le reste']);
  });
  it('réglages : une case par part visible, dans l’ordre du camembert', () => {
    const names = (h) => [...h.matchAll(/data-name="([^"]*)"/g)].map((m) => m[1]);
    expect(names(pieLabels({ data }))).toEqual(['Eau – Cuisine', 'Eau – Bar', 'Eau – Hall']);
    expect(names(pieLabels({ data, topN: 1 }))).toEqual(['Eau – Cuisine', 'Autres']);
    expect(pieLabels({ data, sous: true, colNames: { 'Eau – Bar': 'Cafétéria' } })).toContain('data-def="Bar" aria-label="Libellé de Eau – Bar" title="Eau – Bar" placeholder="Bar" value="Cafétéria"');
    expect(pieLabels({ data: [] })).toBe('');
  });
});
