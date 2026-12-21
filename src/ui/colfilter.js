/* Filtres par colonne des tableaux (Données › Historique) : une case sous chaque titre, avec la liste des valeurs.
   Texte = contient (plusieurs mots = tous), « =valeur » = égal, « >10 » / « <10 » = nombre, « vide » = cases vides. */
const ent = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
export const cellText = (h) => { const s = String(h ?? ''); const t = ent(s.replace(/<[^>]+>/g, '')).trim(); if (t && t !== '—') return t; const m = /value="([^"]*)"/.exec(s); return m ? ent(m[1]) : ''; };
const num = (s) => Number(String(s).replace(/[\s €h%]/g, '').replace(',', '.'));
function ok(txt, v) {
  const t = txt.toLowerCase(), f = v.trim().toLowerCase();
  if (!f) return true;
  if (f === 'vide') return !t;
  if (f[0] === '=') return t === f.slice(1).trim();
  if (/^[<>]=?\s*-?[\d,.]+$/.test(f)) { const x = num(t), y = num(f.replace(/^[<>]=?/, '')); if (isNaN(x)) return false; return f.startsWith('>=') ? x >= y : f.startsWith('<=') ? x <= y : f[0] === '>' ? x > y : x < y; }
  return f.split(/\s+/).every((w) => t.includes(w));
}
/* f = { [indexColonne]: texte } ; getters[i](ligne) -> HTML ou texte de la cellule */
export function cfApply(rows, getters, f) {
  const act = Object.entries(f || {}).filter(([, v]) => String(v).trim());
  return act.length ? rows.filter((r) => act.every(([i, v]) => getters[i] && ok(cellText(getters[i](r)), v))) : rows;
}
/* Valeurs proposées : calculées en entrant dans la case (sur des milliers de lignes, les préparer toutes à chaque affichage prenait près d'une seconde) */
const sources = {}; // clé du tableau -> { rows, getters }
const order = new Intl.Collator('fr', { numeric: true });
const valuesOf = (s, i) => (s.vals[i] = s.vals[i] || [...new Set(s.rows.map((r) => cellText(s.getters[i](r))).filter(Boolean))].sort(order.compare).slice(0, 300));
export function cfRow(rows, getters, f, key) {
  sources[key] = { rows, getters, vals: sources[key] && sources[key].rows === rows ? sources[key].vals : [] };
  return `<tr class="cf">${getters.map((g, i) => {
    return `<th><input data-cf="${i}" list="cf-${key}-${i}" value="${String((f || {})[i] || '').replace(/"/g, '&quot;')}" placeholder="Filtrer" aria-label="Filtrer la colonne"><datalist id="cf-${key}-${i}" data-src="${key}"></datalist></th>`;
  }).join('')}</tr>`;
}
export const cfActive = (f) => Object.values(f || {}).some((v) => String(v).trim());
/* Saisie : met à jour f puis redessine en gardant le curseur dans la case */
export function cfBind(el, f, redraw) {
  el.querySelectorAll('[data-cf]').forEach((i) => {
    i.onclick = (e) => e.stopPropagation();
    i.onfocus = () => {
      const dl = i.nextElementSibling, src = dl && sources[dl.dataset.src];
      if (src && !dl.childElementCount) dl.innerHTML = valuesOf(src, Number(i.dataset.cf)).map((v) => `<option value="${v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">`).join('');
    };
    i.oninput = () => { f[i.dataset.cf] = i.value; const k = i.dataset.cf, pos = i.selectionStart; redraw(); const n = el.querySelector(`[data-cf="${k}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* datalist */ } } };
  });
  const c = el.querySelector('[data-cfclear]'); if (c) c.onclick = () => { Object.keys(f).forEach((k) => delete f[k]); redraw(); };
}
