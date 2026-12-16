/* Données de l'éditeur lues dès la connexion (cadre caché), puis reprises par l'éditeur sans relecture. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { preloadEditor } from '../src/core/preload.js';

const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
const SITE = 'ESSEC - 9516';

function fakeDoc() {
  const frames = [];
  return { frames, createElement: () => ({}), body: { appendChild: (f) => frames.push(f) } };
}
const base = { host: {}, site: SITE, allowed: true, small: false, base: '/app/' };

describe('lancement de la lecture anticipée', () => {
  it('un cadre caché par site, une seule fois', () => {
    const doc = fakeDoc(), host = {};
    preloadEditor({ ...base, host, doc });
    preloadEditor({ ...base, host, doc });
    preloadEditor({ ...base, host, doc, site: 'AUTRE & CIE' });
    expect(doc.frames.map((f) => f.src)).toEqual(['/app/editor/preload.html?site=ESSEC+-+9516&preload=1', '/app/editor/preload.html?site=AUTRE+%26+CIE&preload=1']);
    expect(doc.frames.every((f) => f.hidden)).toBe(true);
  });

  it('rien sur téléphone, sans accès à l\'éditeur, sans site ou en démo', () => {
    const doc = fakeDoc();
    preloadEditor({ ...base, doc, small: true });
    preloadEditor({ ...base, doc, allowed: false });
    preloadEditor({ ...base, doc, site: '' });
    preloadEditor({ ...base, doc, host: undefined });
    expect(doc.frames).toEqual([]);
  });
});

function open(host, api, search = '') {
  const window = { parent: { SE3M_HOST: host }, StudioAPI: api };
  const document = { head: { insertAdjacentHTML() {} } };
  new Function('window', 'location', 'document', src)(window, { search }, document);
  return window.LIVE;
}

describe('éditeur ouvert pendant la lecture anticipée', () => {
  it('attend la lecture en cours au lieu de tout relire', async () => {
    const host = { site: SITE };
    let arrive;
    const gate = new Promise((ok) => { arrive = ok; });
    const early = open(host, (p) => gate.then(() => (p.startsWith('rows?list=GS_Devis&') ? [{ Site: SITE, Numero: 'DEV-1' }] : p.startsWith('rows?') ? [] : { plan: {}, sst: {} })), '?preload=1');
    const loading = early.load();
    let calls = 0;
    const editor = open(host, async () => { calls++; return []; });
    const shown = editor.load();
    arrive();
    await Promise.all([loading, shown]);
    expect(calls).toBe(0);
    expect(editor.DATA.GS_Devis.map((r) => r['Numéro'])).toEqual(['DEV-1']);
  });

  it('lecture anticipée en échec : l\'éditeur lit lui-même', async () => {
    const host = { site: SITE };
    const early = open(host, async () => { throw new Error('hors ligne'); }, '?preload=1');
    const loading = early.load();
    const editor = open(host, async (p) => (p.startsWith('rows?list=GS_Devis&') ? [{ Site: SITE, Numero: 'DEV-2' }] : p.startsWith('rows?') ? [] : { plan: {}, sst: {} }));
    await Promise.all([loading, editor.load()]);
    expect(editor.DATA.GS_Devis.map((r) => r['Numéro'])).toEqual(['DEV-2']);
  });
});
