import { describe, it, expect } from 'vitest';
import { _weekKeys } from '../src/views/planning.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { createStore } from '../src/core/store.js';
import { validateEntry, applyPlanningChanges, EVENT_FIELDS } from '../src/core/lists.js';

const SP = { siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite' };
const base = () => ({
  GS_Users: [{ Title: 'joe@se3m.fr', Role: 'admin' }, { Title: 'rs@se3m.fr', Role: 'RS' }],
  GS_Access: [{ Title: 'rs@se3m.fr', ClientsJSON: '["Votre site"]' }],
  GS_Clients: [{ Title: 'Votre site' }, { Title: 'ESSEC' }],
  GS_Entries: [{ Title: 'old', DateDebut: '2026-01-02', Client: 'ESSEC', EntryType: 'Information', Operations: 'x' }],
  GS_Planning: [{ Title: 'Votre site', DataJSON: JSON.stringify({ employees: ['A', 'B'], cells: { '0_2026-12-9': '2', '1_2026-12-9': '5' } }) }],
  GS_PlanningSst: [],
});
async function mk(email = 'joe@se3m.fr', writes = { enabled: true, sites: ['Votre site'] }) {
  const fake = createFakeGraphFetch({ lists: base() });
  const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: writes.enabled, sleep: async () => {}, ...SP });
  const s = createStore(g, email, writes);
  await s.boot();
  return { s, fake };
}
const writesOf = (fake) => fake.calls.filter((c) => c.method !== 'GET');

describe('Nouvel événement', () => {
  it('validation : champ obligatoire par type, dates', () => {
    expect(validateEntry({ client: 'S', type: 'Astreinte', dateDebut: '2026-12-09' })).toHaveProperty('operations');
    expect(validateEntry({ client: 'S', type: 'Information', dateDebut: '2026-12-09', dateFin: '2026-12-01', operations: 'o' })).toHaveProperty('dateFin');
    expect(validateEntry({ client: 'S', type: 'Information', dateDebut: '2026-12-09', operations: 'o' })).toEqual({});
  });

  it('chaque type a ses champs du brief', () => {
    expect(EVENT_FIELDS.Astreinte.map((f) => f[0])).toEqual(expect.arrayContaining(['heureAppel', 'heureArrivee', 'heureDepart', 'intervenant', 'lotTechnique', 'commentaire']));
    expect(EVENT_FIELDS['Sous-traitant'].map((f) => f[0])).toEqual(expect.arrayContaining(['societe', 'lot', 'heureArrivee', 'heureDepart', 'commentaire']));
    expect(EVENT_FIELDS['Fait marquant'].map((f) => f[0])).toEqual(expect.arrayContaining(['cri', 'impact', 'commentaire']));
  });

  it('une seule création, tous les champs, Impact « Non » respecté', async () => {
    const { s, fake } = await mk();
    await s.load('entries');
    await s.createEntry({ client: 'Votre site', type: 'Astreinte', dateDebut: '2026-12-09', dateFin: '2026-12-09', operations: 'Défaut', commentaire: 'c', intervenant: 'i', lotTechnique: 'CVC', heureAppel: '22:00', heureArrivee: '22:30', heureDepart: '23:00', impact: 'Non' });
    const w = writesOf(fake);
    expect(w.length).toBe(1);
    expect(w[0].method).toBe('POST');
    const f = w[0].body.fields;
    expect(f).toMatchObject({ Client: 'Votre site', EntryType: 'Astreinte', Commentaire: 'c', Intervenant: 'i', LotTechnique: 'CVC', HeureDepart: '23:00', Impact: 'Non', UserId: 'joe@se3m.fr' });
    expect(s.st.entries.length).toBe(2); // l'ancienne n'est pas touchée
    expect(fake.db.GS_Entries.rows.length).toBe(2);
  });

  it('refusé hors liste blanche, en vue RS, ou écritures fermées', async () => {
    let { s, fake } = await mk();
    await expect(s.createEntry({ client: 'ESSEC', type: 'Information', dateDebut: '2026-12-09', operations: 'o' })).rejects.toThrow(/Votre site/);
    s.st.previewRs = true;
    await expect(s.createEntry({ client: 'Votre site', type: 'Information', dateDebut: '2026-12-09', operations: 'o' })).rejects.toThrow(/lecture seule/);
    expect(writesOf(fake).length).toBe(0);
    ({ s, fake } = await mk('rs@se3m.fr'));
    await expect(s.createEntry({ client: 'Votre site', type: 'Information', dateDebut: '2026-12-09', operations: 'o' })).rejects.toThrow(/lecture seule/);
    ({ s, fake } = await mk('joe@se3m.fr', { enabled: false, sites: [] }));
    await expect(s.createEntry({ client: 'Votre site', type: 'Information', dateDebut: '2026-12-09', operations: 'o' })).rejects.toThrow(/pas encore ouvert/);
    expect(writesOf(fake).length).toBe(0);
  });
});

