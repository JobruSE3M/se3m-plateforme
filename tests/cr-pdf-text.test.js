import { describe, it, expect } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdfToLines, itemsToLines } from '../src/cr/pdf-text.js';
import { tinyPdf } from './helpers/cr.js';

// Node 18 n'a pas Promise.withResolvers (requis par pdf.js) ; Node 20.19+ / 22 l'ont. Test seulement.
if (!Promise.withResolvers) Promise.withResolvers = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };

describe('Extraction PDF', () => {
  it('garde deux colonnes sur la même ligne, séparées par plusieurs espaces', async () => {
    const r = await pdfToLines(tinyPdf([[50, 700, 'Gauche'], [300, 700, 'Droite'], [50, 680, 'Dessous avec du texte']]), { pdfjs });
    expect(r.hasText).toBe(true);
    expect(r.pages).toBe(1);
    const l = r.lines.find((x) => x.includes('Gauche'));
    expect(l).toMatch(/Gauche {2,}Droite/);
    expect(r.lines.indexOf(l)).toBeLessThan(r.lines.findIndex((x) => x.includes('Dessous')));
  });
  it('PDF sans texte (scan) -> hasText false', async () => {
    const r = await pdfToLines(tinyPdf([]), { pdfjs });
    expect(r.hasText).toBe(false);
  });
  it('itemsToLines regroupe par y avec tolérance', () => {
    const it = (s, x, y) => ({ str: s, transform: [1, 0, 0, 1, x, y], width: s.length * 5 });
    expect(itemsToLines([it('B', 100, 500.5), it('A', 0, 500), it('C', 0, 480)]).map((s) => s.trim())).toEqual([expect.stringMatching(/^A +B$/), 'C']);
  });
});
