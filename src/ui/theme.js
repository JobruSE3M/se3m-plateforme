/* Thème clair / sombre : mémorisé (localStorage se3m-big-theme), système par défaut, transmis aux iframes. */
import { ls } from './dom.js';
import { ic } from './icons.js';

let theme = ls.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const subs = [];

export const getTheme = () => theme;
export function onTheme(fn) { subs.push(fn); }

export function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const b = document.getElementById('theme');
  if (b) {
    b.innerHTML = ic(theme === 'dark' ? 'sun' : 'moon');
    b.title = theme === 'dark' ? 'Passer en clair' : 'Passer en sombre';
    b.setAttribute('aria-label', b.title);
  }
  document.querySelectorAll('iframe').forEach((f) => { try { f.contentWindow.postMessage({ se3mTheme: theme }, location.origin); } catch (e) { /* iframe pas prête */ } });
  subs.forEach((fn) => fn(theme));
}

export function toggleTheme() {
  theme = theme === 'dark' ? 'light' : 'dark';
  ls.set('theme', theme);
  applyTheme();
}

addEventListener('storage', (e) => {
  if (e.key === 'se3m-big-theme') { try { theme = JSON.parse(e.newValue) || 'light'; } catch (x) { theme = 'light'; } applyTheme(); }
});
