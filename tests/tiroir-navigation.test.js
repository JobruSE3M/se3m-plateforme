// @vitest-environment jsdom
/* Le panneau de droite se ferme quand on change de page ou de site, et une page quittée ne peut plus le rouvrir. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createShell } from '../src/ui/shell.js';

vi.hoisted(() => { window.matchMedia = () => ({ matches: false, addEventListener() {} }); }); // lu dès l'import du thème
let ctxs, shell;
const drawer = () => document.querySelector('#drawer');
const isOpen = () => drawer().classList.contains('open');
beforeEach(() => {
  localStorage.clear(); location.hash = ''; ctxs = {};
  vi.useFakeTimers();
  const view = (ctx) => { ctxs[ctx.route] = ctx; };
  const st = { email: 'a@demo.fr', realRole: 'admin', sites: ['A', 'B'], site: 'A' };
  shell = createShell({ store: { st, role: 'admin', rights: null }, views: { 'site:syno': view, 'data:meters': view, placeholder: view }, demo: true, onLogout() {} });
  shell.go('site', 'syno');
  ctxs['site:syno'].openDrawer('<p>fiche</p>');
});
afterEach(() => { vi.useRealTimers(); });

describe('Panneau de droite et navigation', () => {
  it('reste ouvert tant qu\'on ne quitte pas la page', () => { expect(isOpen()).toBe(true); });
  it('se ferme au changement de page par le menu', () => {
    document.querySelector('#apps [data-app="data"]').click();
    expect(isOpen()).toBe(false);
  });
  it('se ferme au changement de page par l\'adresse (précédent / suivant)', () => {
    location.hash = '#/data/meters'; window.dispatchEvent(new Event('hashchange'));
    expect([ctxs['data:meters'].route, isOpen()]).toEqual(['data:meters', false]);
  });
  it('se ferme au changement de site', () => {
    const s = document.querySelector('#site'); s.value = 'B'; s.onchange({ target: s });
    expect(isOpen()).toBe(false);
  });
  it('un enregistrement qui finit après le départ ne rouvre rien et ne touche pas la fiche de la nouvelle page', () => {
    const old = ctxs['site:syno'];
    shell.go('data', 'meters');
    old.openDrawer('<p>ancienne</p>'); expect(isOpen()).toBe(false);
    ctxs['data:meters'].openDrawer('<p>nouvelle</p>'); old.openDrawer('<p>ancienne</p>');
    expect([isOpen(), drawer().textContent]).toEqual([true, 'nouvelle']);
  });
});
