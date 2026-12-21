// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { meterGrid } from '../src/views/meter-grid.js';
import { newEvent, prefillEvent } from '../src/views/new-event.js';
import { home } from '../src/views/home.js';
import { adminEdit } from '../src/views/admin-edit.js';
import { planning } from '../src/views/planning.js';
import { convertHist } from '../src/core/import-hist.js';
import { planningFromSP } from '../src/core/lists.js';
import { importDone } from '../src/views/meter-import.js';

Element.prototype.scrollIntoView = () => {}; // absent de jsdom
const tick = () => new Promise((ok) => setTimeout(ok, 0));
const box = () => { document.body.innerHTML = '<div id="toast"></div><div id="v"></div>'; return document.getElementById('v'); };
afterEach(() => { vi.unstubAllGlobals(); });

describe('Grille des compteurs : saisies d\'un autre site', () => {
  it('Enregistrer n\'envoie que le site affiché et garde les autres saisies', async () => {
    const el = box(), sent = [];
    const meter = (id, site) => ({ id, clientId: site, name: id, energyType: 'GAZ', unit: 'm³', linkedMeters: [] });
    const st = { site: 'A', meters: [meter('a1', 'A'), meter('b1', 'B')], readings: [{ meterId: 'a1', period: '2026-11-01', indexValue: 5 }, { meterId: 'b1', period: '2026-11-01', indexValue: 5 }] };
    const store = { canWrite: () => ({ ok: true }), upsertReading: async (m) => { sent.push(m.id); } };
    const show = (site) => { st.site = site; return meterGrid({ store, st, el, setSp: () => {}, toast: () => {}, isAdmin: true, chipsHtml: '', onRedraw: () => {} }); };
    const type = (id, v) => { const i = el.querySelector(`[data-mg="${id}|2026-11-01"]`); i.value = v; i.onchange(); };
    await show('A'); type('a1', '10');
    await show('B'); type('b1', '20');
    expect(el.querySelector('#gBar').textContent).toContain('1 index');
    el.querySelector('#gSave').click(); await tick();
    expect(sent).toEqual(['b1']);
    await show('A');
    expect(el.querySelector('[data-mg="a1|2026-11-01"]').value).toBe('10');
    el.querySelector('#gUndo').click();
  });
});

describe('Lignes SharePoint en double', () => {
  it('planning : la ligne lue ne change pas, le doublon est compté', () => {
    const p = planningFromSP([{ id: '1', fields: { Title: 'A', DataJSON: '{"employees":["Ana"]}' } }, { id: '2', fields: { Title: 'A', DataJSON: '{"employees":["Bob"]}' } }], () => ({ employees: [], cells: {} }));
    expect([p.A.spId, p.A.employees, p.A.lignes]).toEqual(['2', ['Bob'], 2]);
  });
  it('planning : l\'écran le signale', async () => {
    const el = box();
    const st = { site: 'A', planning: { A: { employees: ['Bob'], cells: {}, spId: '2', lignes: 2 } } };
    await planning({ store: { role: 'admin', rights: null, load: async () => {}, canWrite: () => ({ ok: true }) }, st, el, setSp: () => {}, isCurrent: () => true, toast: () => {}, route: 'site:plan' });
    expect(el.textContent).toContain('2 lignes');
  });
  it('accès : l\'administration signale le doublon et modifie la ligne réellement lue', async () => {
    const b = box(), upd = [];
    const acc = [{ id: '1', fields: { Title: 'rs@demo.fr', ClientsJSON: '["A"]' } }, { id: '2', fields: { Title: 'rs@demo.fr', ClientsJSON: '["B"]' } }];
    const graph = { items: async (n) => (n === 'GS_Access' ? acc : [{ id: '1', fields: { Title: 'A' } }, { id: '2', fields: { Title: 'B' } }]), columns: async () => [], updateItem: async (n, id) => { upd.push(id); } };
    const st = { email: 'a@demo.fr', realRole: 'admin', users: [{ email: 'rs@demo.fr', role: 'rs', spId: '1' }], clients: ['A', 'B'], access: { 'rs@demo.fr': ['B'] }, modules: {} };
    await adminEdit({ store: { load: async () => {} }, st, graph, box: b, isCurrent: () => true });
    expect(b.textContent).toContain('2 lignes');
    b.querySelector('[data-a="edit"][data-v="rs@demo.fr"]').click();
    b.querySelector('[data-site="A"]').checked = true;
    b.querySelector('[data-a="saveAcc"]').click(); await tick();
    expect(upd).toEqual(['2']);
  });
});

