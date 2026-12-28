// @vitest-environment jsdom
/* Consommations : voir un seul compteur ; Chaud et Froid séparés dès que tout est précisé. */
import { describe, it, expect } from 'vitest';
import { conso } from '../src/views/conso.js';
import { guessFluide } from '../src/core/meter-import.js';

let n = 0;
const m = (id, energyType, o = {}) => ({ id, name: 'Compteur ' + id, clientId: 'S', energyType, unit: 'MWh', isGeneral: false, linkedMeters: [], fluide: '', ...o });
const idx = (id, step) => Array.from({ length: 24 }, (_, i) => ({ id: id + i, meterId: id, period: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`, indexValue: i * step + (i > 11 ? (i - 11) * step : 0) }));
async function page(meters, readings) {
  document.body.innerHTML = '<div id="v"></div>';
  const el = document.getElementById('v'), st = { site: 'S', meters: meters.map((x) => ({ ...x, clientId: 'S' + n })), readings, generalConsumptions: [] };
  st.site = 'S' + n++; // site neuf : la page oublie les choix du test précédent
  await conso({ store: { load: async () => {}, canWrite: () => ({ ok: false }) }, st, el, setSp() {}, isCurrent: () => true, toast() {} });
  const kpi = () => el.querySelector('.kpi b').textContent;
  return { el, kpi, tabs: () => [...el.querySelectorAll('[data-en]')].map((b) => b.textContent), rows: () => [...el.querySelectorAll('tbody tr')].map((r) => r.dataset.c), choose: (v) => { const s = el.querySelector('#cC'); s.value = v; s.onchange({ target: s }); } };
}
const three = () => [m('g', 'EAU FROIDE', { isGeneral: true, isCalculated: false, linkedMeters: ['a'] }), m('a', 'EAU FROIDE'), m('b', 'EAU FROIDE')];
const R = () => [...idx('g', 10), ...idx('a', 4), ...idx('b', 3)];

describe('un seul compteur', () => {
  it('chiffres, graphique et tableau de ce compteur, puis retour à tous', async () => {
    const p = await page(three(), R());
    expect(p.kpi()).toBe('26 MWh'); // g + b, a est déjà dans g
    p.choose('a');
    expect(p.kpi()).toBe('8 MWh');
    expect(p.el.querySelector('.kpi .v').textContent).toContain('+100 %');
    expect(p.rows()).toEqual(['a']);
    expect(p.el.textContent).toContain('12 derniers mois · Compteur a');
    p.el.querySelector('[data-c="a"]').onclick();
    expect(p.kpi()).toBe('26 MWh');
  });
  it('un général : lui puis ses sous-compteurs, avec la part sous-comptée', async () => {
    const p = await page(three(), R()); p.choose('g');
    expect(p.rows()).toEqual(['g', 'a']);
    expect(p.el.textContent).toContain('40 %');
  });
  it('mois sans relevé : tiret, pas de comparaison', async () => {
    const p = await page(three(), R().filter((r) => !(r.meterId === 'a' && r.period === '2026-12-01'))); p.choose('a');
    expect(p.kpi()).toBe('—');
    expect(p.el.textContent).toContain('Relevés incomplets');
  });
});

describe('chaud et froid', () => {
  const CF = 'CHALEUR/FROID', r = () => [...idx('a', 4), ...idx('b', 3)];
  it('plancher chauffant : proposé en Chaud', () => { expect(guessFluide('Compteur plancher chauffant bât. B (MWh)')).toBe('Chaud'); });
  it('rien de précisé : un seul onglet, avec le bouton à utiliser', async () => {
    const p = await page([m('a', CF), m('b', CF)], r());
    expect(p.tabs()).toEqual(['Chaud / froid']);
    expect(p.el.textContent).toContain('2 compteurs à préciser');
  });
  it('tout précisé : un onglet Chaud et un onglet Froid, plus d’ensemble', async () => {
    const p = await page([m('a', CF, { fluide: 'Chaud' }), m('b', CF, { fluide: 'Froid' })], r());
    expect(p.tabs()).toEqual(['Chaud', 'Froid']);
    expect(p.kpi()).toBe('8 MWh');
    expect(p.el.textContent).not.toContain('à préciser');
  });
  it('en partie précisé : l’ensemble reste, avec les deux graphes', async () => {
    const p = await page([m('a', CF, { fluide: 'Chaud' }), m('b', CF)], r());
    expect(p.tabs()).toEqual(['Chaud / froid', 'Chaud']);
    p.el.querySelector('[data-en="CHALEUR/FROID"]').onclick();
    expect(p.el.textContent).toContain('1 compteur à préciser');
  });
});
