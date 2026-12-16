/* Éditeur de rapport : les données lues restent en mémoire de la plateforme (SE3M_HOST) d'une ouverture à l'autre. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
const SITE = 'ESSEC - 9516';

/* une « ouverture » de l'éditeur : nouvel iframe, même plateforme.
   La page n'expose à live.js que la fonction render (son état est enfermé dans un bloc). */
function open(host, api, page = {}) {
  const window = { parent: { SE3M_HOST: host }, StudioAPI: api, ...page.window };
  const toast = { textContent: '', style: {} };
  const document = { head: { insertAdjacentHTML() {} }, activeElement: null, getElementById: () => toast };
  new Function('window', 'location', 'document', src)(window, { search: '' }, document);
  return Object.assign(window.LIVE, { toastEl: toast });
}
const api = (numero) => async (p) => {
  if (p.startsWith('rows?list=GS_Devis&')) return [{ Site: SITE, Numero: numero }];
  return p.startsWith('rows?') ? [] : { plan: {}, sst: {} };
};
const never = () => new Promise(() => {});
const numeros = (live) => live.DATA.GS_Devis.map((r) => r['Numéro']);

describe('cache des données de l\'éditeur', () => {
  it('réouverture : les données sont là sans attendre SharePoint', async () => {
    const host = { site: SITE };
    await open(host, api('DEV-1')).load();
    const second = open(host, never);
    await second.load();
    expect(numeros(second)).toEqual(['DEV-1']);
  });

  it('réouverture : la relecture en fond remplace les données modifiées', async () => {
    const host = { site: SITE };
    await open(host, api('DEV-1')).load();
    const second = open(host, api('DEV-2'));
    await second.load();
    expect(await second.fresh).toEqual({ changed: true, failed: false });
    expect(numeros(second)).toEqual(['DEV-2']);
  });

  it('données modifiées : la page est redessinée dès qu\'elle est prête', async () => {
    const host = { site: SITE };
    await open(host, api('DEV-1')).load();
    let tries = 0, drawn = 0;
    const render = () => { if (++tries === 1) throw new Error('rapport pas encore prêt'); drawn++; };
    const second = open(host, api('DEV-2'), { window: { render } });
    await second.load();
    await new Promise((ok) => setTimeout(ok, 700));
    expect(drawn).toBe(1);
    expect(second.toastEl.textContent).toBe('Données mises à jour');
  });

  it('relecture en fond impossible : les données gardées restent, l\'échec est signalé', async () => {
    const host = { site: SITE };
    await open(host, api('DEV-1')).load();
    const second = open(host, async () => { throw new Error('hors ligne'); });
    await second.load();
    expect(await second.fresh).toEqual({ changed: false, failed: true });
    expect(numeros(second)).toEqual(['DEV-1']);
  });

  it('« Récupérer les configs » relit SharePoint, sans se contenter de la mémoire', async () => {
    const host = { site: SITE };
    let n = 'DEV-1';
    const live = open(host, (p) => api(n)(p));
    await live.load();
    n = 'DEV-2';
    await live.load();
    expect(numeros(live)).toEqual(['DEV-2']);
  });
});
