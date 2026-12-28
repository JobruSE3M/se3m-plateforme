/* Export HTML autonome : seule l'ancienne copie des données est retirée, le script de l'éditeur reste dans le fichier. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

describe('export HTML', () => {
  it('le ménage des scripts garde l’éditeur et retire les anciennes données', () => {
    const html = readFileSync(new URL('../public/editor/index.html', import.meta.url), 'utf-8');
    const { document } = new JSDOM(html).window;
    const old = document.createElement('script'); old.textContent = 'window.SE3M_PRESENT=true;window.SE3M_SNAPSHOT_TXT="{}";'; document.head.prepend(old);
    const clean = /clone\.querySelectorAll\('script'\)\.forEach\(x=>\{.*?\}\);/.exec(html)[0];
    const clone = document.documentElement.cloneNode(true);
    new Function('clone', clean)(clone);
    const left = [...clone.querySelectorAll('script')].map((s) => s.textContent);
    expect(left.some((t) => t.includes('async function boot('))).toBe(true);
    expect(left.some((t) => t.startsWith('window.SE3M_PRESENT=true'))).toBe(false);
  });
});
