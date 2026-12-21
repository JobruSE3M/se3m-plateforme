// @vitest-environment jsdom
/* Audit du 21/12 : données fausses ou perdues (contrôles non lus, site changé, planning, consommations, messages). */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { parseReport } from '../src/cr/parse.js';
import { etatRapport } from '../src/cr/model.js';
import { crImport } from '../src/views/cr-import.js';
import { newEvent, prefillEvent } from '../src/views/new-event.js';
import { planningSst } from '../src/views/planning.js';
import { conso } from '../src/views/conso.js';

const BV_VIDE = ['BUREAU VERITAS', 'Référence du rapport : 123/1', 'Nom du site : A', 'Intervention du 02/12/2026'];
vi.mock('../src/cr/pdf-text.js', () => ({ pdfToLines: async () => ({ lines: BV_VIDE, hasText: true }) }));

const A = 'Site A - 1234', B = 'Site B - 5678';
const wait = (fn) => vi.waitFor(fn, { timeout: 2000 });
const plan = (site, ssts, cells = {}) => ({ Title: site, DataJSON: JSON.stringify({ ssts, cells }) });

async function ecran(lists = {}, wrap = (f) => f) {
  const fake = createFakeGraphFetch({ lists: { GS_Users: [{ Title: 'a@demo.fr', Role: 'admin' }], GS_Access: [], GS_Clients: [{ Title: A }, { Title: B }], GS_Entries: [], GS_PlanningSst: [], GS_Meters: [], GS_Readings: [], GS_GeneralConsumptions: [], GS_CR_Rapports: [], GS_CR_Observations: [], GS_CR_Sites: [], ...lists }, pageSize: 200 });
  const graph = createGraph({ getToken: async () => 'tk', siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true, fetchImpl: wrap(fake.fetchImpl), sleep: async () => {} });
  const store = createStore(graph, 'a@demo.fr', { enabled: true, sites: [], gmao: true });
  await store.boot(); store.st.site = A;
  document.body.innerHTML = '<div id="v"></div>';
  const el = document.getElementById('v'), dits = [], vue = { ici: true };
  const c = { graph, store, st: store.st, el, route: 'site:sst', setSp: () => {}, isCurrent: () => vue.ici, toast: (m) => dits.push(m), go: () => {}, openDrawer: () => {}, meta: {} };
  return { fake, store, el, c, dits, vue };
}
beforeEach(() => { window.matchMedia = () => ({ matches: false }); Element.prototype.scrollIntoView = () => {}; });

describe('Contrôles : observations introuvables dans le PDF', () => {
  it.each([['Bureau Veritas', BV_VIDE], ['Socotec', ['SOCOTEC', 'N° du rapport : S/1', 'Mission réalisée le 02/12/2026']]])('%s : jamais « Satisfaisant »', (_, lines) => {
    const r = parseReport(lines);
    expect(r.avisGeneral).toBe('');
    expect(r.obsNonLues).toBe(true);
  });
  it('enregistrement bloqué tant que l\'avis n\'est pas choisi et le PDF pas vérifié', async () => {
    const { c, el, fake } = await ecran();
    await crImport(c);
    const i = el.querySelector('#fFiles'), f = new File(['x'], 'r.pdf'); f.arrayBuffer = async () => new ArrayBuffer(1);
    Object.defineProperty(i, 'files', { value: [f], configurable: true }); i.dispatchEvent(new Event('change'));
    await wait(() => expect(el.querySelector('[data-save]')).toBeTruthy());
    expect(el.querySelector('[data-save]').disabled).toBe(true);
    expect(el.textContent).not.toContain('enregistré comme conforme');
    const relu = el.querySelector('[data-relu]'); relu.checked = true; relu.dispatchEvent(new Event('change'));
    expect(el.querySelector('[data-save]').disabled).toBe(true);
    const avis = el.querySelector('[data-m$="|avisGeneral"]'); avis.value = 'Satisfaisant'; avis.dispatchEvent(new Event('change'));
    el.querySelector('[data-save]').click();
    await wait(() => expect(fake.db.GS_CR_Rapports.rows).toHaveLength(1));
  });
  it('rapport qui annonce des réserves absentes de la liste : pas « Conforme »', () => {
    expect(etatRapport({ key: 'K', nbObs: 5 }, [])).toBe('À traiter');
    expect(etatRapport({ key: 'K', nbObs: 0, avisGeneral: 'Non satisfaisant' }, [])).toBe('À traiter');
    expect(etatRapport({ key: 'K', nbObs: 0, avisGeneral: 'Satisfaisant' }, [])).toBe('Conforme');
  });
});

