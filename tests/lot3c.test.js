import { describe, it, expect } from 'vitest';
import { detectKind, toSpRows, diffRows, resolveColumns } from '../src/core/gmao.js';
import { convertHist, guessMap, toDate, toTime } from '../src/core/import-hist.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';

describe('Envoi GMAO', () => {
  const rec = (o) => ({ 'Id document': 'D1', Numéro: 'N1', Objet: 'Remplacement', Statut: 'Envoyé', 'Montant HT': 100, Site: 'ESSEC', 'Type devis': null, ...o });
  it('reconnaît le type par ses colonnes', () => {
    expect(detectKind(Object.keys(rec({})))).toBe('devis');
    expect(detectKind(['id', 'Catégorie de motif', 'Créé le'])).toBe('di');
    expect(detectKind(['foo'])).toBe(null);
  });
  it('durées au format heure -> heures ; dates Excel -> ISO', () => {
    const { rows } = toSpRows('di', [{ id: 7, 'Catégorie de motif': 'X', 'Créé le': { __d: 46000.5 }, 'Temps observé (intervention, hh:mm)': { __h: 1.5 } }]);
    expect(rows[0].Title).toBe('7');
    expect(rows[0].TempsObserveIntervention).toBe(1.5);
    const r2 = toSpRows('di', [{ id: 8, "Durée d'intervention effective (hh:mm)": 0.0625, 'Temps alloué (différé, en heures)': 1 }]).rows[0];
    expect(r2.DureeInterventionEffective).toBe(1.5); /* export NouvelAtrium au format durée lu sans format : fraction de jour */
    expect(r2.TempsAlloueDiffere).toBe(1);
    expect(rows[0].CreeLe).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });
  it('création / mise à jour des seuls champs changés / identique ; Type devis jamais écrasé', () => {
    const { rows } = toSpRows('devis', [rec({}), rec({ 'Id document': 'D2', Statut: 'Accepté' }), rec({ 'Id document': 'D3' })]);
    const existing = [
      { id: '10', fields: { Title: 'D2', Numero: 'N1', Objet: 'Remplacement', Statut: 'Envoyé', MontantHT: 100, Site: 'ESSEC', Typedevis: 'Confort' } },
      { id: '11', fields: { Title: 'D3', Numero: 'N1', Objet: 'Remplacement', Statut: 'Envoyé', MontantHT: 100, Site: 'ESSEC', Typedevis: 'Sécurité' } },
    ];
    const d = diffRows('devis', rows, existing);
    expect(d.creates.map((x) => x.key)).toEqual(['D1']);
    expect(d.updates).toEqual([{ key: 'D2', id: '10', fields: { Statut: 'Accepté' } }]);
    expect(d.same).toBe(1);
  });
  it('colonnes : nom interne ou nom affiché', () => {
    const { internal, missing } = resolveColumns('devis', [{ name: 'Numero' }, { name: 'field_3', displayName: 'Objet' }, { name: 'x', displayName: 'Montant HT' }]);
    expect(internal.Objet).toBe('field_3');
    expect(internal.MontantHT).toBe('x');
    expect(missing).toContain('Statut');
  });
  it('envoi fermé tant que WRITES.gmao est faux', async () => {
    const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [], GS_Entries: [], GS_Devis: [] } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, sleep: async () => {}, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: [], gmao: false });
    await s.boot();
    const plan = await s.gmaoPrepare('devis', toSpRows('devis', [rec({})]).rows);
    expect(plan.creates).toHaveLength(1);
    await expect(s.gmaoApply(plan)).rejects.toThrow();
    expect(fake.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
    const s2 = createStore(g, 'joe@se3m.fr', { enabled: true, sites: [], gmao: true });
    await s2.boot();
    const r = await s2.gmaoApply(await s2.gmaoPrepare('devis', toSpRows('devis', [rec({})]).rows));
    expect(r.ok).toBe(1);
  });
});

describe('Import historique', () => {
  it('dates et heures FR', () => {
    expect(toDate('05/03/2024')).toBe('2024-03-05');
    expect(toTime('8h30')).toBe('08:30');
  });
  it('conversion, doublons fichier et SharePoint', () => {
    const cols = ['Date', 'Site', 'Opérations', 'Type'];
    const S = { cols, hdr: 0, rows: [['05/03/2024', 'ESSEC', 'Fuite', 'FM'], ['05/03/2024', 'ESSEC', 'Fuite', 'FM'], ['06/03/2024', 'Essec', 'Coupure', 'Info'], [null, 'ESSEC', 'x', 'FM']], ...guessMap(cols) };
    const o = convertHist(S, { clients: ['ESSEC'], existing: [] });
    expect(o.ok).toHaveLength(2);
    expect(o.dupFile).toBe(1);
    expect(o.bad).toHaveLength(1);
    expect(o.ok[1].Client).toBe('ESSEC');
    expect(o.ok[1].EntryType).toBe('Information');
    const again = convertHist(S, { clients: ['ESSEC'], existing: o.ok });
    expect(again.ok).toHaveLength(0);
    expect(again.dupSp).toBe(2);
  });
});