describe('Import d\'historique : début de texte identique', () => {
  const long = 'x'.repeat(130);
  const conv = (ops, existing = []) => convertHist({ cols: ['d', 'o'], rows: ops.map((o) => ['2026-12-01', o]), hdr: 0, map: { d: 'DateDebut', o: 'Operations' }, defType: 'Information', defClient: 'A', copyEnd: true, valType: {}, valClient: {}, valBat: {} }, { clients: ['A'], existing });
  it('garde les deux événements, avec des identifiants différents', () => {
    const r = conv([long + ' un', long + ' deux']);
    expect(r.ok).toHaveLength(2);
    expect(r.ok[0].Title).not.toBe(r.ok[1].Title);
  });
  it('reconnaît toujours les vrais doublons et les lignes déjà importées', () => {
    expect(conv([long, long]).dupFile).toBe(1);
    const deja = conv([long + ' un', long + ' deux']).ok.map((x) => ({ ...x }));
    const r = conv([long + ' un', long + ' deux'], deja);
    expect([r.ok.length, r.dupSp]).toEqual([0, 2]);
  });
  it('signale une ligne presque identique à une ligne de SharePoint au lieu de l\'écarter en silence', () => {
    const [ex] = conv([long + ' un']).ok;
    const r = conv([long + ' deux'], [ex]);
    expect([r.ok.length, r.near]).toEqual([0, [2]]);
  });
});

describe('Nouvel événement : planning SST illisible', () => {
  it('affiche l\'erreur et un bouton Réessayer, sans boucle', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const el = box(), st = { site: 'A', status: {}, planningSst: {}, entries: [], entryCols: {} };
    let n = 0;
    const store = { st, role: 'admin', rights: null, canWrite: () => ({ ok: true }), checkProof: () => null, load: async (k) => { n++; st.status[k] = { state: 'err', error: 'réseau' }; throw new Error('réseau'); } };
    prefillEvent({ type: 'Sous-traitant' });
    newEvent({ store, st, el, toast: () => {}, go: () => {}, setSp: () => {}, isCurrent: () => true });
    await tick(); await tick();
    expect(el.querySelector('.sstp').textContent).toContain('réseau');
    expect(n).toBe(2);
    el.querySelector('#sstRetry').click(); await tick();
    expect(n).toBe(4);
  });
});

describe('Import de compteurs : corrections saisies', () => {
  it('ne sont oubliées que si tout est passé', () => {
    expect(importDone({ ko: [], skippedReadings: 0 })).toBe(true);
    expect(importDone({ ko: ['x'], skippedReadings: 0 })).toBe(false);
    expect(importDone(null)).toBe(false);
  });
});

describe('Accueil RA : « Tous mes sites »', () => {
  it('un clic = une navigation, même après plusieurs affichages', async () => {
    const el = box(), go = vi.fn();
    const st = { email: 'ra@demo.fr', site: 'A', sites: ['A'], raSite: true, entries: [], planning: {}, planningSst: {}, stock: [], tasks: [] };
    const store = { role: 'ra', rights: null, st, load: async (k) => st[k] };
    const ctx = { store, st, el, setSp: () => {}, isCurrent: () => true, go };
    await home(ctx); await home(ctx); await home(ctx);
    el.querySelector('#raBack').click();
    expect(go).toHaveBeenCalledTimes(1);
  });
});