describe('Comptes rendus Q18 sans observation lue', () => {
  const qc = readFileSync('tests/fixtures/cr/qc-q18.txt', 'utf8').split(/\r?\n/);
  const cnpp = (org, conclusion, anomalies) => ['Rapport n° 12/3.4.Q18', 'Organisme', `Nom (ou raison sociale)   ${org}`, 'Etablissement objet de la vérification', 'Nom (ou raison sociale)   SITE FICTIF',
    'Nous déclarons avoir procédé le 02/12/2026', 'Conclusion', "Nous déclarons que l'installation électrique", conclusion, ...anomalies,
    "conservé par lui. Ce délai peut être porté à 2 mois lorsque l'installation ne peut pas", "entraîner de risque d'incendie ou d'explosion."];
  const sansObjet = ['Points de non-conformité ou anomalies constatés et préconisations associées', 'Rappeler le cas échéant, la date à laquelle ils ont été signalés pour la première fois', 'Sans objet', 'Commentaires'];
  const ok = "ne peut pas entraîner de risques d'incendie et d'explosion";
  const nonLu = (r) => { expect(r.format).toBeUndefined(); expect(r.observations).toHaveLength(0); expect(r.obsNonLues).toBe(true); expect(r.avisGeneral).not.toBe('Satisfaisant'); expect(r.warnings.length).toBeGreaterThan(0); };
  it('conclusion favorable et anomalies « Sans objet » : reste « Satisfaisant », sans alerte', () => {
    for (const r of [parseReport(qc), parseReport(cnpp('BUREAU VERITAS', ok, sansObjet)), parseReport(cnpp('SOCOTEC', ok, sansObjet))]) {
      expect(r.avisGeneral).toBe('Satisfaisant'); expect(r.obsNonLues).toBeFalsy(); expect(r.warnings).toEqual([]);
    }
  });
  it.each(['BUREAU VERITAS', 'SOCOTEC', 'QUALICONSULT'])('%s, liste des anomalies introuvable : à vérifier', (org) => nonLu(parseReport(cnpp(org, ok, []))));
  it('anomalies écrites mais non reconnues : à vérifier', () => nonLu(parseReport(cnpp('BUREAU VERITAS', ok, [sansObjet[0], 'Armoire TGBT : capot manquant', 'Commentaires']))));
  it('conclusion introuvable (seule la note de bas de page dit « ne peut pas ») : à vérifier', () => nonLu(parseReport(cnpp('BUREAU VERITAS', '', sansObjet))));
  it('conclusion défavorable sans observation lue : « Non satisfaisant », à vérifier', () => {
    const r = parseReport(cnpp('BUREAU VERITAS', "peut entraîner des risques d'incendie et d'explosion", sansObjet));
    nonLu(r); expect(r.avisGeneral).toBe('Non satisfaisant');
  });
  it('Qualiconsult, liste des anomalies introuvable : à vérifier', () => nonLu(parseReport(qc.filter((l) => !/Points de non-conformité/.test(l)))));
});

describe('Nouvel événement et planning SST', () => {
  const passage = { type: 'Sous-traitant', dateDebut: '2026-12-14', sstName: 'Asc - OTIS', societe: 'OTIS', lot: 'Asc', operations: 'visite', heureArrivee: '08:00', heureDepart: '09:00' };
  const prets = async (e) => { await e.store.load('entries'); await e.store.load('planningSst'); };
  it('site changé pendant la saisie : rien n\'est ajouté au planning du nouveau site', async () => {
    const e = await ecran({ GS_PlanningSst: [plan(A, ['Asc - OTIS']), plan(B, ['Portes - KONE'])] });
    await prets(e); prefillEvent(passage); newEvent(e.c);
    e.store.st.site = B; newEvent(e.c);
    expect(e.el.querySelector('#f_operations').value).toBe('visite');
    e.el.querySelector('#saveE').click();
    await wait(() => expect(e.fake.db.GS_Entries.rows).toHaveLength(1));
    await wait(() => expect(e.dits.at(-1)).toBe('Sous-traitant enregistré'));
    expect(JSON.parse(e.fake.db.GS_PlanningSst.rows[1].fields.DataJSON)).toEqual({ ssts: ['Portes - KONE'], cells: {} });
  });
  it('site changé pendant l\'enregistrement : le F va au planning du site de l\'événement', async () => {
    const e = await ecran({ GS_PlanningSst: [plan(A, ['Asc - OTIS']), plan(B, ['Portes - KONE'])] });
    await prets(e); prefillEvent(passage); newEvent(e.c);
    e.el.querySelector('#saveE').click(); e.store.st.site = B;
    await wait(() => expect(e.fake.db.GS_PlanningSst.rows[0].fields.DataJSON).toContain('"F"'));
    expect(e.fake.db.GS_PlanningSst.rows[1].fields.DataJSON).not.toContain('OTIS');
  });
  it('planning refusé : le dernier message ne dit pas « passé en F »', async () => {
    const e = await ecran({ GS_PlanningSst: [{ Title: A, DataJSON: '{abîmé' }] });
    await prets(e); prefillEvent(passage); newEvent(e.c);
    e.el.querySelector('#saveE').click();
    await wait(() => expect(e.dits.length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 20));
    expect(e.dits).toHaveLength(1);
    expect(e.dits[0]).toContain('planning SST non mis à jour');
  });
});