describe('Plannings', () => {
  it('fusion par nom, pas par index', () => {
    const fresh = { employees: ['A', 'X', 'B'], cells: { '0_k': '2', '2_k': '5' } }; // X ajouté entre-temps par quelqu'un d'autre
    const out = applyPlanningChanges(fresh, 'employees', { add: ['C'], cells: [{ name: 'B', key: 'k', code: '20' }, { name: 'A', key: 'k', code: '' }, { name: 'C', key: 'k2', code: '0' }] });
    expect(out.employees).toEqual(['A', 'X', 'B', 'C']);
    expect(out.cells).toEqual({ '2_k': '20', '3_k2': '0' });
  });

  it('relit la ligne, ne met à jour que la ligne du site, garde les changements des autres', async () => {
    const { s, fake } = await mk();
    await s.load('planning');
    // quelqu'un d'autre modifie la ligne après notre lecture
    fake.db.GS_Planning.rows[0].fields.DataJSON = JSON.stringify({ employees: ['A', 'B'], cells: { '0_2026-12-9': '2', '1_2026-12-9': '5', '1_2026-12-10': '40' } });
    await s.savePlanning('planning', 'Votre site', { add: [], cells: [{ name: 'A', key: '2026-12-10', code: '20' }] });
    const w = writesOf(fake);
    expect(w.length).toBe(1);
    expect(w[0].method).toBe('PATCH');
    const d = JSON.parse(fake.db.GS_Planning.rows[0].fields.DataJSON);
    expect(d.cells).toEqual({ '0_2026-12-9': '2', '1_2026-12-9': '5', '1_2026-12-10': '40', '0_2026-12-10': '20' });
    expect(fake.calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('crée la ligne du site si elle n\'existe pas (SST)', async () => {
    const { s, fake } = await mk();
    await s.load('planningSst');
    await s.savePlanning('planningSst', 'Votre site', { add: ['GE - SE3M'], cells: [{ name: 'GE - SE3M', key: '2026_S50', code: 'P' }] });
    expect(fake.db.GS_PlanningSst.rows.map((r) => r.fields.Title)).toEqual(['Votre site']);
    expect(JSON.parse(fake.db.GS_PlanningSst.rows[0].fields.DataJSON)).toEqual({ ssts: ['GE - SE3M'], cells: { '0_2026_S50': 'P' } });
  });
});

describe('Planning : RS et semaine', () => {
  it('le RS peut enregistrer un planning de son site, pas un événement', async () => {
    const { s, fake } = await mk('rs@se3m.fr');
    await s.load('planning');
    await s.savePlanning('planning', 'Votre site', { add: [], cells: [{ name: 'B', key: '2026-12-11', code: '2' }] });
    expect(writesOf(fake).length).toBe(1);
    await expect(s.createEntry({ client: 'Votre site', type: 'Information', dateDebut: '2026-12-09', operations: 'o' })).rejects.toThrow(/lecture seule/);
  });
});
describe('remplir la semaine', () => {
  it('du lundi au vendredi, à cheval sur deux mois', () => {
    expect(_weekKeys('2026-12-2')).toEqual(['2026-11-30', '2026-12-1', '2026-12-2', '2026-12-3', '2026-12-4']);
  });
});

describe('Avis de passage (colonnes facultatives)', () => {
  const run = async (cols) => {
    const lists = base();
    const fake = createFakeGraphFetch({ lists, columns: { GS_Entries: cols } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, ...SP });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: [] });
    await s.boot();
    await s.createEntry({ client: 'Votre site', type: 'Sous-traitant', dateDebut: '2026-12-09', operations: 'Visite', avisRecu: 'Oui', lienAvis: 'https://www.dropbox.com/s/x/avis.pdf' });
    return fake.calls.find((c) => c.method === 'POST').body.fields;
  };
  it('colonnes absentes : rien d\'envoyé en plus', async () => {
    const f = await run([]);
    expect(f).not.toHaveProperty('AvisRecu');
    expect(f).not.toHaveProperty('LienAvis');
  });
  it('colonnes texte : avis + lien envoyés', async () => {
    const f = await run([{ name: 'AvisRecu', choice: {} }, { name: 'LienAvis', text: {} }]);
    expect(f).toMatchObject({ AvisRecu: 'Oui', LienAvis: 'https://www.dropbox.com/s/x/avis.pdf' });
  });
  it('lien en « Lien hypertexte » : non envoyé (Graph ne sait pas l\'écrire)', async () => {
    const f = await run([{ name: 'AvisRecu', choice: {} }, { name: 'LienAvis', hyperlinkOrPicture: {} }]);
    expect(f.AvisRecu).toBe('Oui');
    expect(f).not.toHaveProperty('LienAvis');
  });
  it('lien invalide refusé à la validation', () => {
    expect(validateEntry({ client: 'S', type: 'Sous-traitant', dateDebut: '2026-12-09', operations: 'o', lienAvis: 'C:\\\\Dropbox\\\\avis.pdf' })).toHaveProperty('lienAvis');
  });
});
import { sstOverdue } from '../src/core/lists.js';
describe('SST en retard', () => {
  it('P ou R dans une semaine terminée = en retard ; F, semaine en cours et futur ignorés', () => {
    const plan = { ssts: ['GE - SE3M', 'Portes - Le Maitre'], cells: { '0_2026_S48': 'P', '0_2026_S49': 'F', '1_2026_S49': 'R', '0_2026_S50': 'P', '1_2026_S51': 'P', '0_2025_S10': 'P' } };
    const r = sstOverdue(plan, new Date(2026, 11, 9)); // mercredi S50
    expect(r.map((x) => x.name + ' ' + x.key)).toEqual(['GE - SE3M 2026_S48', 'Portes - Le Maitre 2026_S49']);
  });
});

describe('Preuve de passage déposée', () => {
  const mkP = async (cols) => {
    const fake = createFakeGraphFetch({ lists: base(), columns: { GS_Entries: cols } });
    const g = createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, writesEnabled: true, ...SP });
    const s = createStore(g, 'joe@se3m.fr', { enabled: true, sites: ['Votre site'] });
    await s.boot();
    return { s, fake };
  };
  const file = (name, size = 1000) => ({ name, size, type: 'application/vnd.ms-outlook' });
  const e = { client: 'Votre site', type: 'Sous-traitant', dateDebut: '2026-12-09', societe: 'Le Maître', operations: 'Visite' };

  it('dépose le fichier dans Documents, remplit le lien et coche Avis reçu', async () => {
    const { s, fake } = await mkP([{ name: 'AvisRecu', choice: {} }, { name: 'LienAvis', text: {} }]);
    await s.createEntry({ ...e }, file('Avis passage.msg'));
    expect(fake.files[0].path).toBe('Preuves passage SST/Votre_site/2026/2026-12-09_Le_Maitre_Avis_passage.msg');
    const f = fake.calls.find((c) => c.method === 'POST').body.fields;
    expect(f.AvisRecu).toBe('Oui');
    expect(f.LienAvis).toMatch(/^https:\/\/se3m\.sharepoint\.com\/.*Avis_passage\.msg$/);
    expect(fake.calls.filter((c) => c.method !== 'GET').map((c) => c.method)).toEqual(['PUT', 'POST']);
  });
  it('refuse un format inconnu ou trop lourd, sans rien écrire', async () => {
    const { s, fake } = await mkP([{ name: 'AvisRecu', choice: {} }, { name: 'LienAvis', text: {} }]);
    await expect(s.createEntry({ ...e }, file('virus.exe'))).rejects.toThrow(/Formats/);
    await expect(s.createEntry({ ...e }, file('gros.pdf', 30 * 1024 * 1024))).rejects.toThrow(/trop lourd/);
    expect(fake.calls.filter((c) => c.method !== 'GET').length).toBe(0);
  });
  it('sans colonne LienAvis texte : refus clair avant tout dépôt', async () => {
    const { s, fake } = await mkP([{ name: 'AvisRecu', choice: {} }]);
    await expect(s.createEntry({ ...e }, file('a.pdf'))).rejects.toThrow(/LienAvis/);
    expect(fake.files.length).toBe(0);
  });
  it('dépôt refusé hors site autorisé', async () => {
    const { s, fake } = await mkP([{ name: 'LienAvis', text: {} }]);
    await expect(s.createEntry({ ...e, client: 'ESSEC' }, file('a.pdf'))).rejects.toThrow(/Votre site/);
    expect(fake.files.length).toBe(0);
  });
});

describe('Historique : modification', () => {
  it('saveEntry = un seul PATCH sur la ligne, Title et auteur conservés', async () => {
    const { s, fake } = await mk('joe@se3m.fr', { enabled: true, sites: ['ESSEC'] });
    await s.load('entries');
    const e = { ...s.st.entries[0], operations: 'corrigé', type: 'Fait marquant', impact: 'Oui' };
    await s.saveEntry(e);
    const w = writesOf(fake);
    expect(w).toHaveLength(1);
    expect(w[0].method).toBe('PATCH');
    expect(w[0].body.Title).toBe('old');
    expect(w[0].body.Operations).toBe('corrigé');
    expect(w[0].body.Impact).toBe('Oui');
    expect(s.st.entries[0].operations).toBe('corrigé');
  });
  it('saveEntry refusé hors des sites ouverts', async () => {
    const { s, fake } = await mk();
    await s.load('entries');
    await expect(s.saveEntry({ ...s.st.entries[0] })).rejects.toThrow();
    expect(writesOf(fake)).toHaveLength(0);
  });
});
