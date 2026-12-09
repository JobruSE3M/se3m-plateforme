/* Extraction du texte d'un PDF en lignes « mise en page » (comme pdftotext -layout).
   pdfjs est injectable : navigateur (build standard + worker) ou Node (build legacy, tests). */
const Y_TOL = 2;      // points : même ligne si écart vertical <= 2
const CHAR_W = 4.5;   // points par espace inséré

export function itemsToLines(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) <= Y_TOL);
    if (!row) rows.push((row = { y, parts: [] }));
    row.parts.push({ x, w: it.width || it.str.length * CHAR_W, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    r.parts.sort((a, b) => a.x - b.x);
    let out = '', end = 0;
    for (const p of r.parts) {
      const col = Math.round(p.x / CHAR_W);
      const gap = out ? Math.max(1, col - end) : col;
      out += ' '.repeat(gap) + p.s;
      end = Math.max(col, end + gap) + p.s.length;
    }
    return out.replace(/\s+$/, '');
  });
}

let pdfjsP = null;
async function defaultPdfjs() {
  if (!pdfjsP) {
    pdfjsP = import('pdfjs-dist').then(async (m) => {
      const w = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      m.GlobalWorkerOptions.workerSrc = w.default;
      return m;
    });
  }
  return pdfjsP;
}

export async function pdfToLines(data, { pdfjs } = {}) {
  const lib = pdfjs || (await defaultPdfjs());
  const task = lib.getDocument({ data: new Uint8Array(data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data), isEvalSupported: false });
  const doc = await task.promise;
  const lines = [];
  let chars = 0;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const ls = itemsToLines(tc.items);
    chars += ls.join('').replace(/\s/g, '').length;
    lines.push('\f', ...ls, '');
  }
  const pages = doc.numPages;
  await task.destroy();
  return { lines, pages, hasText: chars > 20 };
}