describe('Planning : modifications pendant l\'enregistrement', () => {
  const lent = () => { let ouvrir; const porte = new Promise((r) => (ouvrir = r)); return { ouvrir, wrap: (f) => async (u, o) => { if (o && o.method === 'PATCH') await porte; return f(u, o); } }; };
  const poser = (el, i, code) => { el.querySelectorAll('.pg td.c')[i].click(); document.querySelector(`.picker [data-c="${code}"]`).click(); };
  it('case changée entre-temps : gardée en attente, puis enregistrable', async () => {
    const l = lent(), e = await ecran({ GS_PlanningSst: [plan(A, ['Asc - OTIS'])] }, l.wrap);
    await planningSst(e.c);
    poser(e.el, 2, 'P'); e.el.querySelector('#save').click();
    poser(e.el, 5, 'R'); poser(e.el, 2, 'F');
    expect(e.el.querySelector('#save').disabled).toBe(true);
    l.ouvrir();
    await wait(() => expect(e.dits).toContain('Planning enregistré'));
    expect(e.el.querySelector('.savebar').textContent).toContain('2 modifications');
    e.el.querySelector('#save').click();
    await wait(() => expect(e.el.querySelector('.savebar')).toBeNull());
    expect(Object.values(JSON.parse(e.fake.db.GS_PlanningSst.rows[0].fields.DataJSON).cells).sort()).toEqual(['F', 'R']);
  });
  it('autre écran ouvert entre-temps : il n\'est pas remplacé par le planning', async () => {
    const l = lent(), e = await ecran({ GS_PlanningSst: [plan(A, ['Asc - OTIS'])] }, l.wrap);
    await planningSst(e.c);
    poser(e.el, 3, 'P'); e.el.querySelector('#save').click();
    e.vue.ici = false; e.el.innerHTML = 'Stock';
    l.ouvrir();
    await wait(() => expect(e.dits).toContain('Planning enregistré'));
    expect(e.el.innerHTML).toBe('Stock');
  });
  it('planning rouvert pendant l\'envoi : le bouton Enregistrer revient', async () => {
    const l = lent(), e = await ecran({ GS_PlanningSst: [plan(A, ['Asc - OTIS'])] }, l.wrap);
    await planningSst(e.c);
    poser(e.el, 3, 'P'); e.el.querySelector('#save').click();
    e.vue.ici = false;
    await planningSst({ ...e.c, isCurrent: () => true });
    poser(e.el, 7, 'R');
    expect(e.el.querySelector('#save').disabled).toBe(true);
    l.ouvrir();
    await wait(() => expect(e.el.querySelector('#save').disabled).toBe(false));
    e.el.querySelector('#save').click();
    await wait(() => expect(e.el.querySelector('.savebar')).toBeNull());
  });
});

describe('Consommations : relevés manquants', () => {
  const cpt = (id) => ({ Title: id, ClientId: A, Name: 'Eau ' + id, EnergyType: 'EAU FROIDE', Unit: 'm³' });
  /* 100 m³ par mois de 12/2024 à 12/2026, sauf les mois à sauter */
  const releves = (id, sauf = [], debut = 0) => Array.from({ length: 25 }, (_, k) => ({ Title: id + k, MeterId: id, Period: new Date(Date.UTC(2024, 11 + k, 1)).toISOString().slice(0, 10), IndexValue: k * 100 })).filter((r, k) => k >= debut && !sauf.includes(r.Period.slice(0, 7)));
  const kpis = async (meters, readings) => { const e = await ecran({ GS_Meters: meters, GS_Readings: readings }); await conso(e.c); return [...e.el.querySelectorAll('.kpi')].map((k) => k.textContent.replace(/\s+/g, ' ')); };
  it('mois manquant dans l\'année : pas de pourcentage sur le cumul', async () => {
    const [mois, cumul] = await kpis([cpt('a')], releves('a', ['2026-05']));
    expect(mois).toContain('0 %');
    expect(cumul).not.toContain('%');
    expect(cumul).toContain('Relevés incomplets');
  });
  it('un compteur sur deux relevé : total annoncé partiel, sans pourcentage', async () => {
    const [mois] = await kpis([cpt('a'), cpt('b')], [...releves('a'), ...releves('b', ['2026-12'])]);
    expect(mois).not.toContain('%');
    expect(mois).toContain('Total partiel');
    expect(mois).toContain('Eau b');
  });
  it('tout est relevé : les pourcentages restent', async () => {
    const [mois, cumul] = await kpis([cpt('a'), cpt('b')], [...releves('a'), ...releves('b')]);
    expect(mois).toContain('0 %'); expect(cumul).toContain('0 %');
  });
  it('compteur posé cette année : ce n\'est pas un relevé manquant', async () => {
    const [mois] = await kpis([cpt('a'), cpt('b')], [...releves('a'), ...releves('b', [], 18)]);
    expect(mois).not.toContain('partiel');
  });
});