import { convertHist as _conv } from '../src/core/import-hist.js';
describe('bâtiment par valeur client', () => {
  it('ajoute le bâtiment à la localisation des lignes du client', () => {
    const S = { cols: ['Date', 'Client', 'Localisation', 'Opérations'], rows: [['2026-01-05', 'ALGESSEC', '', 'A'], ['2026-01-06', 'ALGESSEC', 'Local CTA', 'B'], ['2026-01-07', 'ESSEC', 'Hall', 'C']], hdr: 0,
      map: { Date: 'DateDebut', Client: 'Client', Localisation: 'Localisation', 'Opérations': 'Operations' }, defType: 'Fait marquant', defClient: '', copyEnd: true, valType: {}, valClient: { ALGESSEC: 'CAMPUS ESSEC - 9516', ESSEC: 'CAMPUS ESSEC - 9516' }, valBat: { ALGESSEC: 'ALGESSEC' } };
    const o = _conv(S, { clients: ['CAMPUS ESSEC - 9516'], existing: [] });
    expect(o.ok.map((r) => r.Localisation)).toEqual(['ALGESSEC', 'ALGESSEC – Local CTA', 'Hall']);
    expect(o.ok.every((r) => r.Client === 'CAMPUS ESSEC - 9516')).toBe(true);
  });
});

describe('colonne Secteur / Bâtiment', () => {
  it('colle le secteur devant la localisation de la ligne', () => {
    const S = { cols: ["Date d'appel", 'Localisation', 'Symptôme', 'Secteur'], rows: [['2021-01-23', 'Hazay', 'Pb serrurerie L107', 'ALEGESSEC'], ['2021-01-24', '', 'Fuite', 'ALEGESSEC'], ['2021-01-25', 'Hall', 'Porte', '']], hdr: 0,
      map: { "Date d'appel": 'DateDebut', Localisation: 'Localisation', 'Symptôme': 'Operations', Secteur: '_Batiment' }, defType: 'Astreinte', defClient: 'CAMPUS ESSEC - 9516', copyEnd: true, valType: {}, valClient: {}, valBat: {} };
    const o = _conv(S, { clients: ['CAMPUS ESSEC - 9516'], existing: [] });
    expect(o.ok.map((r) => r.Localisation)).toEqual(['ALEGESSEC – Hazay', 'ALEGESSEC', 'Hall']);
    expect(o.ok.some((r) => '_Batiment' in r)).toBe(false);
  });
});

describe('compléter la localisation des lignes déjà importées', () => {
  it('propose seulement vide ou contenu, jamais écraser', () => {
    const base = { cols: ['Date', 'Localisation', 'Symptôme', 'Secteur'], hdr: 0, map: { Date: 'DateDebut', Localisation: 'Localisation', 'Symptôme': 'Operations', Secteur: '_Batiment' }, defType: 'Astreinte', defClient: 'C', copyEnd: true, valType: {}, valClient: {}, valBat: {} };
    const rows = [['2021-01-23', 'Hazay', 'A', 'ALEGESSEC'], ['2021-01-24', '', 'B', 'ALEGESSEC'], ['2021-01-25', 'Hall', 'C', 'ALEGESSEC']];
    const first = _conv({ ...base, rows, map: { ...base.map, Secteur: '' } }, { clients: ['C'], existing: [] });
    const existing = first.ok.map((r, i) => ({ ...r, spId: 's' + i }));
    existing[2].Localisation = 'Toiture'; // modifiée à la main entre-temps
    const o = _conv({ ...base, rows }, { clients: ['C'], existing });
    expect(o.ok).toHaveLength(0);
    expect(o.upd.map((u) => [u.spId, u.from, u.to])).toEqual([['s0', 'Hazay', 'ALEGESSEC – Hazay'], ['s1', '', 'ALEGESSEC']]);
    expect(o.locDiff).toBe(1);
  });
});

import { validateEntry } from '../src/core/lists.js';
describe('champs obligatoires par type', () => {
  const base = { client: 'S', dateDebut: '2026-12-01', operations: 'x' };
  it('astreinte : heures, intervenant, lot, compte-rendu, localisation', () => {
    const e = validateEntry({ ...base, type: 'Astreinte' });
    expect(Object.keys(e).sort()).toEqual(['actions', 'heureAppel', 'heureArrivee', 'heureDepart', 'intervenant', 'localisation', 'lotTechnique'].sort());
  });
  it('SST : société et lot ; FM : localisation', () => {
    expect(Object.keys(validateEntry({ ...base, type: 'Sous-traitant' })).sort()).toEqual(['lot', 'societe']);
    expect(Object.keys(validateEntry({ ...base, type: 'Fait marquant', impact: 'Non' }))).toEqual(['localisation']);
    expect(validateEntry({ ...base, type: 'Information' })).toEqual({});
  });
  it("fiche de l'Historique : non strict", () => expect(validateEntry({ ...base, type: 'Astreinte' }, false)).toEqual({}));
});
