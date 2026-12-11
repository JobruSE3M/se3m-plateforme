/* Lecteur Excel (SheetJS 0.18.5, même fichier que le studio), chargé seulement quand on en a besoin. */
let p = null;
export function loadXlsx() {
  if (typeof window !== 'undefined' && window.XLSX) return Promise.resolve(window.XLSX);
  if (!p) p = new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = (import.meta.env ? import.meta.env.BASE_URL : '/') + 'vendor/xlsx.full.min.js';
    s.onload = () => ok(window.XLSX);
    s.onerror = () => { p = null; ko(new Error('Lecteur Excel introuvable')); };
    document.head.append(s);
  });
  return p;
}
/* Fichier -> classeur (CSV : UTF-8 sinon Windows-1252, séparateur ; ou ,) */
export async function readWorkbook(file) {
  const X = await loadXlsx();
  const buf = await file.arrayBuffer();
  if (/\.csv$/i.test(file.name)) {
    let txt = new TextDecoder('utf-8').decode(buf);
    if (txt.includes('�')) txt = new TextDecoder('windows-1252').decode(buf);
    return X.read(txt.replace(/^﻿/, ''), { type: 'string', raw: true, FS: (txt.split('\n')[0].match(/;/g) || []).length ? ';' : ',' });
  }
  return X.read(buf, { type: 'array', cellDates: false, cellNF: true }); /* cellNF : garde le format des cellules (durées, dates) */
}
