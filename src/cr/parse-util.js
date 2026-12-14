/* Outils communs aux lecteurs de rapports. */
export const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/* Valeur après un libellé, coupée au premier blanc de 2 espaces ou plus (colonne suivante). */
export function after(lines, re) {
  for (const l of lines) {
    const m = l.match(re);
    if (m) return l.slice(m.index + m[0].length).split(/\s{2,}/).map(clean).find(Boolean) || '';
  }
  return '';
}

export const findIdx = (lines, re, from = 0) => {
  for (let i = from; i < lines.length; i++) if (re.test(lines[i])) return i;
  return -1;
};

export function sentenceCase(s) {
  const t = clean(s).toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/* Recolle des fragments de colonne : « entretie » + « n » -> « entretien » */
export function joinFrags(frags) {
  return frags.reduce((acc, f) => {
    if (!f) return acc;
    if (acc && /^[a-zà-ÿ]{1,2}$/.test(f) && /[a-zà-ÿ]$/.test(acc)) return acc + f;
    return acc ? acc + ' ' + f : f;
  }, '');
}
