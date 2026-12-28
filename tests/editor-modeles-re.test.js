/* Modèles de page du rapport énergétique : page complète, bonne énergie, rien de propre à un client. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const window = {};
new Function('window', readFileSync(new URL('../public/editor/re.js', import.meta.url), 'utf-8'))(window);
const html = readFileSync(new URL('../public/editor/index.html', import.meta.url), 'utf-8');
const L = window.SE3M_RE.modeles();

describe('modèles du RE', () => {
  it('couverture, sommaire et cinq pages par énergie, noms uniques', () => {
    expect(L).toHaveLength(2 + 5 * 5);
    expect(new Set(L.map((m) => m.n)).size).toBe(L.length);
  });
  it('tous les blocs tiennent dans la page 1280 × 720', () => {
    L.forEach((m) => m.page.blocks.forEach((b) => expect([m.n, b.l >= 0 && b.t >= 0 && b.l + b.w <= 1280 && b.t + b.h <= 720]).toEqual([m.n, true])));
  });
  it('une seule énergie par page, DJU seulement sur le chaud', () => {
    L.slice(2).forEach((m) => {
      expect(new Set(m.page.blocks.map((b) => b.energy).filter(Boolean)).size).toBe(1);
      const dju = m.page.blocks.some((b) => b.dju || (b.series || []).some((s) => s.dju));
      if (dju) expect(m.n).toMatch(/^RE Chaud/);
    });
    expect(L.filter((m) => m.page.blocks.some((b) => b.dju))).toHaveLength(4);
  });
  it('images connues, éditeur et export chargent le fichier', () => {
    const keys = L.flatMap((m) => m.page.blocks.map((b) => b.img).filter(Boolean));
    keys.forEach((k) => expect(window.SE3M_RE.img[k]).toMatch(/^data:image\//));
    expect(html).toContain('<script src="re.js"></script>');
    expect(html).toContain("inline('re.js'");
  });
});
