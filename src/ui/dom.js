export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const moisNom = (m) => MOIS[m];
/* YYYY-MM-DD -> JJ/MM/AAAA */
export const frDate = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
export const longDate = (d) => { const s = `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`; return s[0].toUpperCase() + s.slice(1); };
export const nf = (n) => Number(n).toLocaleString('fr-FR');

let tt;
export function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => t.classList.remove('on'), 2200);
}

/* Adresse cliquable seulement si elle est en http(s) : un « javascript: » venu d'un import ne doit pas s'exécuter */
export const safeUrl = (u) => { const s = String(u ?? '').trim(); return /^https?:\/\//i.test(s) ? s : ''; };
export const ls = {
  get: (k, d) => { try { const v = localStorage.getItem('se3m-big-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem('se3m-big-' + k, JSON.stringify(v)); } catch (e) { /* stockage plein ou bloqué */ } },
};
