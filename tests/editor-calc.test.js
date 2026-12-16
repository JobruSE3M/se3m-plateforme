/* Calculs des blocs de l'éditeur : filtrage au clic, seuils, séries, tableaux regroupés, jauge, fichiers importés. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
const SITE = 'ESSEC - 9516';

function open() {
  const window = { parent: { SE3M_HOST: { site: SITE } }, StudioAPI: async () => [] };
  new Function('window', 'location', 'document', src)(window, { search: '' }, { head: { insertAdjacentHTML() {} } });
  const L = window.LIVE;
  const d = (m, day) => new Date(2026, m, day);
  L.DATA.GS_Devis = [
    { 'Numéro': 'A', Objet: 'a', Statut: 'Lu', Date: d(0, 5), 'Montant HT': 100, 'Type devis': 'Confort', Client: 'X' },
    { 'Numéro': 'B', Objet: 'b', Statut: 'Lu', Date: d(1, 5), 'Montant HT': 50, 'Type devis': 'Sécurité', Client: 'X' },
    { 'Numéro': 'C', Objet: 'c', Statut: 'Annulé', Date: d(1, 9), 'Montant HT': 25, 'Type devis': 'Confort', Client: 'Y' },
  ];
  return L;
}
const chart = (o) => ({ id: 'g', type: 'chart', kind: 'bar', src: 'GS_Devis', range: 'all', xcol: 'Statut', series: [{ name: 'Nombre' }], ...o });

describe('filtrage au clic', () => {
  it('la sélection donne la part concernée des graphiques, lignes des tableaux et chiffres clés', () => {
    const L = open(), sel = { src: 'GS_Devis', from: 'autre', pred: L.pred('Type devis', ['Confort']) };
    const g = chart(); L.fill(g, 'all', [], sel);
    expect([g.x, g.series[0].data, g.series[0].hl]).toEqual([['Lu', 'Annulé'], [2, 1], [1, 1]]);
    const t = { type: 'table', src: 'GS_Devis', range: 'all', cols: ['Numéro'] }; L.fill(t, 'all', [], sel);
    expect(t.rows.map((r, i) => r[0] + (t.marks[i] ? '+' : '-'))).toEqual(['C+', 'B-', 'A+']);
    const k = { type: 'kpi', src: 'GS_Devis', range: 'all', agg: 'sum', col: 'Montant HT' }; L.fill(k, 'all', [], sel);
    expect([k.value, k.selected]).toEqual(['125', true]);
  });
  it('le graphique cliqué et les autres sources ne changent pas', () => {
    const L = open(), g = chart();
    L.fill(g, 'all', [], { src: 'GS_Devis', from: 'g', pred: () => false });
    expect([g.series[0].data, g.series[0].hl]).toEqual([[2, 1], undefined]);
    L.fill(g, 'all', [], { src: 'GS_Entries', from: 'z', pred: () => false });
    expect(g.series[0].hl).toBeUndefined();
  });
});

describe('séries, seuils, jauge', () => {
  it('séries libres : colonne, agrégat, cumul', () => {
    const L = open(), g = chart({ xcol: 'Date (mois)', range: 'all', series: [{ name: 'Montant', col: 'Montant HT', agg: 'sum' }, { name: 'Cumul', col: 'Montant HT', agg: 'sum', cum: true }] });
    L.fill(g, 'all', []);
    expect([g.keys, g.series[0].data, g.series[1].data]).toEqual([['2026-01', '2026-02'], [100, 75], [100, 175]]);
  });
  it('la première règle qui correspond donne la couleur', () => {
    const L = open(), rules = [{ op: '<', v: 80, color: 'r' }, { op: 'between', v: 80, v2: 90, color: 'o' }, { op: '>', v: 90, color: 'v' }];
    expect([50, 85, 95, 90].map((v) => L.ruleColor(rules, v))).toEqual(['r', 'o', 'v', 'o']);
    expect(L.ruleColor(undefined, 5)).toBe('');
  });
  it('jauge : une valeur agrégée', () => {
    const L = open(), g = chart({ kind: 'gauge', val: 'Montant HT', agg: 'sum' });
    L.fill(g, 'all', []);
    expect(g.gval).toBe(175);
  });
});

describe('tableaux', () => {
  it('regroupe, agrège, compte et trie', () => {
    const L = open(), t = { type: 'table', src: 'GS_Devis', range: 'all', cols: ['Statut', 'Montant HT'], groupBy: 'Statut', addCount: true, sortCol: 'Montant HT', sortDir: 'asc' };
    L.fill(t, 'all', []);
    expect([t.outCols, t.rows]).toEqual([['Statut', 'Montant HT', 'Nombre'], [['Annulé', '25', '1'], ['Lu', '150', '2']]]);
  });
  it('rien de calculé n\'est enregistré, la saisie libre l\'est', () => {
    const L = open(), t = { type: 'table', src: 'GS_Devis', range: 'all', cols: ['Numéro'] }, m = { type: 'table', mode: 'manual', cells: [['a']] };
    L.fill(t, 'all', []);
    const saved = L.strip({ pages: [{ blocks: [t, m] }] }).pages[0].blocks;
    expect(Object.keys(saved[0]).sort()).toEqual(['cols', 'range', 'src', 'type']);
    expect(saved[1].cells).toEqual([['a']]);
  });
});

describe('fichiers importés et réglages du rapport', () => {
  it('un fichier devient une source, relue depuis la config enregistrée', () => {
    const L = open();
    const file = L.parseSheet([['Lot', 'Jour', 'Coût'], ['CVC', new Date(2026, 1, 3), 10], ['CFO', new Date(2026, 1, 4), 5], [null, null, null]]);
    L.addFile('Fichier : couts', JSON.parse(JSON.stringify(file)));
    expect(L.colsOf('Fichier : couts')).toEqual(['Lot', 'Jour', 'Coût']);
    const k = { type: 'kpi', src: 'Fichier : couts', range: 'all', agg: 'sum', col: 'Coût' }; L.fill(k, 'all', []);
    expect(k.value).toBe('15');
    expect(L.DATA['Fichier : couts'][0].Jour).toBeInstanceOf(Date);
  });
  it('format de colonne choisi : appliqué au tableau', () => {
    const L = open();
    L.opts.formats = { GS_Devis: { 'Montant HT': 'eur' } };
    const t = { type: 'table', src: 'GS_Devis', range: 'all', cols: ['Montant HT'], max: 1 }; L.fill(t, 'all', []);
    expect(t.rows[0]).toEqual(['25 €']);
  });
  it('début du cumul et date de référence figée', () => {
    const L = open();
    L.setOptions({ refDate: '2026-03-15', cumStart: 1 });
    expect(L.PER.prev[1]).toBe('février 2026');
    const k = { type: 'kpi', src: 'GS_Devis', range: 'cumul' }; L.fill(k, 'prev', []);
    expect([k.value, L.cumulTxt('prev')]).toEqual(['2', '01/02/2026 → 28/02/2026']);
  });
});
