/* Usage : node scripts/pdf-to-lines.mjs <in.pdf> <out.txt> — génère une fixture (à anonymiser ensuite). */
import { readFileSync, writeFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdfToLines } from '../src/cr/pdf-text.js';
const [, , input, output] = process.argv;
const { lines, pages, hasText } = await pdfToLines(readFileSync(input), { pdfjs });
writeFileSync(output, lines.join('\n'));
console.log(`${pages} pages, texte : ${hasText}`);
