import { describe, it, expect } from 'vitest';
import { createStore } from '../src/core/store.js';
import { createGraph } from '../src/core/graph.js';
import { createFakeGraphFetch } from '../src/core/fake-graph.js';
import { can, readOnly, canAssignTasks } from '../src/core/roles.js';
import { taskFromSP, taskLate, taskOpen } from '../src/core/lists.js';

const lists = () => ({
  GS_Users: [{ Title: 'ra@se3m.fr', Role: 'RA' }, { Title: 'rs@se3m.fr', Role: 'RS' }, { Title: 'rs2@se3m.fr', Role: 'RS' }, { Title: 'tech@se3m.fr', Role: 'user' }],
  GS_Access: [{ Title: 'ra@se3m.fr', ClientsJSON: '["A","B"]' }, { Title: 'rs@se3m.fr', ClientsJSON: '["A"]' }, { Title: 'rs2@se3m.fr', ClientsJSON: '["A"]' }],
  GS_Clients: [{ Title: 'A' }, { Title: 'B' }],
  GS_Taches: [],
});
const mk = (L) => { const fake = createFakeGraphFetch({ lists: L, pageSize: 50 }); return { fake, g: createGraph({ getToken: async () => 'tk', fetchImpl: fake.fetchImpl, siteHost: 'se3m.sharepoint.com', sitePath: '/sites/GestionDeSite', writesEnabled: true }) }; };
const W = { enabled: true, sites: [] };

describe('Tâches RA → RS', () => {
  it('droits', () => {
    expect(can('rs', 'site:tasks')).toBe(true); expect(readOnly('rs', 'site:tasks')).toBe(false);
    expect(can('ra', 'site:tasks')).toBe(true); expect(can('user', 'site:tasks')).toBe(false);
    expect(canAssignTasks('ra')).toBe(true); expect(canAssignTasks('rs')).toBe(false); expect(canAssignTasks('admin')).toBe(true);
  });
  it('retard et ouverture', () => {
    const t = taskFromSP('1', { Title: 'x', Echeance: '2026-12-01', StatutRS: 'En cours', StatutRA: 'Vu' });
    expect(taskLate(t, new Date('2026-12-11'))).toBe(true);
    expect(taskLate({ ...t, rs: 'Fait' }, new Date('2026-12-11'))).toBe(false);
    expect(taskOpen({ ...t, ra: 'Validée' })).toBe(false);
    expect(taskFromSP('2', { StatutRS: 'n\'importe', Priorite: 'zzz' })).toMatchObject({ rs: 'À faire', prio: 'Normale' });
  });
  it('cycle complet : RA crée, RS avance (À voir), RA renvoie, journal conservé', async () => {
    const { g, fake } = mk(lists());
    const ra = createStore(g, 'ra@se3m.fr', W); await ra.boot(); await ra.load('tasks');
    const t = await ra.saveTask({ title: 'Relancer SST', site: 'A', to: 'rs@se3m.fr', due: '2026-12-20', prio: 'Haute' });
    expect(fake.db.GS_Taches.rows[0].fields).toMatchObject({ Title: 'Relancer SST', Client: 'A', AssigneA: 'rs@se3m.fr', CreePar: 'ra@se3m.fr', StatutRS: 'À faire', StatutRA: 'Vu' });

    const rs = createStore(g, 'rs@se3m.fr', W); await rs.boot(); await rs.load('tasks');
    await expect(rs.saveTask({ title: 'x', site: 'A', to: 'rs@se3m.fr' })).rejects.toThrow(/responsable d'affaires/);
    const t2 = await rs.rsUpdate(rs.st.tasks[0], { status: 'Fait', note: 'fait ce matin' });
    expect(t2).toMatchObject({ rs: 'Fait', ra: 'À voir' });
    expect(t2.log).toMatch(/tâche créée[\s\S]*rs : statut RS → Fait · fait ce matin/);
    await expect(rs.raUpdate(t2, { status: 'Validée' })).rejects.toThrow();

    const rs2 = createStore(g, 'rs2@se3m.fr', W); await rs2.boot(); await rs2.load('tasks');
    await expect(rs2.rsUpdate(rs2.st.tasks[0], { status: 'En cours' })).rejects.toThrow(/pas assignée/);

    await ra.load('tasks', { force: true });
    const t3 = await ra.raUpdate(ra.st.tasks[0], { status: 'À reprendre', note: 'manque la photo' });
    expect(t3).toMatchObject({ rs: 'À faire', ra: 'À reprendre' });
    expect(t3.log.split('\n')).toHaveLength(3);
    await expect(ra.deleteTask(t3)).rejects.toThrow(/accord/);
    await ra.deleteTask(t3, { confirmed: true });
    expect(fake.db.GS_Taches.rows).toHaveLength(0);
    expect(t.spId).toBeTruthy();
  });
});
