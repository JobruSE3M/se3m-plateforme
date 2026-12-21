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

/* Compte rendu Q18 sans observation lue : « Satisfaisant » seulement si le PDF l'écrit deux fois, dans la conclusion
   (« ne peut pas entraîner de risques ») et sous les points de non-conformité (« Sans objet »). Sinon, à vérifier.
   La note de bas de page « … lorsque l'installation ne peut pas entraîner de risque » n'est pas la conclusion. */
export function avisQ18(lines) {
  const risque = lines.some((l) => /^\s*peut entraîner (?:des|de) risques?/i.test(l));
  const favorable = lines.some((l) => /^\s*ne peut pas entraîner (?:des|de) risques?/i.test(l));
  const a = findIdx(lines, /Points de non-conformité ou anomalies/);
  const suite = a < 0 ? '' : clean(lines.slice(a + 1).find((l) => clean(l) && !/Rappeler le cas échéant|signalés pour la première fois/.test(l)) || '');
  if (favorable && !risque && /^(sans objet|néant)\.?$/i.test(suite)) return { avisGeneral: 'Satisfaisant', warnings: [] };
  return { avisGeneral: risque ? 'Non satisfaisant' : '', warnings: ['Compte rendu Q18 : aucune observation lue, et le PDF ne confirme pas clairement qu\'il n\'y en a pas'] };
}
